"""End-to-end validation test suite for NapkinLive backend."""

import asyncio
import io
import json
import numpy as np
import cv2
from fastapi.testclient import TestClient

from main import app
from core.frame_delta import has_significant_sketch_change
from services.code_verifier import verify_generated_code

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


def test_ground_sketch_vision():
    # Test uploaded image grounding with real paper sketch
    with open("storage/sample_paper_sketch.png", "rb") as f:
        files = {"image": ("sketch.png", f.read(), "image/png")}
    data = {"mock": "false"}

    resp = client.post("/api/ground-sketch", files=files, data=data)
    assert resp.status_code == 200
    result = resp.json()
    assert "nodes" in result
    assert len(result["nodes"]) >= 3
    node_labels = [n["label"] for n in result["nodes"]]
    assert any("Gateway" in l or "API" in l for l in node_labels)
    assert any("Auth" in l for l in node_labels)
    assert any("Cache" in l or "Redis" in l for l in node_labels)
    print(f"✓ /api/ground-sketch vision grounding passed ({len(result['nodes'])} nodes: {node_labels})")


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
    test_ground_sketch_vision()
    test_voice_director_mock()
    test_code_verifier()
    test_frame_delta()
    print("\n🎉 ALL TESTS PASSED SUCCESSFULLY!\n")

