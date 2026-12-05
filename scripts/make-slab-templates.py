"""Makes empty slab templates from real photos of a PSA and a TAG slab.

The card window is cut out (transparent, with the card's rounded corners) so any card image can
sit underneath, and the label's printed text is blanked so the app can print its own. The case,
its edges, the PSA logo and the TAG plate stay as photographed.

Usage: python3 scripts/make-slab-templates.py <path to joshlee.io>/public/images/cards/slabs
Writes public/images/slab-templates/{psa,tag}.webp and prints the boxes for lib/slab-templates.ts.
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

source = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / "public" / "images" / "slab-templates"
out.mkdir(parents=True, exist_ok=True)


def median_color(im, box):
    pixels = sorted(im.crop(box).convert("RGB").get_flattened_data(), key=sum)
    return pixels[len(pixels) // 2] + (255,)


def cut_window(im, box, radius):
    """Make the card window transparent, feathering its edge by a pixel so it blends."""
    mask = Image.new("L", im.size, 255)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=radius, fill=0)
    mask = mask.filter(ImageFilter.GaussianBlur(1))
    alpha = im.getchannel("A")
    im.putalpha(Image.composite(alpha, Image.new("L", im.size, 0), mask))


def save(im, name, scale, card, label, extra=""):
    if scale != 1:
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    im.save(out / f"{name}.webp", quality=84, method=6)
    w, h = im.size
    pct = lambda box: [round(box[0] / sw * 100, 3), round(box[1] / sh * 100, 3),
                       round((box[2] - box[0]) / sw * 100, 3), round((box[3] - box[1]) / sh * 100, 3)]
    print(f"{name}: {w}x{h} card {pct(card)} label {pct(label)} {extra}")


# PSA: the 2073x3499 photo of the Celebrations Charizard (transparent background).
im = Image.open(source / "charizard_celebrations_psa_10.png").convert("RGBA")
sw, sh = im.size
psa_label = (222, 192, 1862, 578)          # inside the red frame
psa_logo = (905, 470, 1180, 630)           # the PSA logo sticker, kept
psa_card = (241, 967, 1834, 3190)
white = median_color(im, (240, 200, 330, 250))
draw = ImageDraw.Draw(im)
x0, y0, x1, y1 = psa_label
draw.rectangle((x0, y0, x1, psa_logo[1]), fill=white)
draw.rectangle((x0, psa_logo[1], psa_logo[0], y1), fill=white)
draw.rectangle((psa_logo[2], psa_logo[1], x1, y1), fill=white)
cut_window(im, psa_card, radius=60)
save(im, "psa", 0.4, psa_card, psa_label, f"logo {[round(v / sw * 100, 3) if i % 2 == 0 else round(v / sh * 100, 3) for i, v in enumerate(psa_logo)]}")

# TAG: the 508x837 photo of the Phantasmal Flames Mega Charizard X (black background).
im = Image.open(source / "mega_charizard_x_sir_tag_10.png").convert("RGBA")
sw, sh = im.size
tag_label = (60, 66, 446, 193)             # inside the white outline
tag_plate = (196, 50, 312, 76)             # the TAG plate on the outline, kept
tag_card = (57, 222, 451, 766)
black = median_color(im, (70, 170, 250, 190))
draw = ImageDraw.Draw(im)
x0, y0, x1, y1 = tag_label
draw.rectangle((x0, tag_plate[3], x1, y1), fill=black)
draw.rectangle((x0, y0, tag_plate[0], tag_plate[3]), fill=black)
draw.rectangle((tag_plate[2], y0, x1, tag_plate[3]), fill=black)
cut_window(im, tag_card, radius=13)
save(im, "tag", 1, tag_card, tag_label)

# The PSA logo sticker on its own, for the 3D slab's label (a holographic sticker in the viewer).
logo = Image.open(source / "charizard_celebrations_psa_10.png").convert("RGB").crop((918, 482, 1166, 628))
logo.save(out / "psa-logo.webp", quality=90, method=6)
print("psa-logo:", logo.size)
