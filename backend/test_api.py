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


def test_ground_sketch_mock():
    # Create a small dummy image in memory
    img = np.zeros((100, 100, 3), dtype=np.uint8)
    _, buf = cv2.imencode(".jpg", img)
    files = {"image": ("sketch.jpg", buf.tobytes(), "image/jpeg")}
    data = {"mock": "true"}

    resp = client.post("/api/ground-sketch", files=files, data=data)
    assert resp.status_code == 200
    result = resp.json()
    assert "nodes" in result
    assert result["incoming_rps"] == 2000
    print("✓ /api/ground-sketch mock endpoint passed")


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
    test_ground_sketch_mock()
    test_voice_director_mock()
    test_code_verifier()
    test_frame_delta()
    print("\n🎉 ALL TESTS PASSED SUCCESSFULLY!\n")

