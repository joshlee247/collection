"""Makes the surface maps for the 3D slab replicas from photos of real slabs.

PSA: the Celebrations Charizard photo is a cut-out whose alpha channel records how much light the
case's plastic scatters at every point: the stippled frame, the stepped grooves, the clear sleeve
that holds the card and the polished rim. Its colour and alpha become the plastic's surface map,
with the label and card windows cleared (the app puts its own label and card behind them). A
height map from the stipple lets the texture catch light as the slab turns.

TAG: the Ascended Heroes Pikachu photo (on black) gives the clear outer rim, whose brightness is
the light its ridges catch; the black insert inside it is drawn by the app as vector artwork.

Usage: python3 scripts/make-slab-models.py <path to joshlee.io>/public/images/cards/slabs
Writes public/images/slab-models/{psa-skin,psa-height,tag-rim}.webp
"""

import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

source = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / "public" / "images" / "slab-models"
out.mkdir(parents=True, exist_ok=True)

# --- PSA -------------------------------------------------------------------------------------
im = Image.open(source / "charizard_celebrations_psa_10.png").convert("RGBA")
W, H = im.size  # 2073 x 3499: the whole case, photographed straight on
alpha = im.getchannel("A")
clear = Image.new("L", im.size, 255)
draw = ImageDraw.Draw(clear)
draw.rectangle((176, 134, 1904, 634), fill=0)  # the label insert (red frame), logo sticker included
draw.rectangle((905, 470, 1180, 640), fill=0)
draw.rounded_rectangle((239, 965, 1836, 3192), radius=62, fill=0)  # the card
clear = clear.filter(ImageFilter.GaussianBlur(1.2))
im.putalpha(ImageChops.multiply(alpha, clear))
skin = im.resize((1300, round(1300 * H / W)), Image.LANCZOS)
skin.save(out / "psa-skin.webp", quality=80, method=6)

# Height: the stipple and groove detail (luminance minus its blur), centred on mid grey.
lum = Image.open(source / "charizard_celebrations_psa_10.png").convert("L")
detail = ImageChops.subtract(lum, lum.filter(ImageFilter.GaussianBlur(6)), scale=1, offset=128)
detail = detail.resize((1024, round(1024 * H / W)), Image.LANCZOS)
detail.save(out / "psa-height.webp", quality=85, method=6)
print("psa:", skin.size, "height:", detail.size)

# --- TAG -------------------------------------------------------------------------------------
tag = Image.open(source / "ascended_pikachu_tag_10.png").convert("RGB")
case = (8, 10, 496, 830)  # the case's outline in the photo
insert = (38, 40, 466, 802)  # the black insert inside the clear rim
rim = tag.crop(case).convert("L")
rw, rh = rim.size
mask = Image.new("L", (rw, rh), 255)
ImageDraw.Draw(mask).rounded_rectangle(
    (insert[0] - case[0] + 1, insert[1] - case[1] + 1, insert[2] - case[0] - 1, insert[3] - case[1] - 1),
    radius=12,
    fill=0,
)
outline = Image.new("L", (rw, rh), 0)
ImageDraw.Draw(outline).rounded_rectangle((0, 0, rw - 1, rh - 1), radius=24, fill=255)
mask = ImageChops.multiply(mask, outline).filter(ImageFilter.GaussianBlur(0.8))
# On black, brightness is the light the clear plastic sends back: use it as the alpha of white.
light = rim.point(lambda v: max(0, min(255, (v - 8) * 1.15)))
scale = 3
rgba = Image.merge("RGBA", (Image.new("L", (rw, rh), 248),) * 3 + (ImageChops.multiply(light, mask),))
rgba = rgba.resize((rw * scale, rh * scale), Image.LANCZOS)
rgba.save(out / "tag-rim.webp", quality=88, method=6)
print("tag rim:", rgba.size)
