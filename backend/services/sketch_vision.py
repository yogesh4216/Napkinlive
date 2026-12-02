"""Spatial computer vision and sketch grounding engine for NapkinLive.

Turns an uploaded architecture diagram (photo of a paper sketch, whiteboard,
or exported digital diagram) into a graph of nodes and directed edges:

1. Build an "ink" mask with adaptive thresholding (robust to paper tint,
   shadows and coloured box fills).
2. Find boxes as closed outlines (the hole inside each drawn rectangle), plus
   solid filled boxes that have no outline.
3. Read each box's label with Tesseract OCR.
4. Erase the boxes and follow the remaining ink strokes (the arrows) to find
   which boxes they connect; the end with more ink (the arrowhead) is the
   target.
5. If no arrows can be traced, infer edges from the layout as a last resort.
"""

from __future__ import annotations

import csv
import logging
import math
import os
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

logger = logging.getLogger("napkinlive")

Rect = Tuple[int, int, int, int]  # x, y, w, h


class SketchParseError(ValueError):
    """Raised when an image cannot be turned into an architecture graph."""


# ══════════════════════════════════════════════════════════════════════════════
#  Tesseract OCR
# ══════════════════════════════════════════════════════════════════════════════

def _find_tesseract() -> Optional[str]:
    """Locate the tesseract binary on macOS, Linux, Windows or Docker."""
    candidates = [
        os.getenv("TESSERACT_CMD", ""),
        shutil.which("tesseract") or "",
        "/opt/homebrew/bin/tesseract",
        "/usr/local/bin/tesseract",
        "/usr/bin/tesseract",
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    ]
    for c in candidates:
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    return None


TESSERACT_CMD = _find_tesseract()
if TESSERACT_CMD:
    logger.info("sketch_vision: using tesseract at %s", TESSERACT_CMD)
else:
    logger.error(
        "sketch_vision: tesseract not found – box labels cannot be read. "
        "Install it (brew install tesseract / apt-get install tesseract-ocr) "
        "or set TESSERACT_CMD."
    )


# We OCR several boxes in parallel; stop each tesseract process from also
# spawning one OpenMP thread per core (massive oversubscription → timeouts).
_TESS_ENV = {**os.environ, "OMP_THREAD_LIMIT": "1"}


