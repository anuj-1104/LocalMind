import os
import re
import sys

mobile_src = r"D:\Project_MCA_SEM3\LocalMindMobile\src"
endpoints_ts = os.path.join(mobile_src, "constants", "endpoints.ts")

# 1. First, search for any raw string endpoints in the codebase
raw_url_regex = re.compile(r"""(?:["'`])(/?api/[a-zA-Z0-9_\-\.\$\{\}/]+|/health|/ready|/download[^\s"'`]*)(?:["'`])""")
endpoints_usage = {}
raw_strings_found = set()

# 2. Search for ENDPOINTS.something usage
endpoint_prop_regex = re.compile(r"""ENDPOINTS\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)""")
endpoint_prop_calls = {}

for root, dirs, files in os.walk(mobile_src):
    for f in files:
        if f.endswith(('.ts', '.tsx', '.js', '.jsx')):
            filepath = os.path.join(root, f)
            rel_path = os.path.relpath(filepath, mobile_src)
            with open(filepath, 'r', encoding='utf-8', errors='ignore') as fp:
                for idx, line in enumerate(fp, 1):
                    # Check ENDPOINTS.xxx.yyy
                    for m in endpoint_prop_regex.finditer(line):
                        sec, prop = m.group(1), m.group(2)
                        key = f"ENDPOINTS.{sec}.{prop}"
                        endpoint_prop_calls.setdefault(key, []).append((rel_path, idx))

                    # Check raw strings
                    for m in raw_url_regex.finditer(line):
                        url = m.group(1).strip()
                        if not url.startswith("http") and not url.endswith((".ts", ".tsx", ".js", ".png")):
                            raw_strings_found.add((url, rel_path, idx))

print("=== 1. ENDPOINTS DEFINED IN endpoints.ts & USAGE IN CODE ===")
for ep_key, calls in sorted(endpoint_prop_calls.items()):
    print(f"{ep_key:<35} -> Called {len(calls):>2} times (e.g. {calls[0][0]}:{calls[0][1]})")

print("\n=== 2. RAW URL STRINGS FOUND OUTSIDE / IN ADDITION TO endpoints.ts ===")
for url, rel_path, idx in sorted(raw_strings_found):
    print(f"  {url:<40} in {rel_path}:{idx}")
