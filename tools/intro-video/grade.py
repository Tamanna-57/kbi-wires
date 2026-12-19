"""Writes the 3D LUT (.cube) that grades the intro film into the site's palette.

   walls and floor -> zinc, shadows -> steel and graphite,
   green machine frames -> blued graphite, yellow rollers -> tempered blue,
   galvanised wire stays silver.

   python3 tools/intro-video/grade.py grade.cube        (needs numpy)
"""
import sys

import numpy as np

N = 65  # LUT size

g = np.linspace(0, 1, N)
b, gg, r = np.meshgrid(g, g, g, indexing="ij")  # .cube order: red changes fastest
rgb = np.stack([r, gg, b], -1).reshape(-1, 3)
LUMA = np.array([0.2126, 0.7152, 0.0722])


def hsv(c):
    mx, mn = c.max(1), c.min(1)
    d = mx - mn
    s = np.where(mx > 0, d / np.maximum(mx, 1e-9), 0)
    h = np.zeros(len(c))
    r_, g_, b_ = c[:, 0], c[:, 1], c[:, 2]
    m = d > 1e-9
    i = m & (mx == r_)
    h[i] = ((g_ - b_)[i] / d[i]) % 6
    i = m & (mx == g_) & ~(mx == r_)
    h[i] = (b_ - r_)[i] / d[i] + 2
    i = m & (mx == b_) & ~(mx == r_) & ~(mx == g_)
    h[i] = (r_ - g_)[i] / d[i] + 4
    return h * 60, s, mx


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def band(h, lo, hi, soft):
    return smooth(lo - soft, lo + soft, h) * (1 - smooth(hi - soft, hi + soft, h))


def tone(hexs):
    """A colour as multipliers of its own brightness, so shading carries through."""
    c = np.array([int(hexs[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    return c / (c @ LUMA)


H, S, V = hsv(rgb)
Y = rgb @ LUMA

# a gentle S-curve, with blacks lifted toward graphite rather than pure black
LIFT = 0.055
Yc = LIFT + (1 - LIFT) * (0.35 * (3 * Y**2 - 2 * Y**3) + 0.65 * Y)

steel, zinc = tone("#5e6a72"), tone("#eef0ee")
machine = tone("#2b3742")  # blued graphite
roller = tone("#2d45a8") * 0.6 + steel * 0.4  # tempered blue, a little toward steel so it isn't loud

# neutrals: steel in the shadows, zinc in the light, a trace of the original colour
mix = smooth(0.15, 0.85, Yc)[:, None]
neutral = Yc[:, None] * (steel * (1 - mix) + zinc * mix) + 0.12 * (rgb - Y[:, None])

w_green = band(H, 80, 180, 18) * smooth(0.07, 0.18, S)
w_yellow = band(H, 22, 72, 10) * smooth(0.22, 0.45, S)

out = (
    neutral * (1 - w_green - w_yellow)[:, None]
    + (Yc * 0.86)[:, None] * machine * w_green[:, None]
    + (Yc * 0.42)[:, None] * roller * w_yellow[:, None]
)
out = np.clip(out, 0, 1)

with open(sys.argv[1] if len(sys.argv) > 1 else "grade.cube", "w") as f:
    f.write(f"LUT_3D_SIZE {N}\n")
    for row in out:
        f.write(f"{row[0]:.6f} {row[1]:.6f} {row[2]:.6f}\n")
