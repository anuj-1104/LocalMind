import os
import math
from PIL import Image, ImageDraw, ImageFilter

def create_high_res_icon(size=1024, is_round=False):
    # Create RGBA canvas
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 1. Background gradient (Dark Cyber Violet to Royal Purple)
    bg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    bg_draw = ImageDraw.Draw(bg)
    
    # Draw gradient
    top_color = (25, 14, 48, 255)     # #190E30
    bottom_color = (68, 28, 148, 255) # #441C94
    
    for y in range(size):
        ratio = y / size
        r = int(top_color[0] + (bottom_color[0] - top_color[0]) * ratio)
        g = int(top_color[1] + (bottom_color[1] - top_color[1]) * ratio)
        b = int(top_color[2] + (bottom_color[2] - top_color[2]) * ratio)
        bg_draw.line([(0, y), (size, y)], fill=(r, g, b, 255))

    # Add radial glow in center
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    center = (size // 2, size // 2)
    radius = int(size * 0.45)
    
    for i in range(radius, 0, -8):
        alpha = int(45 * (1 - (i / radius)**1.5))
        glow_draw.ellipse(
            [center[0] - i, center[1] - i, center[0] + i, center[1] + i],
            fill=(147, 51, 234, alpha) # Purple glow
        )
    glow = glow.filter(ImageFilter.GaussianBlur(15))
    bg = Image.alpha_composite(bg, glow)

    # 2. Masking Background
    mask = Image.new("L", (size, size), 0)
    mask_draw = ImageDraw.Draw(mask)
    
    if is_round:
        # Circular mask with slight inset
        pad = int(size * 0.02)
        mask_draw.ellipse([pad, pad, size - pad, size - pad], fill=255)
    else:
        # Squircle / rounded rect mask
        corner_radius = int(size * 0.22)
        pad = int(size * 0.02)
        mask_draw.rounded_rectangle([pad, pad, size - pad, size - pad], radius=corner_radius, fill=255)

    img.paste(bg, (0, 0), mask)

    # 3. Draw AI Neural Brain Geometry & Glowing Nodes
    fg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    fg_draw = ImageDraw.Draw(fg)

    cx, cy = size // 2, size // 2
    scale = size / 512.0

    # Draw sleek outer neon cyber ring
    ring_r = int(180 * scale)
    fg_draw.arc([cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r], start=45, end=315, fill=(168, 85, 247, 180), width=int(6 * scale))
    fg_draw.arc([cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r], start=330, end=30, fill=(6, 182, 212, 220), width=int(8 * scale))

    # Neural nodes coordinates relative to center (dx, dy)
    nodes = [
        # Left hemisphere
        (-110, -70), (-60, -120), (-20, -130), (-130, 0), (-80, -20), (-30, -50),
        (-120, 60), (-70, 40), (-20, 10), (-90, 110), (-40, 100), (-15, 60),
        # Right hemisphere
        (110, -70), (60, -120), (20, -130), (130, 0), (80, -20), (30, -50),
        (120, 60), (70, 40), (20, 10), (90, 110), (40, 100), (15, 60),
        # Core nexus
        (0, -80), (0, -20), (0, 40), (0, 90)
    ]

    scaled_nodes = [(int(cx + dx * scale), int(cy + dy * scale)) for dx, dy in nodes]

    # Connections between nodes
    connections = [
        (0, 1), (1, 2), (2, 24), (0, 3), (1, 4), (2, 5), (3, 4), (4, 5), (5, 25),
        (3, 6), (4, 7), (5, 8), (6, 7), (7, 8), (8, 26), (6, 9), (7, 10), (8, 11),
        (9, 10), (10, 11), (11, 27),
        # Right
        (12, 13), (13, 14), (14, 24), (12, 15), (13, 16), (14, 17), (15, 16), (16, 17), (17, 25),
        (15, 18), (16, 19), (17, 20), (18, 19), (19, 20), (20, 26), (18, 21), (19, 22), (20, 23),
        (21, 22), (22, 23), (23, 27),
        # Core spine
        (24, 25), (25, 26), (26, 27)
    ]

    # Draw glowing synapse connection lines
    for n1_idx, n2_idx in connections:
        p1 = scaled_nodes[n1_idx]
        p2 = scaled_nodes[n2_idx]
        # Cyan-purple gradient synapse line
        fg_draw.line([p1, p2], fill=(139, 92, 246, 200), width=int(4 * scale))

    # Draw glowing nodes
    for idx, (nx, ny) in enumerate(scaled_nodes):
        is_cyan = (idx % 3 == 0) or (idx >= 24)
        color = (34, 211, 238, 255) if is_cyan else (216, 180, 254, 255)
        glow_color = (6, 182, 212, 100) if is_cyan else (168, 85, 247, 120)
        
        nr = int(9 * scale) if idx >= 24 else int(7 * scale)
        # Outer glow circle
        fg_draw.ellipse([nx - nr - int(4*scale), ny - nr - int(4*scale), nx + nr + int(4*scale), ny + nr + int(4*scale)], fill=glow_color)
        # Solid center circle
        fg_draw.ellipse([nx - nr, ny - nr, nx + nr, ny + nr], fill=color)
        # White center specular dot
        spec_r = max(1, int(nr * 0.4))
        fg_draw.ellipse([nx - spec_r, ny - spec_r, nx + spec_r, ny + spec_r], fill=(255, 255, 255, 255))

    # Add AI spark star at top right
    star_x, star_y = int(cx + 120 * scale), int(cy - 120 * scale)
    star_r = int(18 * scale)
    fg_draw.line([(star_x - star_r, star_y), (star_x + star_r, star_y)], fill=(255, 255, 255, 255), width=int(3 * scale))
    fg_draw.line([(star_x, star_y - star_r), (star_x, star_y + star_r)], fill=(255, 255, 255, 255), width=int(3 * scale))
    fg_draw.ellipse([star_x - int(5*scale), star_y - int(5*scale), star_x + int(5*scale), star_y + int(5*scale)], fill=(255, 255, 255, 255))

    # Composite foreground with masked background
    img = Image.alpha_composite(img, fg)
    return img

def main():
    res_dir = r"D:\Project_MCA_SEM3\LocalMindMobile\android\app\src\main\res"
    densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }

    print("Generating Master 1024x1024 icons...")
    master_square = create_high_res_icon(1024, is_round=False)
    master_round = create_high_res_icon(1024, is_round=True)

    for folder, size in densities.items():
        out_path = os.path.join(res_dir, folder)
        os.makedirs(out_path, exist_ok=True)
        
        sq = master_square.resize((size, size), Image.Resampling.LANCZOS)
        rd = master_round.resize((size, size), Image.Resampling.LANCZOS)
        
        # Save PNG and WebP
        sq.save(os.path.join(out_path, "ic_launcher.png"), "PNG")
        sq.save(os.path.join(out_path, "ic_launcher.webp"), "WEBP")
        
        rd.save(os.path.join(out_path, "ic_launcher_round.png"), "PNG")
        rd.save(os.path.join(out_path, "ic_launcher_round.webp"), "WEBP")
        
        print(f"Generated {folder}: {size}x{size}")

    print("All mipmap densities generated successfully!")

if __name__ == "__main__":
    main()
