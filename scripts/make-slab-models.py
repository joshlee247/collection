"""Makes the surface maps for the 3D slab replicas from photos of real slabs.

PSA: the Celebrations Charizard photo is a cut-out whose alpha channel records how much light the
case's plastic scatters at every point: the stippled frame, the stepped grooves, the clear sleeve
that holds the card and the polished rim. Its colour and alpha become the plastic's surface map,
with the label and card windows cleared (the app puts its own label and card behind them). A
height map from the stipple lets the texture catch light as the slab turns.

TAG: the Ascended Heroes Pikachu photo (on black) gives the clear outer rim, whose brightness is
the light its ridges catch; the black insert inside it is drawn by the app as vector artwork.

Back (optional): a straight-on photo of the back of a PSA slab gives the real Pokémon card back,
the silver shield tab on the back of the label, and the PSA letters on it as a mask.

Usage: python3 scripts/make-slab-models.py <path to joshlee.io>/public/images/cards/slabs [<PSA back photo>]
Writes public/images/slab-models/{psa-skin,psa-height,tag-rim}.webp, and with the back photo
{card-back,psa-shield,psa-mark}.webp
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

# --- Card back ---------------------------------------------------------------------------------
# Optional second argument: a straight-on photo of the back of a PSA slab (960×1262, the card back
# at x 191–722, y 413–1128). The card back is cut out and squared to 63:88.
if len(sys.argv) > 2:
    back = Image.open(sys.argv[2]).convert("RGB").crop((191, 413, 722, 1128))
    back = back.resize((1008, 1408), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=60, threshold=2))
    corners = Image.new("L", back.size, 0)
    ImageDraw.Draw(corners).rounded_rectangle((0, 0, back.width - 1, back.height - 1), radius=52, fill=255)
    back.putalpha(corners)
    back.save(out / "card-back.webp", quality=88, method=6)
    print("card back:", back.size)

    # The back of the PSA label (x 169–743, y 122–297 in that photo): the silver shield tab
    # (x 400–514, its point at 457, 222; its top is under the case's frame), cut out with its shape, and the PSA letters on it as a
    # mask, which the app uses for the marks pressed into the label's black band.
    photo = Image.open(sys.argv[2]).convert("RGB")
    box = (398, 126, 516, 224)
    shield = photo.crop(box)
    sw, sh = shield.size
    s = 6
    shape = Image.new("L", (sw * s, sh * s), 0)
    ImageDraw.Draw(shape).polygon(
        [((x - box[0]) * s, (y - box[1]) * s) for x, y in [(400.5, 126), (513.5, 126), (513.5, 202), (457, 221.5), (400.5, 202)]],
        fill=255,
    )
    shield = shield.resize(shape.size, Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=2.5, percent=70, threshold=2))
    shield.putalpha(shape.filter(ImageFilter.GaussianBlur(1.5)))
    shield.save(out / "psa-shield.webp", quality=88, method=6)
    # Letters: the saturated (blue and red) pixels on the silver.
    letters = photo.crop((404, 146, 510, 192))
    lw, lh = letters.size
    sat = Image.eval(
        ImageChops.subtract(
            ImageChops.lighter(ImageChops.lighter(*letters.split()[:2]), letters.split()[2]),
            ImageChops.darker(ImageChops.darker(*letters.split()[:2]), letters.split()[2]),
        ),
        lambda v: max(0, min(255, (v - 35) * 4)),
    )
    mark = sat.resize((lw * 6, lh * 6), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2)).point(lambda v: 255 if v > 120 else 0)
    mark = mark.filter(ImageFilter.GaussianBlur(1.2))
    Image.merge("RGBA", (Image.new("L", mark.size, 255),) * 3 + (mark,)).save(out / "psa-mark.webp", quality=90, method=6)
    print("psa shield:", shield.size, "mark:", mark.size)
