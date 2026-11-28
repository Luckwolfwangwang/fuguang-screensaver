"""Draws assets/icon.png + assets/icon.ico: a little Bangboo head on a glass tile."""

from PIL import Image, ImageDraw, ImageFilter

S = 1024
SS = 2
W = S * SS

img = Image.new("RGBA", (W, W), (0, 0, 0, 0))


def vertical_gradient(size, top, bottom):
    w, h = size
    layer = Image.new("RGBA", (int(w), int(h)))
    draw = ImageDraw.Draw(layer)
    for y in range(int(h)):
        t = y / max(1, int(h) - 1)
        color = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        draw.line([(0, y), (int(w), y)], fill=color + (255,))
    return layer


def rounded_layer(size, radius, color):
    layer = Image.new("RGBA", (int(size[0]), int(size[1])), (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle(
        [0, 0, int(size[0]) - 1, int(size[1]) - 1], radius=int(radius), fill=color
    )
    return layer


def paste_gradient(target, box, radius, top, bottom):
    x0, y0, x1, y1 = [int(v) for v in box]
    layer = vertical_gradient((x1 - x0, y1 - y0), top, bottom)
    mask = rounded_layer((x1 - x0, y1 - y0), radius, (255, 255, 255, 255)).getchannel("A")
    target.paste(layer, (x0, y0), mask)


# ---- background tile --------------------------------------------------------
bg = vertical_gradient((W, W), (16, 25, 46), (5, 8, 16))

for box, color, blur in [
    ([W * 0.46, -W * 0.26, W * 1.30, W * 0.60], (66, 150, 224, 120), 120 * SS),
    ([-W * 0.30, W * 0.50, W * 0.56, W * 1.30], (40, 220, 186, 90), 130 * SS),
    ([W * 0.62, W * 0.58, W * 1.20, W * 1.16], (120, 96, 220, 80), 110 * SS),
]:
    glow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse(box, fill=color)
    glow = glow.filter(ImageFilter.GaussianBlur(blur))
    bg = Image.alpha_composite(bg, glow)

mask = Image.new("L", (W, W), 0)
pad = int(W * 0.055)
radius = int(W * 0.255)
ImageDraw.Draw(mask).rounded_rectangle([pad, pad, W - pad, W - pad], radius=radius, fill=255)
img = Image.alpha_composite(img, bg)
img.putalpha(mask)

# ---- antenna ---------------------------------------------------------------
antenna = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ad = ImageDraw.Draw(antenna)
ad.line([(W / 2, W * 0.245), (W / 2, W * 0.155)], fill=(214, 224, 236, 255), width=int(W * 0.013))
orb_glow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ImageDraw.Draw(orb_glow).ellipse(
    [W * 0.435, W * 0.058, W * 0.565, W * 0.188], fill=(70, 255, 208, 170)
)
orb_glow = orb_glow.filter(ImageFilter.GaussianBlur(W * 0.022))
antenna = Image.alpha_composite(antenna, orb_glow)
ad = ImageDraw.Draw(antenna)
ad.ellipse([W * 0.462, W * 0.085, W * 0.538, W * 0.161], fill=(146, 255, 232, 255))
ad.ellipse([W * 0.478, W * 0.100, W * 0.500, W * 0.124], fill=(240, 255, 252, 235))
img = Image.alpha_composite(img, antenna)

# ---- ears ------------------------------------------------------------------
ears = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ed = ImageDraw.Draw(ears)
for x in (W * 0.176, W * 0.796):
    ed.rounded_rectangle(
        [x, W * 0.315, x + W * 0.028, W * 0.455], radius=int(W * 0.014), fill=(188, 202, 218, 255)
    )
img = Image.alpha_composite(img, ears)

# ---- head shell ------------------------------------------------------------
head_y0, head_y1 = W * 0.225, W * 0.760
paste_gradient(img, (W * 0.205, head_y0, W * 0.795, head_y1), W * 0.215, (252, 254, 255), (191, 204, 220))

shell = Image.new("RGBA", (W, W), (0, 0, 0, 0))
sd = ImageDraw.Draw(shell)
sd.rounded_rectangle(
    [W * 0.205, head_y0, W * 0.795, head_y1],
    radius=int(W * 0.215),
    outline=(255, 255, 255, 150),
    width=int(W * 0.006),
)
# top gloss
gloss = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ImageDraw.Draw(gloss).ellipse([W * 0.26, W * 0.235, W * 0.60, W * 0.40], fill=(255, 255, 255, 120))
gloss = gloss.filter(ImageFilter.GaussianBlur(W * 0.02))
shell = Image.alpha_composite(shell, gloss)
img = Image.alpha_composite(img, shell)

# ---- face screen -----------------------------------------------------------
screen_box = (W * 0.272, W * 0.300, W * 0.728, W * 0.660)
screen_layer = vertical_gradient(
    ((screen_box[2] - screen_box[0]), (screen_box[3] - screen_box[1])), (14, 42, 52), (5, 18, 26)
)
screen_mask = rounded_layer(
    (screen_box[2] - screen_box[0], screen_box[3] - screen_box[1]), W * 0.115, (255, 255, 255, 255)
).getchannel("A")
face = Image.new("RGBA", (W, W), (0, 0, 0, 0))
face.paste(screen_layer, (int(screen_box[0]), int(screen_box[1])), screen_mask)

fd = ImageDraw.Draw(face)
fd.rounded_rectangle(
    [screen_box[0], screen_box[1], screen_box[2], screen_box[3]],
    radius=int(W * 0.115),
    outline=(70, 255, 208, 90),
    width=int(W * 0.004),
)

# screen inner glow
screen_glow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ImageDraw.Draw(screen_glow).ellipse(
    [W * 0.30, W * 0.335, W * 0.70, W * 0.615], fill=(70, 255, 208, 60)
)
screen_glow = screen_glow.filter(ImageFilter.GaussianBlur(W * 0.05))
face = Image.alpha_composite(face, screen_glow)

# eyes
eyes_glow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
eg = ImageDraw.Draw(eyes_glow)
for x in (W * 0.336, W * 0.586):
    eg.rounded_rectangle([x - W * 0.006, W * 0.383, x + W * 0.078, W * 0.520], radius=W * 0.04, fill=(169, 255, 232, 220))
eyes_glow = eyes_glow.filter(ImageFilter.GaussianBlur(W * 0.012))
face = Image.alpha_composite(face, eyes_glow)

eyes = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ed = ImageDraw.Draw(eyes)
for x in (W * 0.346, W * 0.596):
    ed.rounded_rectangle([x, W * 0.392, x + W * 0.058, W * 0.508], radius=W * 0.029, fill=(190, 255, 240, 255))
face = Image.alpha_composite(face, eyes)

# mouth
mouth = Image.new("RGBA", (W, W), (0, 0, 0, 0))
md = ImageDraw.Draw(mouth)
md.arc([W * 0.442, W * 0.535, W * 0.558, W * 0.605], start=20, end=160, fill=(126, 240, 208, 220), width=int(W * 0.007))
face = Image.alpha_composite(face, mouth)

# cheeks
cheeks = Image.new("RGBA", (W, W), (0, 0, 0, 0))
cd = ImageDraw.Draw(cheeks)
for x in (W * 0.285, W * 0.700):
    cd.ellipse([x - W * 0.012, W * 0.545, x + W * 0.012, W * 0.568], fill=(70, 255, 208, 90))
face = Image.alpha_composite(face, cheeks)

img = Image.alpha_composite(img, face)

# ---- rim highlight ---------------------------------------------------------
rim = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ImageDraw.Draw(rim).rounded_rectangle(
    [pad, pad, W - pad, W - pad], radius=radius, outline=(255, 255, 255, 70), width=int(W * 0.007)
)
img = Image.alpha_composite(img, rim)

# ---- top sheen -------------------------------------------------------------
sheen = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ImageDraw.Draw(sheen).ellipse([-W * 0.10, -W * 0.34, W * 0.62, W * 0.34], fill=(255, 255, 255, 42))
sheen = sheen.filter(ImageFilter.GaussianBlur(W * 0.05))
sheen.putalpha(Image.composite(sheen.getchannel("A"), Image.new("L", (W, W), 0), mask))
img = Image.alpha_composite(img, sheen)

img = img.resize((S, S), Image.LANCZOS)
img.save("assets/icon.png")

sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
img.save("assets/icon.ico", sizes=[(s, s) for s in sizes])
print("wrote assets/icon.png and assets/icon.ico")
