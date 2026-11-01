import os
import re

mobile_api_dir = r"D:\Project_MCA_SEM3\LocalMindMobile\src\api"

files = [f for f in os.listdir(mobile_api_dir) if f.endswith('.ts')]

print(f"Scanning {len(files)} files in {mobile_api_dir}...\n")

for fname in sorted(files):
    fpath = os.path.join(mobile_api_dir, fname)
    with open(fpath, "r", encoding="utf-8", errors="ignore") as f:
        content = f.read()
    
    print(f"==================================================")
    print(f"FILE: {fname}")
    print(f"==================================================")
    
    # Find all apiClient / fetch calls
    lines = content.splitlines()
    for idx, l in enumerate(lines, 1):
        # Match apiClient.<method> or EventSource or axios
        if re.search(r"apiClient\.(get|post|put|delete|patch)|EventSource|fetch", l):
            print(f"  Line {idx:>3}: {l.strip()[:100]}")
        # Match function declarations
        elif re.search(r"^\s*(?:export\s+)?(?:async\s+)?(?:function|[a-zA-Z0-9_]+\s*:\s*(?:async\s*)?\()", l):
            # print(f"    Func: {l.strip()[:80]}")
            pass
    print()
