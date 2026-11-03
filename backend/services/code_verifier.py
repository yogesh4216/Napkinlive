"""Code verification service for NapkinLive – compile-checks generated code."""

import asyncio
import os
import tempfile


async def verify_generated_code(code_str: str) -> bool:
    """Verify that generated Python code compiles successfully.

    Writes the code to a temporary file, runs ``python3 -m py_compile`` on it,
    and returns True if compilation succeeds.

    Args:
        code_str: Python source code string to verify.

    Returns:
        True if the code compiles without errors, False otherwise.
    """
    if not code_str or not code_str.strip():
        return True

    tmp_path: str | None = None
    try:
        fd, tmp_path = tempfile.mkstemp(suffix=".py", prefix="napkinlive_verify_")
        os.close(fd)

        with open(tmp_path, "w", encoding="utf-8") as f:
            f.write(code_str)

        proc = await asyncio.create_subprocess_exec(
            "python3", "-m", "py_compile", tmp_path,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        _, _ = await asyncio.wait_for(proc.communicate(), timeout=10.0)
        return proc.returncode == 0

    except Exception:
        return False

    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)
        # Also clean up the .pyc that py_compile may have created
        pyc = tmp_path + "c" if tmp_path else None
        if pyc and os.path.exists(pyc):
            os.unlink(pyc)