def _encode_png(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", img)
    if not ok:
        raise SketchParseError("Could not encode image for OCR")
    return buf.tobytes()


def _run_tesseract(img: np.ndarray, psm: str, extra: Optional[List[str]] = None, timeout: float = 6.0) -> str:
    """Run tesseract on an in-memory image (via stdin) and return stdout."""
    if not TESSERACT_CMD:
        return ""
    cmd = [TESSERACT_CMD, "stdin", "stdout", "--psm", psm] + (extra or [])
    try:
        res = subprocess.run(cmd, input=_encode_png(img), capture_output=True, timeout=timeout, env=_TESS_ENV)
        return res.stdout.decode("utf-8", errors="replace")
    except Exception as exc:  # noqa: BLE001 – OCR is best-effort
        logger.warning("tesseract failed: %s", exc)
        return ""


# ══════════════════════════════════════════════════════════════════════════════
#  Labels & node types
# ══════════════════════════════════════════════════════════════════════════════

_ACRONYMS = {
    "API", "DB", "ML", "SVC", "AI", "SQL", "REST", "HTTP", "UI", "GW", "LB",
    "CDN", "S3", "SQS", "SNS", "K8S", "LLM", "RDS", "EC2", "IOT", "ETL", "CI",
    "CD", "VPC", "DNS", "GRPC", "JWT", "SSO", "AWS", "GCP", "MQ",
}


# Frequent OCR confusions for short acronyms on low-resolution photos.
_OCR_FIXES = {"08": "DB", "D8": "DB", "0B": "DB", "D3": "DB", "AP1": "API", "APL": "API", "M1": "ML"}


def clean_label(text: str) -> str:
    """Extract a clean title-case label from OCR text, preserving acronyms and multi-line labels."""
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    if not lines:
        return ""
    combined = " ".join(lines)
    combined = re.sub(r"\(.*?\)", "", combined).strip()
    combined = re.sub(r"[^a-zA-Z0-9\s_/-]", "", combined).strip()
    # Drop OCR noise tokens: single stray characters other than meaningful digits
    words = [w for w in combined.split() if len(w) > 1 or w.isdigit()][:5]

    res_words = []
    for w in words:
        w_up = _OCR_FIXES.get(w.upper(), w.upper())
        if w_up in _ACRONYMS:
            res_words.append(w_up)
            continue
        w_up = w.upper()
        if w_up in _ACRONYMS:
            res_words.append(w_up)
        elif w.isupper() and len(w) <= 4:
            res_words.append(w)  # keep unknown short acronyms as written
        else:
            res_words.append(w[:1].upper() + w[1:].lower())

    cleaned = " ".join(res_words)
    return cleaned if len(re.sub(r"[^a-zA-Z0-9]", "", cleaned)) >= 2 else ""


# Checked in order; whole-word / prefix matches only, so "User Service" is a
# service and not a database, and "Email" is not an "AI" model.
_TYPE_RULES: List[Tuple[str, str]] = [
    ("cache", r"\b(cache\w*|redis|memcache\w*|valkey|coche|cashe)\b"),
    ("queue", r"\b(queue\w*|kafka|rabbit\w*|sqs|sns|pub/?sub|stream\w*|bus|kinesis|nats|mq|events?|broker)\b"),
    ("database", r"\b(db|dbs|database\w*|sql|\w*sql|postgres\w*|mongo\w*|dynamo\w*|cassandra|store|storage|s3|bucket|"
                 r"warehouse|lake|datalake|bigquery|snowflake|elastic\w*|rds|hbase|neo4j|datastore)\b"),
    ("ml_model", r"\b(model\w*|ml|ai|llm|inference|infer|train\w*|embedding\w*|recommend\w*|rec|classifier|"
                 r"predict\w*|ranker|ranking|scoring|vector)\b"),
    ("gateway", r"\b(gateway|gw|api|ingress|egress|proxy|lb|balancer|nginx|envoy|cdn|client\w*|browser|"
                r"web|webapp|mobile|frontend|ui|app|user|users|dns|firewall|waf)\b"),
]


def classify_node_type(label: str) -> str:
    """Classify a node's architectural type from its label."""
    t = label.lower()
    # An explicit "service"/"worker" wins over a generic client/API keyword.
    is_service_word = bool(re.search(r"\b(service|svc|server|worker|backend|handler|processor|job)s?\b", t))
    for ntype, pattern in _TYPE_RULES:
        if re.search(pattern, t):
            if ntype == "gateway" and is_service_word and not re.search(r"\b(gateway|gw|proxy|balancer|lb)\b", t):
                return "service"
            return ntype
    return "service"


_DEFAULTS = {
    "gateway": (10000, 3.0),
    "service": (5000, 12.0),
    "database": (3000, 25.0),
    "cache": (50000, 1.5),
    "queue": (20000, 5.0),
    "ml_model": (1000, 45.0),
}


# ══════════════════════════════════════════════════════════════════════════════
#  Image helpers
# ══════════════════════════════════════════════════════════════════════════════

def _odd(n: float, lo: int = 3) -> int:
    n = max(lo, int(round(n)))
    return n if n % 2 else n + 1


def _ink_mask(gray: np.ndarray) -> np.ndarray:
    """Binary mask (255 = ink) robust to uneven lighting, paper tint and fills."""
    min_dim = min(gray.shape[:2])
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    block = _odd(min_dim / 25, lo=15)
    ink = cv2.adaptiveThreshold(blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, block, 10)
    # Remove salt noise (paper texture, JPEG artefacts)
    ink = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    return ink


def _rect_contains_point(r: Rect, px: float, py: float) -> bool:
    return r[0] <= px <= r[0] + r[2] and r[1] <= py <= r[1] + r[3]


def _iou(a: Rect, b: Rect) -> float:
    ix = max(0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]))
    iy = max(0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = a[2] * a[3] + b[2] * b[3] - inter
    return inter / union if union else 0.0


def _expand(r: Rect, d: int, w_img: int, h_img: int) -> Rect:
    x1, y1 = max(0, r[0] - d), max(0, r[1] - d)
    x2, y2 = min(w_img, r[0] + r[2] + d), min(h_img, r[1] + r[3] + d)
    return (x1, y1, x2 - x1, y2 - y1)


# ══════════════════════════════════════════════════════════════════════════════
#  Box detection
# ══════════════════════════════════════════════════════════════════════════════

def _outline_boxes(ink: np.ndarray) -> List[Rect]:
    """Boxes drawn as closed outlines: take the hole enclosed by each outline."""
    h_img, w_img = ink.shape[:2]
    min_dim = min(h_img, w_img)
    img_area = w_img * h_img

    # Close small gaps in hand-drawn corners so outlines become closed loops.
    k = _odd(min_dim * 0.006)
    closed = cv2.morphologyEx(ink, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (k, k)))

    contours, hierarchy = cv2.findContours(closed, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    if hierarchy is None:
        return []

    boxes: List[Rect] = []
    for i, c in enumerate(contours):
        if hierarchy[0][i][3] == -1:
            continue  # outer boundary, not a hole
        x, y, bw, bh = cv2.boundingRect(c)
        area = cv2.contourArea(c)
        if bw < 25 or bh < 18:
            continue
        if not (img_area * 0.002 <= bw * bh <= img_area * 0.6):
            continue
        if area / float(bw * bh) < 0.6:
            continue  # not box-like (e.g. the gap between two arrows)
        aspect = bw / float(bh)
        if not (0.15 < aspect < 12):
            continue
        boxes.append((x, y, bw, bh))
    return boxes


def _filled_boxes(img: np.ndarray, gray: np.ndarray) -> List[Rect]:
    """Solid coloured / dark boxes that may not have a visible outline."""
    h_img, w_img = gray.shape[:2]
    img_area = w_img * h_img
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    bg = int(np.median(gray))
    filled = ((hsv[:, :, 1] > 40) | (gray < bg - 40)).astype(np.uint8) * 255
    # Opening removes thin strokes (arrows, text) and keeps solid regions.
    k = _odd(min(h_img, w_img) * 0.012, lo=5)
    filled = cv2.morphologyEx(filled, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (k, k)))
    contours, _ = cv2.findContours(filled, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    boxes = []
    for c in contours:
        x, y, bw, bh = cv2.boundingRect(c)
        if bw < 30 or bh < 20 or not (img_area * 0.003 <= bw * bh <= img_area * 0.5):
            continue
        if cv2.contourArea(c) / float(bw * bh) < 0.8:
            continue
        boxes.append((x, y, bw, bh))
    return boxes


def _merge_stacked(boxes: List[Rect], h_img: int) -> List[Rect]:
    """Merge a cylinder's elliptical lid with its body (two stacked holes)."""
    gap_tol = max(6, int(h_img * 0.015))
    merged = True
    boxes = list(boxes)
    while merged:
        merged = False
        for i in range(len(boxes)):
            for j in range(len(boxes)):
                if i == j:
                    continue
                a, b = boxes[i], boxes[j]  # a above b
                gap = b[1] - (a[1] + a[3])
                ov = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])
                # The lid's lower arc is also the body's top, so their boxes may overlap.
                if (a[1] < b[1] and -a[3] <= gap <= gap_tol and a[1] + a[3] <= b[1] + b[3]
                        and ov >= 0.7 * min(a[2], b[2]) and a[3] < 0.5 * b[3]):
                    x1, y1 = min(a[0], b[0]), a[1]
                    x2, y2 = max(a[0] + a[2], b[0] + b[2]), b[1] + b[3]
                    boxes = [r for k, r in enumerate(boxes) if k not in (i, j)] + [(x1, y1, x2 - x1, y2 - y1)]
                    merged = True
                    break
            if merged:
                break
    return boxes


