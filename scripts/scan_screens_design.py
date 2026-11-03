import os
import re

screens_dir = r"LocalMindMobile/src/screens"

print("--- Checking all screens for design consistency ---")

for fname in sorted(os.listdir(screens_dir)):
    if not fname.endswith(".tsx"):
        continue
    fpath = os.path.join(screens_dir, fname)
    with open(fpath, "r", encoding="utf-8", errors="ignore") as fp:
        content = fp.read()

    # Check for hardcoded purple/blue dark tints
    tints = re.findall(r"#(?:171630|101222|141926|1A2338|111520|1F1138|140A26|0A0514|1B2030|2A334A)", content, re.IGNORECASE)
    if tints:
        print(f"[{fname}] Found tinted dark hex: {set(tints)}")

    # Check for hardcoded button borderRadius
    radii = re.findall(r"borderRadius:\s*(\d+)", content)
    odd_radii = [int(r) for r in radii if int(r) not in (0, 2, 4, 6, 7, 8, 10, 12, 14, 16, 20, 24, 999, 9999)]
    if odd_radii:
        print(f"[{fname}] Found non-standard radii: {set(odd_radii)}")

print("--- Scan complete ---")

