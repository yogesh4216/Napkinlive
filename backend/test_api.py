"""End-to-end validation test suite for NapkinLive backend."""

import asyncio
import json
import pathlib

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from main import app
from core.frame_delta import has_significant_sketch_change
from services.code_verifier import verify_generated_code
from services.sketch_vision import TESSERACT_CMD, classify_node_type

client = TestClient(app)


def test_health():
    resp = client.get("/")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "project": "NapkinLive"}
    print("✓ Health check endpoint passed")


def test_presets():
    for name in ["preset_initial_sketch", "preset_spike_mutation", "preset_redis_remediation"]:
        resp = client.get(f"/api/presets/{name}")
        assert resp.status_code == 200
        data = resp.json()
        assert "nodes" in data
        assert len(data["nodes"]) >= 5
        print(f"✓ Preset '{name}' endpoint passed ({len(data['nodes'])} nodes)")


HERE = pathlib.Path(__file__).resolve().parent
needs_ocr = pytest.mark.skipif(TESSERACT_CMD is None, reason="tesseract OCR is not installed")


def _upload(png: bytes):
    return client.post(
        "/api/ground-sketch",
        files={"image": ("sketch.png", png, "image/png")},
        data={"mock": "false"},
    )


def _edges_by_label(result):
    lab = {n["id"]: n["label"] for n in result["nodes"]}
    return {(lab[e["source"]], lab[e["target"]]) for e in result["edges"]}


