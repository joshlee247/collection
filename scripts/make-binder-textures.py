"""Bakes the binder cover materials into periodic relief tiles.

Each material is a height field lit by one key light from the top left. Every tile is written as
a pair the cover composites with plain alpha, so the live page needs no SVG filters or blend modes:

  <mat>-shade.webp  black, alpha = 1 - shade   (the same as multiplying by shade)
  <mat>-spec.webp   white, alpha = spec        (the same as screening by spec)

Everything wraps at the tile edge (periodic noise, wrapped differences), so tiles never seam.

Usage: python3 scripts/make-binder-textures.py
Writes public/images/binder/tex/*.webp and prints each file's size.
"""

from pathlib import Path

import numpy as np
from PIL import Image

N = 384
OUT = Path(__file__).resolve().parent.parent / "public" / "images" / "binder" / "tex"
L = np.array([-0.5, -0.62, 0.6])
L = L / np.linalg.norm(L)
HV = L + np.array([0.0, 0.0, 1.0])
HV = HV / np.linalg.norm(HV)


def periodic_noise(rng, cutoff, n=N):
    """Smooth periodic noise: white noise low-passed in the frequency domain, scaled to -1..1."""
    f = np.fft.fftfreq(n) * n
    r = np.hypot(*np.meshgrid(f, f))
    spectrum = np.fft.fft2(rng.standard_normal((n, n))) * np.exp(-((r / cutoff) ** 2))
    field = np.real(np.fft.ifft2(spectrum))
    return field / np.abs(field).max()


def periodic_blur(h, sigma):
    """Gaussian blur that wraps at the tile edge."""
    f = np.fft.fftfreq(h.shape[0])
    fx, fy = np.meshgrid(f, f)
    kernel = np.exp(-2 * (np.pi * sigma) ** 2 * (fx**2 + fy**2))
    return np.real(np.fft.ifft2(np.fft.fft2(h) * kernel))


