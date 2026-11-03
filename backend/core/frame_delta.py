import cv2
import numpy as np

def has_significant_sketch_change(prev_img_bytes: bytes, curr_img_bytes: bytes, threshold: float = 0.015) -> bool:
    """Returns True if new marker strokes were added on the physical paper."""
    nparr1 = np.frombuffer(prev_img_bytes, np.uint8)
    nparr2 = np.frombuffer(curr_img_bytes, np.uint8)
    img1 = cv2.imdecode(nparr1, cv2.IMREAD_GRAYSCALE)
    img2 = cv2.imdecode(nparr2, cv2.IMREAD_GRAYSCALE)
    if img1 is None or img2 is None or img1.shape != img2.shape:
        return True
    diff = cv2.absdiff(cv2.GaussianBlur(img1, (5, 5), 0), cv2.GaussianBlur(img2, (5, 5), 0))
    _, thresh = cv2.threshold(diff, 35, 255, cv2.THRESH_BINARY)
    changed_ratio = np.count_nonzero(thresh) / thresh.size
    return threshold < changed_ratio < 0.35
