"""Turns the two pasted character images into transparent WebP mascot textures.

The source images are on a white background. A naive white-to-alpha would punch
holes in the helmet / belly / teeth, so the outer white is flood-filled from the
canvas edges only; interior whites stay opaque.
"""

import os
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

SRC_RACER = r"D:\Tools\ADD\attachments\v1\objects\97\9753e59a8d801f22f0db920cea36812cb0563b9a92b8cbcdc66c82dbe490ad93"
SRC_SHARK = r"D:\Tools\ADD\attachments\v1\objects\f0\f0511c7fc0ecc4905c8dc7451c5f698f2986c9bad3e609697ced5ad0bb45f405"
ROOT = r"D:\宝盛的东东\自主学习\自用插件\fuguang-screensaver"
OUT_DIR = os.path.join(ROOT, 'src', 'renderer', 'assets', 'mascots')
ICON_DIR = os.path.join(ROOT, 'assets')
os.makedirs(OUT_DIR, exist_ok=True)


def cut_white(path, out_path, target_width):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    work = im.copy()
    step = max(6, w // 48)
    seeds = [(x, 0) for x in range(0, w, step)]
    seeds += [(x, h - 1) for x in range(0, w, step)]
    seeds += [(0, y) for y in range(0, h, step)]
    seeds += [(w - 1, y) for y in range(0, h, step)]
    for seed in seeds:
        try:
            ImageDraw.floodfill(work, seed, (255, 0, 255), thresh=42)
        except Exception:
            pass

    arr = np.array(work)
    magenta = (arr[:, :, 0] > 250) & (arr[:, :, 1] < 12) & (arr[:, :, 2] > 250)
    alpha = Image.fromarray((~magenta).astype(np.uint8) * 255, "L")
    # one-pixel erode removes the white fringe, then a little feather
    alpha = alpha.filter(ImageFilter.MinFilter(3))
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.7))

    rgba = im.convert("RGBA")
    rgba.putalpha(alpha)
    bbox = rgba.getbbox()
    rgba = rgba.crop(bbox)

    ratio = target_width / rgba.width
    rgba = rgba.resize((target_width, max(1, round(rgba.height * ratio))), Image.LANCZOS)
    rgba.save(out_path, "WEBP", quality=90, method=6, alpha_quality=95)
    print(f"{os.path.basename(out_path)}: {rgba.size} {os.path.getsize(out_path) / 1024:.0f} KB")
    return rgba


racer = cut_white(SRC_RACER, os.path.join(OUT_DIR, "racer.webp"), 760)
shark = cut_white(SRC_SHARK, os.path.join(OUT_DIR, "shark.webp"), 620)

# --- app icon: ink tile, lime corner block, racer on top ----------------------
S = 1024
tile = Image.new("RGB", (S, S), (10, 11, 9))
d = ImageDraw.Draw(tile)
# halftone-ish dots
for y in range(0, S, 18):
    for x in range(0, S, 18):
        if (x // 18 + y // 18) % 2 == 0:
            d.ellipse([x, y, x + 3, y + 3], fill=(20, 22, 18))
# lime diagonal block
block = Image.new("RGBA", (S, S), (0, 0, 0, 0))
bd = ImageDraw.Draw(block)
bd.polygon([(S * 0.62, 0), (S, 0), (S, S * 0.42), (S * 0.74, S * 0.42)], fill=(216, 250, 0, 255))
tile = Image.alpha_composite(tile.convert("RGBA"), block)
# hard offset shadow for the character
shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
sd.rounded_rectangle([S * 0.18, S * 0.30, S * 0.82, S * 0.90], radius=int(S * 0.1), fill=(0, 0, 0, 170))
hero_h = int(S * 0.80)
hero = racer.resize((round(racer.width * hero_h / racer.height), hero_h), Image.LANCZOS)
hero_x = (S - hero.width) // 2
hero_y = S - hero.height - int(S * 0.055)
tile = Image.alpha_composite(tile, shadow)
tile.alpha_composite(hero, (hero_x, hero_y))
# frame
d2 = ImageDraw.Draw(tile)
d2.rounded_rectangle([8, 8, S - 9, S - 9], radius=int(S * 0.24), outline=(242, 242, 238, 220), width=10)
# squircle mask
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.235), fill=255)
tile.putalpha(mask)
tile.save(os.path.join(ICON_DIR, "icon.png"))
sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
tile.save(os.path.join(ICON_DIR, "icon.ico"), sizes=[(s, s) for s in sizes])
print("wrote assets/icon.png and assets/icon.ico")
