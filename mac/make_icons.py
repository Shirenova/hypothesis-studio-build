"""Generate the app icon (.icns) and the menu bar template icon. Build-time only."""
import os, subprocess, sys, shutil
from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1]
os.makedirs(out, exist_ok=True)


def font(size):
    for p in ["/System/Library/Fonts/SFNSRounded.ttf", "/System/Library/Fonts/Helvetica.ttc",
              "/Library/Fonts/Arial Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"]:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def app_icon(size):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    m = int(size * 0.09)
    d.rounded_rectangle([m, m, size - m, size - m], radius=int(size * 0.2), fill="#4a6cf7")
    f = font(int(size * 0.38))
    d.text((size / 2, size / 2), "HS", fill="white", font=f, anchor="mm")
    return img


iconset = os.path.join(out, "AppIcon.iconset")
shutil.rmtree(iconset, ignore_errors=True)
os.makedirs(iconset)
for s in [16, 32, 128, 256, 512]:
    app_icon(s).save(os.path.join(iconset, f"icon_{s}x{s}.png"))
    app_icon(s * 2).save(os.path.join(iconset, f"icon_{s}x{s}@2x.png"))
subprocess.run(["iconutil", "-c", "icns", iconset, "-o", os.path.join(out, "AppIcon.icns")], check=True)
shutil.rmtree(iconset)

app_icon(256).save(os.path.join(out, "app_icon.png"))  # shown in the Settings window

# Menu bar: black-on-transparent template image (macOS tints it for light/dark).
s = 44
img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.ellipse([3, 3, s - 3, s - 3], outline="black", width=4)
d.text((s / 2, s / 2 + 1), "HS", fill="black", font=font(18), anchor="mm")
img.save(os.path.join(out, "menubar_icon.png"))
print("icons written to", out)
