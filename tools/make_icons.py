"""توليد أيقونات التطبيق (PNG) من نفس هوية الشعار."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "assets" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
SCALE = 4


def hex_rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def make_icon(size):
    s = size * SCALE
    top = hex_rgb("#14806a")
    mid = hex_rgb("#0d5d49")
    bottom = hex_rgb("#083f31")
    grad = Image.new("RGB", (1, s))
    for y in range(s):
        t = y / max(1, s - 1)
        color = lerp(top, mid, t / 0.55) if t <= 0.55 else lerp(mid, bottom, (t - 0.55) / 0.45)
        grad.putpixel((0, y), color)
    grad = grad.resize((s, s))

    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.27), fill=255)
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(img)

    stroke = max(2, int(s * 0.052))
    white = (255, 255, 255, 255)
    gold = hex_rgb("#e7c778")
    d.line(
        [(s * 0.265, s * 0.665), (s * 0.265, s * 0.465), (s * 0.5, s * 0.285),
         (s * 0.735, s * 0.465), (s * 0.735, s * 0.665)],
        fill=white, width=stroke, joint="curve",
    )
    d.line(
        [(s * 0.405, s * 0.565), (s * 0.475, s * 0.635), (s * 0.615, s * 0.47)],
        fill=gold, width=stroke, joint="curve",
    )

    return img.resize((size, size), Image.LANCZOS)


for target, name in ((192, "icon-192.png"), (512, "icon-512.png"), (180, "apple-touch-icon.png")):
    icon = make_icon(target)
    if name == "apple-touch-icon.png":
        bg = Image.new("RGB", (target, target), hex_rgb("#083f31"))
        bg.paste(icon, (0, 0), icon)
        bg.save(OUT / name, "PNG", optimize=True)
    else:
        icon.save(OUT / name, "PNG", optimize=True)
    print("wrote", OUT / name)