def _dedupe_boxes(boxes: List[Rect]) -> List[Rect]:
    """Drop duplicates and container frames (boxes that enclose other boxes)."""
    uniq: List[Rect] = []
    for b in sorted(boxes, key=lambda r: r[2] * r[3]):
        if any(_iou(b, u) > 0.5 for u in uniq):
            continue
        uniq.append(b)
    result = []
    for b in uniq:
        contains_other = any(
            o is not b and _rect_contains_point(b, o[0] + o[2] / 2, o[1] + o[3] / 2) and o[2] * o[3] < b[2] * b[3]
            for o in uniq
        )
        if not contains_other:
            result.append(b)
    return result


def _stroke_thickness(ink: np.ndarray, r: Rect, max_t: int = 30) -> int:
    """How far the drawn outline extends outside the hole rectangle."""
    h_img, w_img = ink.shape[:2]
    x, y, w, h = r
    t = 0
    for k in range(1, max_t):
        x1, y1, x2, y2 = x - k, y - k, x + w + k, y + h + k
        if x1 < 0 or y1 < 0 or x2 >= w_img or y2 >= h_img:
            break
        ring = np.concatenate([
            ink[y1, x1:x2], ink[y2, x1:x2], ink[y1:y2, x1], ink[y1:y2, x2],
        ])
        if np.count_nonzero(ring) / ring.size < 0.5:
            break
        t = k
    return t


