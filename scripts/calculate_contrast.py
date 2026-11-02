import math

def srgb_to_linear(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def luminance(hex_code):
    hex_code = hex_code.lstrip('#')
    if len(hex_code) == 3:
        hex_code = ''.join([c*2 for c in hex_code])
    r = int(hex_code[0:2], 16)
    g = int(hex_code[2:4], 16)
    b = int(hex_code[4:6], 16)
    return 0.2126 * srgb_to_linear(r) + 0.7152 * srgb_to_linear(g) + 0.0722 * srgb_to_linear(b)

def contrast_ratio(hex1, hex2):
    l1 = luminance(hex1)
    l2 = luminance(hex2)
    lighter = max(l1, l2)
    darker = min(l1, l2)
    return (lighter + 0.05) / (darker + 0.05)

pairs = [
    ("Light: Text Primary on Background", "#0F172A", "#F8FAFC"),
    ("Light: Text Secondary on Background", "#475569", "#F8FAFC"),
    ("Light: Text Tertiary on Background", "#94A3B8", "#F8FAFC"),
    ("Light: White on Primary Indigo (#4338CA)", "#FFFFFF", "#4338CA"),
    ("Light: White on Primary Indigo (#4F46E5)", "#FFFFFF", "#4F46E5"),
    ("Light: White on Warning (#F59E0B)", "#FFFFFF", "#F59E0B"),
    ("Light: Dark Amber on Warning Container (#78350F on #FEF3C7)", "#78350F", "#FEF3C7"),
    ("Dark: Text Primary on Background", "#F5F5F7", "#0B0B0F"),
    ("Dark: Text Secondary on Surface", "#A1A1AA", "#14141B"),
    ("Dark: Text Tertiary on Surface", "#71717A", "#14141B"),
    ("Dark: White on Indigo Accent (#FFFFFF on #6366F1)", "#FFFFFF", "#6366F1"),
    ("Dark: Neutral Black on Soft Indigo (#0B0B0F on #8585FF)", "#0B0B0F", "#8585FF"),
    ("Dark: White on Soft Indigo (#FFFFFF on #8585FF)", "#FFFFFF", "#8585FF"),
    ("Dark: White on Warning Yellow (#FFFFFF on #FBBF24)", "#FFFFFF", "#FBBF24"),
    ("Dark: Neutral Black on Warning Yellow (#0B0B0F on #FBBF24)", "#0B0B0F", "#FBBF24"),
]

print(f"{'Color Pair':<58} | {'Ratio':<7} | {'AA Normal':<10} | {'AA Large'}")
print("-" * 88)
for name, c1, c2 in pairs:
    cr = contrast_ratio(c1, c2)
    norm = "PASS" if cr >= 4.5 else "FAIL"
    lg = "PASS" if cr >= 3.0 else "FAIL"
    print(f"{name:<58} | {cr:5.2f}:1 | {norm:<10} | {lg}")