def normals_of(h, k):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * k
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * k
    n = np.stack([-dx, -dy, np.ones_like(h)], axis=-1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def light(n, ao_height, spec_gain=1.0):
    d = np.maximum(0, n @ L) / L[2]
    ao = 0.62 + 0.38 * np.minimum(1, ao_height)
    shade = 0.34 + 0.66 * np.minimum(1, d) * ao
    s = np.maximum(0, n @ HV) ** 48 - 0.9 * HV[2] ** 48
    spec = np.minimum(1, 0.42 * np.maximum(0, d - 1) + 0.55 * np.maximum(0, s))
    return np.clip(shade, 0, 1), np.clip(spec * spec_gain, 0, 1)


BUDGET = 40 * 1024


def save(name, shade, spec):
    """Writes each tile at the best alpha quality that fits the per-tile budget."""
    OUT.mkdir(parents=True, exist_ok=True)
    for suffix, colour, alpha in (("shade", 0, 1 - shade), ("spec", 255, spec)):
        if alpha is None:
            continue
        rgba = np.full((N, N, 4), colour, np.uint8)
        rgba[..., 3] = np.round(np.clip(alpha, 0, 1) * 255)
        image = Image.fromarray(rgba, "RGBA")
        path = OUT / f"{name}-{suffix}.webp"
        for quality in (90, 80, 70, 60, 50, 42, 36, 30, 24, 20):
            image.save(path, quality=quality, alpha_quality=quality, method=6)
            if path.stat().st_size <= BUDGET:
                break


def exotec(cells=32, seed=7, relief=1.15, spec_gain=0.3):
    """Exo-Tec: a tight diamond micro-weave pressed into matte synthetic leather.

    Pillows sit on a 45-degree lattice, `cells` diamonds across the tile. The grooves along one
    diagonal are wider than the other, so from a distance it reads as a fine diagonal twill and up
    close as woven diamonds. Low relief and a broad, weak highlight keep it satin-matte. More than
    32 cells puts a diamond under 3px at 1x.
    """
    rng = np.random.default_rng(seed)
    v, u = (np.mgrid[0:N, 0:N] + 0.5) / N
    a, b = (u + v) * cells, (u - v) * cells
    fa, fb = a - np.floor(a), b - np.floor(b)
    ia = np.floor(a).astype(int) % (2 * cells)
    ib = np.floor(b).astype(int) % (2 * cells)
    pillow = np.sin(np.pi * fa) ** 0.42 * np.sin(np.pi * fb) ** 0.66
    # Over and under: alternate diamonds sit a touch higher, and each has its own height.
    parity = ((ia + ib) % 2) * 2 - 1
    jitter = rng.random((2 * cells, 2 * cells))[ia, ib]
    h = pillow * (1 + 0.05 * parity + 0.07 * (jitter - 0.5))
    # Padded softness: a slow swell under the weave, and a little tooth on top.
    lo = np.zeros((N, N))
    for _ in range(5):
        p, q = rng.integers(1, 4, size=2)
        s, t = rng.random(2) * 2 * np.pi
        lo += np.sin(u * 2 * np.pi * p + s) * np.sin(v * 2 * np.pi * q + t)
    micro = periodic_blur(rng.random((N, N)) - 0.5, 0.8)
    h = periodic_blur(h, 0.7) + lo * 0.012 + micro / np.abs(micro).max() * 0.02
    shade, spec = light(normals_of(h, relief), 0.5 + 0.5 * h, spec_gain)
    # Matte: lift the floor so grooves are soft, not cracks.
    return 0.22 + 0.78 * shade, spec


def vinyl():
    rng = np.random.default_rng(11)
    h = sum(periodic_noise(rng, c) * w for c, w in ((6, 0.6), (18, 0.28), (48, 0.12))) * 0.25
    shade, spec = light(normals_of(h, 2.6), np.ones_like(h))
    return shade, spec


def thread_profile(t):
    """Across one thread (t in 0..1): a rounded crown."""
    return np.sin(np.clip(t, 0, 1) * np.pi) ** 0.7


def weave(threads, over, width_jitter, rng, slubs=0.0):
    """A woven height field. over(i, j) says whether the warp (vertical thread i) crosses over
    the weft (horizontal thread j). Thread widths and heights jitter per thread."""
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N * threads
    i = np.floor(x).astype(int) % threads
    j = np.floor(y).astype(int) % threads
    fx = x - np.floor(x)
    fy = y - np.floor(y)
    w_warp = 1 - rng.random(threads) * width_jitter
    w_weft = 1 - rng.random(threads) * width_jitter
    h_warp = 0.92 + rng.random(threads) * 0.16
    h_weft = 0.92 + rng.random(threads) * 0.16
    tx = (fx - 0.5) / w_warp[i] + 0.5
    ty = (fy - 0.5) / w_weft[j] + 0.5
    warp = thread_profile(tx) * h_warp[i]
    weft = thread_profile(ty) * h_weft[j]
    if slubs:
        # Here and there a thread thickens for a stretch, as linen does.
        bumps = np.maximum(0, periodic_noise(rng, 10) - (1 - slubs)) / slubs
        warp = warp * (1 + 0.35 * bumps)
        weft = weft * (1 + 0.35 * np.maximum(0, periodic_noise(rng, 10) - (1 - slubs)) / slubs)
    up = over(i, j)
    # The thread on top dips where it goes under at its ends.
    dip_warp = 0.55 + 0.45 * np.sin(fy * np.pi)
    dip_weft = 0.55 + 0.45 * np.sin(fx * np.pi)
    h = np.where(up, warp * dip_warp, weft * dip_weft)
    return h, up


def nylon():
    rng = np.random.default_rng(3)
    h, _ = weave(32, lambda i, j: ((i // 2) + (j // 2)) % 2 == 0, 0.16, rng)
    h = periodic_blur(h + (rng.random((N, N)) - 0.5) * 0.05, 0.6)
    shade, _ = light(normals_of(h, 2.2), 0.4 + 0.6 * h)
    return shade, None


def linen():
    rng = np.random.default_rng(5)
    h, _ = weave(36, lambda i, j: (i + j) % 2 == 0, 0.5, rng, slubs=0.25)
    h = periodic_blur(h + (rng.random((N, N)) - 0.5) * 0.06, 0.6)
    shade, _ = light(normals_of(h, 2.0), 0.4 + 0.6 * h)
    return shade, None


def carbon():
    rng = np.random.default_rng(13)
    tows = 16
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N * tows
    i = np.floor(x).astype(int) % tows
    j = np.floor(y).astype(int) % tows
    fx = x - np.floor(x)
    fy = y - np.floor(y)
    up = ((i + j) // 2) % 2 == 0  # 2x2 twill: the over-two-under-two steps one tow per row
    crown = lambda t: np.sin(np.clip(t * 1.04 - 0.02, 0, 1) * np.pi) ** 0.35
    # Fibres run along each tow.
    fib_v = periodic_noise(rng, 90)
    fib_h = periodic_noise(rng, 90)
    h = np.where(up, crown(fx) * (1 + 0.06 * fib_v), crown(fy) * (1 + 0.06 * fib_h))
    h = periodic_blur(h, 0.5)
    shade, spec = light(normals_of(h, 1.6), 0.5 + 0.5 * h)
    # Horizontal tows catch more of the light.
    spec = np.clip(np.where(up, spec * 0.55, spec * 1.4 + 0.05 * crown(fy)), 0, 1)
    return shade, spec


def holo():
    """Cracked ice: flat facets at random tilts, each catching the light its own way."""
    rng = np.random.default_rng(17)
    cells = 14
    gy, gx = np.mgrid[0:cells, 0:cells]
    px = (gx + 0.5 + (rng.random((cells, cells)) - 0.5) * 0.9) / cells
    py = (gy + 0.5 + (rng.random((cells, cells)) - 0.5) * 0.9) / cells
    tilt = rng.normal(0, 0.32, (cells, cells, 2))
    v, u = (np.mgrid[0:N, 0:N] + 0.5) / N
    cu = np.floor(u * cells).astype(int)
    cv = np.floor(v * cells).astype(int)
    f1 = np.full((N, N), 9.0)
    f2 = np.full((N, N), 9.0)
    owner = np.zeros((N, N, 2), int)
    for oy in range(-2, 3):
        for ox in range(-2, 3):
            ix = (cu + ox) % cells
            iy = (cv + oy) % cells
            dx = px[iy, ix] - u
            dy = py[iy, ix] - v
            dx -= np.round(dx)
            dy -= np.round(dy)
            d = np.hypot(dx, dy)
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d))
            owner = np.where(closer[..., None], np.stack([iy, ix], -1), owner)
            f1 = np.where(closer, d, f1)
    t = tilt[owner[..., 0], owner[..., 1]]
    n = np.stack([t[..., 0], t[..., 1], np.ones((N, N))], -1)
    n = n / np.linalg.norm(n, axis=-1, keepdims=True)
    crack = np.minimum(1, (f2 - f1) / (0.06 / cells))
    shade, spec = light(n, 0.7 + 0.3 * crack)
    shade = 0.55 + 0.45 * shade * (0.75 + 0.25 * crack)
    return shade, spec * crack


if __name__ == "__main__":
    for name, bake in (("exotec", exotec), ("vinyl", vinyl), ("nylon", nylon), ("carbon", carbon), ("linen", linen), ("holo", holo)):
        shade, spec = bake()
        save(name, shade, spec)
    total = 0
    for path in sorted(OUT.glob("*.webp")):
        size = path.stat().st_size
        total += size
        print(f"{path.name:22} {size / 1024:6.1f} KB")
    print(f"{'total':22} {total / 1024:6.1f} KB")