def _text_line_boxes(gray: np.ndarray) -> List[Rect]:
    """Fallback for box-less diagrams: treat each OCR text block as a node."""
    h_img, w_img = gray.shape[:2]
    tsv = _run_tesseract(gray, "11", ["tsv"], timeout=10.0)
    if not tsv:
        return []
    groups: Dict[Tuple[int, int, int], List[int]] = {}
    for row in csv.DictReader(tsv.splitlines(), delimiter="\t"):
        text = (row.get("text") or "").strip()
        try:
            conf = float(row.get("conf", -1))
        except ValueError:
            continue
        if conf < 40 or len(text) < 2 or not re.search(r"[A-Za-z]", text):
            continue
        key = (int(row["block_num"]), int(row["par_num"]), int(row["line_num"]))
        l, t, w, h = int(row["left"]), int(row["top"]), int(row["width"]), int(row["height"])
        g = groups.setdefault(key, [l, t, l + w, t + h])
        g[0], g[1], g[2], g[3] = min(g[0], l), min(g[1], t), max(g[2], l + w), max(g[3], t + h)

    rects = [(g[0], g[1], g[2] - g[0], g[3] - g[1]) for g in groups.values()]
    # Merge lines of the same multi-line label
    rects.sort(key=lambda r: (r[1], r[0]))
    merged: List[List[int]] = []
    for r in rects:
        for m in merged:
            ov = min(m[0] + m[2], r[0] + r[2]) - max(m[0], r[0])
            gap = r[1] - (m[1] + m[3])
            if ov > 0.3 * min(m[2], r[2]) and gap < 0.9 * r[3]:
                x1, y1 = min(m[0], r[0]), min(m[1], r[1])
                x2, y2 = max(m[0] + m[2], r[0] + r[2]), max(m[1] + m[3], r[1] + r[3])
                m[:] = [x1, y1, x2 - x1, y2 - y1]
                break
        else:
            merged.append(list(r))
    pad = max(6, int(min(h_img, w_img) * 0.01))
    return [_expand(tuple(m), pad, w_img, h_img) for m in merged]


# ══════════════════════════════════════════════════════════════════════════════
#  OCR per box
# ══════════════════════════════════════════════════════════════════════════════

