import os
import re

screens_dir = r"LocalMindMobile/src/screens"
components_dir = r"LocalMindMobile/src/components"

def audit_directory(dir_path, label):
    findings = {}
    for fname in sorted(os.listdir(dir_path)):
        if not fname.endswith((".tsx", ".ts")):
            continue
        fpath = os.path.join(dir_path, fname)
        with open(fpath, "r", encoding="utf-8", errors="ignore") as fp:
            content = fp.read()
            lines = content.splitlines()

        file_findings = []

        # 1. Hardcoded raw hex colors in style/render (excluding theme files and regex patterns)
        hex_matches = re.findall(r":\s*['\"](#[0-9a-fA-F]{3,8})['\"]", content)
        # Filter out common standard tokens if any
        raw_hexes = [h for h in hex_matches if h.upper() not in ["#FFFFFF", "#000000", "#10B981", "#EF4444", "#F59E0B", "#3B82F6", "#4F46E5", "#5450E5", "#0B0B0F", "#14141B", "#1B1C26", "#292933", "#F5F5F7", "#A1A1AA"]]
        if raw_hexes:
            file_findings.append(f"Raw hardcoded hex colors: {set(raw_hexes[:5])}")

        # 2. Pressable without accessibilityRole or hitSlop if small
        pressables = re.findall(r"<Pressable\b([^>]*)>", content)
        missing_acc = 0
        for p in pressables:
            if "accessibilityRole" not in p and "accessibilityLabel" not in p:
                missing_acc += 1
        if missing_acc > 0:
            file_findings.append(f"{missing_acc} Pressable(s) missing accessibilityRole/accessibilityLabel")

        # 3. FlatList without keyExtractor
        if "<FlatList" in content and "keyExtractor=" not in content:
            file_findings.append("FlatList missing explicit keyExtractor")

        # 4. TextInput without keyboardShouldPersistTaps or accessibility
        if "<TextInput" in content:
            if "accessible" not in content and "accessibilityLabel" not in content and "placeholder" not in content:
                file_findings.append("TextInput missing placeholder or accessibilityLabel")

        # 5. Fixed hardcoded pixel heights on cards or containers (risk on compact screens)
        fixed_heights = re.findall(r"height:\s*([2-9]\d{2,})", content)
        if fixed_heights:
            file_findings.append(f"Fixed container height: {set(fixed_heights)}")

        # 6. Check for empty states on screens with lists
        if "<FlatList" in content or ".map(" in content:
            if "ListEmptyComponent" not in content and "EmptyState" not in content and "empty" not in content.lower():
                file_findings.append("List rendering without empty state handling")

        if file_findings:
            findings[fname] = file_findings

    return findings

print("==================================================================")
print("      AUTOMATED PRODUCTION-GRADE UI AUDIT ENGINE")
print("==================================================================")
screen_results = audit_directory(screens_dir, "SCREENS")
print(f"\n[1] Screen Audits: {len(screen_results)} files with findings:")
for f, issues in screen_results.items():
    print(f"\n📄 {f}:")
    for issue in issues:
        print(f"   • {issue}")

comp_results = audit_directory(components_dir, "COMPONENTS")
print(f"\n[2] Component Audits: {len(comp_results)} files with findings:")
for f, issues in comp_results.items():
    print(f"\n🧩 {f}:")
    for issue in issues:
        print(f"   • {issue}")

print("\n==================================================================")