def _draw_box(img, x, y, w, h, label):
    cv2.rectangle(img, (x, y), (x + w, y + h), (0, 0, 0), 2)
    (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.8, 2)
    cv2.putText(img, label, (x + (w - tw) // 2, y + (h + th) // 2),
                cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2, cv2.LINE_AA)


def _branching_diagram() -> bytes:
    """A new architecture (not the sample): Web -> Gateway -> {Orders, Users}; Orders -> {Postgres, Kafka}."""
    img = np.full((800, 1300, 3), 255, np.uint8)
    W, H = 220, 100
    pos = {
        "Web": (40, 350), "Gateway": (360, 350), "Users": (700, 150),
        "Orders": (700, 550), "Postgres": (1040, 450), "Kafka": (1040, 660),
    }
    for label, (x, y) in pos.items():
        _draw_box(img, x, y, W, H, label)

    def right(k):
        return (pos[k][0] + W, pos[k][1] + H // 2)

    def left(k):
        return (pos[k][0], pos[k][1] + H // 2)

    for a, b in [("Web", "Gateway"), ("Gateway", "Users"), ("Gateway", "Orders"),
                 ("Orders", "Postgres"), ("Orders", "Kafka")]:
        cv2.arrowedLine(img, right(a), left(b), (0, 0, 0), 2, cv2.LINE_AA, tipLength=0.08)
    return cv2.imencode(".png", img)[1].tobytes()


@needs_ocr
def test_ground_sketch_sample():
    resp = _upload((HERE / "storage" / "sample_paper_sketch.png").read_bytes())
    assert resp.status_code == 200
    result = resp.json()
    labels = [n["label"] for n in result["nodes"]]
    assert labels == ["API Gateway", "Auth SVC", "DB", "Redis Cache"], labels
    assert _edges_by_label(result) == {
        ("API Gateway", "Auth SVC"), ("Auth SVC", "DB"), ("Auth SVC", "Redis Cache"),
    }
    print(f"✓ sample sketch grounded: {labels}")


@needs_ocr
def test_ground_sketch_new_architecture():
    """A diagram that isn't the demo must come back with its own labels and its drawn arrows."""
    resp = _upload(_branching_diagram())
    assert resp.status_code == 200, resp.text
    result = resp.json()
    types = {n["label"]: n["node_type"] for n in result["nodes"]}
    assert set(types) == {"Web", "Gateway", "Users", "Orders", "Postgres", "Kafka"}, types
    assert types["Postgres"] == "database" and types["Kafka"] == "queue" and types["Gateway"] == "gateway"
    assert _edges_by_label(result) == {
        ("Web", "Gateway"), ("Gateway", "Users"), ("Gateway", "Orders"),
        ("Orders", "Postgres"), ("Orders", "Kafka"),
    }
    # fan-out splits traffic evenly
    splits = {(e["source"], e["target"]): e["traffic_split"] for e in result["edges"]}
    assert all(abs(s - 0.5) < 0.01 for (src, _), s in splits.items() if src == "gateway")
    print("✓ new architecture grounded with its own labels and arrows")


def test_ground_sketch_rejects_blank_image():
    blank = cv2.imencode(".png", np.full((600, 800, 3), 255, np.uint8))[1].tobytes()
    resp = _upload(blank)
    assert resp.status_code == 422
    assert "two components" in resp.json()["detail"]


def test_ground_sketch_rejects_non_image():
    resp = _upload(b"this is not an image")
    assert resp.status_code == 422


def test_classify_node_type():
    assert classify_node_type("User Service") == "service"
    assert classify_node_type("Users DB") == "database"
    assert classify_node_type("Email Service") == "service"
    assert classify_node_type("Redis") == "cache"
    assert classify_node_type("Kafka") == "queue"
    assert classify_node_type("API Gateway") == "gateway"
    assert classify_node_type("Inference API") == "ml_model"


def test_voice_director_mock():
    dummy_audio = b"dummy webm audio content"
    files = {"audio": ("voice.webm", dummy_audio, "audio/webm")}

    # Test spike mock
    resp_spike = client.post(
        "/api/voice-director",
        files=files,
        data={"current_state": "{}", "mock_step": "spike"},
    )
    assert resp_spike.status_code == 200
    spike_data = resp_spike.json()
    assert spike_data["incoming_rps"] == 20000
    print("✓ /api/voice-director spike mock passed")

    # Test remediate mock
    resp_rem = client.post(
        "/api/voice-director",
        files=files,
        data={"current_state": "{}", "mock_step": "remediate"},
    )
    assert resp_rem.status_code == 200
    rem_data = resp_rem.json()
    assert len(rem_data["nodes"]) == 6
    assert rem_data["verification_passed"] is True
    print("✓ /api/voice-director remediate mock passed")

    # Test reduce mock
    resp_red = client.post(
        "/api/voice-director",
        files=files,
        data={"current_state": "{}", "mock_step": "reduce"},
    )
    assert resp_red.status_code == 200
    red_data = resp_red.json()
    assert red_data["incoming_rps"] == 2000
    assert red_data["nodes"][2]["status"] == "healthy"
    print("✓ /api/voice-director reduce mock passed (2000 RPS, healthy nodes)")

    # Test reduce via client transcript
    resp_tx = client.post(
        "/api/voice-director",
        files=files,
        data={"current_state": json.dumps({"incoming_rps": 20000}), "client_transcript": "please reduce the traffic down to normal"},
    )
    assert resp_tx.status_code == 200
    tx_data = resp_tx.json()
    assert tx_data["incoming_rps"] == 2000
    print("✓ /api/voice-director voice transcript 'reduce the traffic' passed")


def test_code_verifier():
    valid_code = "def add(a, b):\n    return a + b\n"
    invalid_code = "def broken(\n"

    assert asyncio.run(verify_generated_code(valid_code)) is True
    assert asyncio.run(verify_generated_code(invalid_code)) is False
    print("✓ Deterministic code verification gate passed (valid: True, invalid: False)")


def test_frame_delta():
    # Two identical frames should have no significant change
    img1 = np.full((100, 100, 3), 255, dtype=np.uint8)
    _, buf1 = cv2.imencode(".jpg", img1)
    b1 = buf1.tobytes()

    img2 = img1.copy()
    _, buf2 = cv2.imencode(".jpg", img2)
    b2 = buf2.tobytes()

    assert not has_significant_sketch_change(b1, b2)

    # Frame with drawn box (simulating ink strokes)
    img3 = img1.copy()
    cv2.rectangle(img3, (20, 20), (50, 50), (0, 0, 0), 3)
    _, buf3 = cv2.imencode(".jpg", img3)
    b3 = buf3.tobytes()

    assert has_significant_sketch_change(b1, b3)
    print("✓ OpenCV frame delta change detector passed")


if __name__ == "__main__":
    print("\n--- Running NapkinLive Test Suite ---")
    test_health()
    test_presets()
    test_ground_sketch_sample()
    test_ground_sketch_new_architecture()
    test_ground_sketch_rejects_blank_image()
    test_ground_sketch_rejects_non_image()
    test_classify_node_type()
    test_voice_director_mock()
    test_code_verifier()
    test_frame_delta()
    print("\n🎉 ALL TESTS PASSED SUCCESSFULLY!\n")