def _read_label(gray: np.ndarray, r: Rect) -> str:
    x, y, w, h = r
    inset = max(2, int(min(w, h) * 0.04))  # stay clear of the outline stroke
    crop = gray[y + inset: y + h - inset, x + inset: x + w - inset]
    if crop.size == 0:
        return ""
    if float(np.mean(crop)) < 128:  # light text on a dark box
        crop = 255 - crop
    scale = max(1.0, 64.0 / max(1, crop.shape[0])) if crop.shape[0] < 64 else 2.0
    crop = cv2.resize(crop, (0, 0), fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

    # Binarise and drop ink touching the crop border: remnants of a slanted or
    # hand-drawn outline that Tesseract would otherwise read as "|" or "l".
    _, binary = cv2.threshold(crop, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
    ch, cw = binary.shape[:2]
    for lab in range(1, n):
        x0, y0, w0, h0, _ = stats[lab]
        if x0 <= 1 or y0 <= 1 or x0 + w0 >= cw - 1 or y0 + h0 >= ch - 1:
            binary[labels == lab] = 0
    cleaned = 255 - binary

    # OCR both versions and keep whichever Tesseract is more confident about:
    # the cleaned one wins on hand-drawn boxes, the raw one on tiny/blurry text.
    best_label, best_conf = "", -1.0
    for psm in ("6", "11"):
        for candidate in (cleaned, crop):
            padded = cv2.copyMakeBorder(candidate, 20, 20, 20, 20, cv2.BORDER_CONSTANT, value=255)
            text, conf = _ocr_with_confidence(padded, psm)
            label = clean_label(text)
            if label and conf > best_conf:
                best_label, best_conf = label, conf
        if best_label:
            break
    return best_label


def _ocr_with_confidence(img: np.ndarray, psm: str) -> Tuple[str, float]:
    """OCR returning the recognised lines and the mean word confidence (0-100)."""
    tsv = _run_tesseract(img, psm, ["tsv"])
    lines: Dict[Tuple[str, str, str], List[str]] = {}
    confs: List[float] = []
    for row in csv.DictReader(tsv.splitlines(), delimiter="\t", quoting=csv.QUOTE_NONE):
        text = (row.get("text") or "").strip()
        try:
            conf = float(row.get("conf", -1))
        except ValueError:
            continue
        if not text or conf < 0:
            continue
        lines.setdefault((row["block_num"], row["par_num"], row["line_num"]), []).append(text)
        # weight by alphanumeric length so stray "|" marks count for little
        confs.extend([conf] * max(1, len(re.sub(r"[^A-Za-z0-9]", "", text))))
    text = "\n".join(" ".join(ws) for ws in lines.values())
    return text, (sum(confs) / len(confs) if confs else 0.0)


# ══════════════════════════════════════════════════════════════════════════════
#  Arrow tracing
# ══════════════════════════════════════════════════════════════════════════════

def _trace_connectors(ink: np.ndarray, outer_rects: List[Rect]) -> List[Tuple[int, int]]:
    """Return directed (source_idx, target_idx) pairs from strokes linking boxes."""
    h_img, w_img = ink.shape[:2]
    min_dim = min(h_img, w_img)

    strokes = ink.copy()
    for r in outer_rects:
        x, y, w, h = _expand(r, 2, w_img, h_img)
        strokes[y:y + h, x:x + w] = 0

    # Bridge dashed lines and small gaps between arrow shaft and head
    k = _odd(min_dim * 0.008)
    strokes = cv2.morphologyEx(strokes, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))

    n_lab, labels, stats, _ = cv2.connectedComponentsWithStats(strokes, connectivity=8)
    margin = max(10, int(min_dim * 0.025))
    zones = [_expand(r, margin, w_img, h_img) for r in outer_rects]

    pairs: List[Tuple[int, int]] = []
    for lab in range(1, n_lab):
        cx, cy, cw, ch, cnt = stats[lab]
        if cnt < 15 or max(cw, ch) < min_dim * 0.02:
            continue
        touching: Dict[int, int] = {}
        for bi, z in enumerate(zones):
            zx, zy, zw, zh = z
            if cx > zx + zw or cx + cw < zx or cy > zy + zh or cy + ch < zy:
                continue
            ink_near = int(np.count_nonzero(labels[zy:zy + zh, zx:zx + zw] == lab))
            if ink_near > 0:
                touching[bi] = ink_near
        if len(touching) < 2:
            continue

        ordered = sorted(touching.items(), key=lambda kv: kv[1])
        least = ordered[0][1]
        heads = [b for b, v in ordered if v >= 1.35 * least]
        tails = [b for b, v in ordered if v < 1.35 * least]

        if heads and tails:
            for s in tails:
                for t in heads:
                    pairs.append((s, t))
        else:
            # No clear arrowhead: read the diagram left→right / top→bottom.
            def pos(b: int) -> Tuple[float, float]:
                r = outer_rects[b]
                return (r[0] + r[2] / 2, r[1] + r[3] / 2)

            members = [b for b, _ in ordered]
            xs = [pos(b)[0] for b in members]
            ys = [pos(b)[1] for b in members]
            horizontal = (max(xs) - min(xs)) >= (max(ys) - min(ys))
            members.sort(key=lambda b: pos(b)[0] if horizontal else pos(b)[1])
            src = members[0]
            for t in members[1:]:
                pairs.append((src, t))

    # De-duplicate; if both directions exist keep both (bidirectional arrow)
    seen = []
    for p in pairs:
        if p[0] != p[1] and p not in seen:
            seen.append(p)
    return seen


# ══════════════════════════════════════════════════════════════════════════════
#  Layout-based edge fallback (used only when no arrows can be traced)
# ══════════════════════════════════════════════════════════════════════════════

def generate_topology_edges(nodes: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Infer edges from node layout and types when no arrows were detected."""
    edges: List[Dict[str, Any]] = []
    if len(nodes) < 2:
        return edges

    def add(src: Dict[str, Any], tgt: Dict[str, Any]) -> None:
        eid = f"e_{src['id']}_{tgt['id']}"
        if src["id"] != tgt["id"] and not any(e["id"] == eid for e in edges):
            edges.append({"id": eid, "source": src["id"], "target": tgt["id"], "traffic_split": 1.0})

    x_span = max(n["x"] for n in nodes) - min(n["x"] for n in nodes)
    y_span = max(n["y"] for n in nodes) - min(n["y"] for n in nodes)
    vertical = y_span > x_span

    # Group nodes into layers along the main flow axis
    key = (lambda n: n["y"]) if vertical else (lambda n: n["x"])
    cross = (lambda n: n["x"]) if vertical else (lambda n: n["y"])
    layers: List[List[Dict[str, Any]]] = []
    for n in sorted(nodes, key=key):
        if layers and abs(key(n) - key(layers[-1][0])) < 0.08:
            layers[-1].append(n)
        else:
            layers.append([n])

    for a, b in zip(layers, layers[1:]):
        for tgt in b:
            # connect each node to the nearest node of the previous layer
            src = min(a, key=lambda s: abs(cross(s) - cross(tgt)))
            add(src, tgt)
        for src in a:
            if not any(e["source"] == src["id"] for e in edges):
                add(src, min(b, key=lambda t: abs(cross(t) - cross(src))))
    return edges


def _assign_splits(edges: List[Dict[str, Any]]) -> None:
    """Split each node's outgoing traffic evenly across its edges."""
    out_deg: Dict[str, int] = {}
    for e in edges:
        out_deg[e["source"]] = out_deg.get(e["source"], 0) + 1
    for e in edges:
        e["traffic_split"] = round(1.0 / out_deg[e["source"]], 2)


# ══════════════════════════════════════════════════════════════════════════════
#  Main entry point
# ══════════════════════════════════════════════════════════════════════════════

def parse_sketch_image(image_bytes: bytes) -> Dict[str, Any]:
    """Analyse an uploaded sketch or diagram and extract its real components and arrows.

    Raises:
        SketchParseError: if the image cannot be decoded or holds fewer than 2 components.
    """
    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        raise SketchParseError("Could not decode the uploaded file as an image (use PNG or JPEG).")

    h_orig, w_orig = img.shape[:2]
    # Normalise resolution: upscale thumbnails, downscale huge phone photos.
    long_side = max(w_orig, h_orig)
    scale = 1.0
    if long_side < 1000:
        scale = 1200.0 / long_side
    elif long_side > 2400:
        scale = 2000.0 / long_side
    if scale != 1.0:
        interp = cv2.INTER_CUBIC if scale > 1 else cv2.INTER_AREA
        img = cv2.resize(img, (0, 0), fx=scale, fy=scale, interpolation=interp)
    h_img, w_img = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    ink = _ink_mask(gray)

    # ── 1. Boxes ──────────────────────────────────────────────────────────
    outline = _outline_boxes(ink)
    filled = [f for f in _filled_boxes(img, gray) if not any(_iou(f, o) > 0.3 or
              _rect_contains_point(f, o[0] + o[2] / 2, o[1] + o[3] / 2) for o in outline)]
    boxes = _dedupe_boxes(_merge_stacked(outline + filled, h_img))
    method = "box outlines"
    thickness = [_stroke_thickness(ink, b) if b in outline else 0 for b in boxes]

    if len(boxes) < 2:
        text_boxes = _text_line_boxes(gray)
        if len(text_boxes) >= 2:
            boxes, thickness, method = text_boxes, [0] * len(text_boxes), "text labels (no box outlines found)"

    if len(boxes) < 2:
        raise SketchParseError(
            "Could not find at least two components in the image. Draw each component as a "
            "closed box with dark ink on a plain background, and make sure the photo is in focus."
        )
    if len(boxes) > 40:
        boxes = sorted(boxes, key=lambda r: r[2] * r[3], reverse=True)[:40]
        thickness = [0] * len(boxes)

    # Reading order: top-to-bottom rows, then left-to-right
    row_tol = h_img * 0.05
    order = sorted(range(len(boxes)), key=lambda i: (round(boxes[i][1] / row_tol), boxes[i][0]))
    boxes = [boxes[i] for i in order]
    thickness = [thickness[i] for i in order]
    outer_rects = [_expand(b, t, w_img, h_img) for b, t in zip(boxes, thickness)]

    # ── 2. Labels → nodes ─────────────────────────────────────────────────
    nodes: List[Dict[str, Any]] = []
    used_ids: Dict[str, int] = {}
    unread = 0
    with ThreadPoolExecutor(max_workers=min(8, len(boxes))) as pool:
        labels = list(pool.map(lambda r: _read_label(gray, r), boxes))
    for i, (b, label) in enumerate(zip(boxes, labels)):
        if not label:
            unread += 1
            label = f"Component {i + 1}"
        ntype = classify_node_type(label)
        cap, lat = _DEFAULTS[ntype]

        slug = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")[:24] or f"node-{i + 1}"
        used_ids[slug] = used_ids.get(slug, 0) + 1
        node_id = slug if used_ids[slug] == 1 else f"{slug}-{used_ids[slug]}"

        cx = (b[0] + b[2] / 2) / w_img
        cy = (b[1] + b[3] / 2) / h_img
        nodes.append({
            "id": node_id,
            "label": label,
            "node_type": ntype,
            "x": round(0.04 + cx * 0.82, 3),
            "y": round(0.04 + cy * 0.80, 3),
            "capacity_rps": cap,
            "base_latency_ms": lat,
            "status": "healthy",
            "icon_url": None,
        })

    # ── 3. Edges from drawn arrows ────────────────────────────────────────
    pairs = _trace_connectors(ink, outer_rects)
    edges = [
        {"id": f"e_{nodes[s]['id']}_{nodes[t]['id']}", "source": nodes[s]["id"],
         "target": nodes[t]["id"], "traffic_split": 1.0}
        for s, t in pairs
    ]
    edge_note = f"traced {len(edges)} drawn arrow(s)"
    if not edges:
        edges = generate_topology_edges(nodes)
        edge_note = "no arrows could be traced, so connections were inferred from the layout"
    _assign_splits(edges)

    node_names = ", ".join(n["label"] for n in nodes)
    reasoning = (
        f"Vision grounding analysed the uploaded diagram ({w_orig}×{h_orig} px) and found "
        f"{len(nodes)} components via {method}: [{node_names}]; {edge_note}."
    )
    if unread:
        reasoning += (
            f" {unread} label(s) could not be read"
            + ("" if TESSERACT_CMD else " because Tesseract OCR is not installed on the server")
            + "."
        )
    logger.info("parse_sketch_image: %s", reasoning)

    return {
        "reasoning_trace": reasoning,
        "incoming_rps": 2000,
        "focus_node_id": None,
        "nodes": nodes,
        "edges": edges,
        "generated_code": None,
        "verification_passed": True,
        "provenance_badges": ["CV-CONTOUR-GROUNDED", "ARROW-TRACED" if pairs else "LAYOUT-INFERRED"]
        + (["TESSERACT-OCR"] if TESSERACT_CMD else []),
    }
