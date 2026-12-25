# Turns photo textures into the detail layers of the game: python tools/textures.py <folder with name_col.jpg, name_nor.jpg>
# Colour: 0.5 + how much a spot differs from the average, so far mips fade to "no change" and the palette in surfaces.js sets the mean.
# Normal: red and green as in the photo set. Rows bottom first. Sources: polyhaven.com, CC0, 1k JPG (Diffuse, nor_gl).
import sys, os, json
import numpy as np
from PIL import Image
N = 512
LAYERS = [  # name in the shader, photo, contrast
    ('grass', 'leafy_grass', .13), ('crop', 'brown_mud_dry', .12), ('canopy', 'forest_leaves_03', .15), ('rock', 'rock_face_03', .16),
    ('dirt', 'coast_sand_01', .12), ('snow', 'snow_02', .06), ('asphalt', 'asphalt_02', .10), ('concrete', 'concrete_floor_worn_001', .07),
    ('grassFar', 'aerial_grass_rock', .13), ('rockFar', 'aerial_rocks_02', .17), ('canopyFar', None, .17), ('slate', 'grey_roof_tiles', .13),
    ('clay', 'clay_roof_tiles_02', .15), ('plaster', 'painted_plaster_wall', .05), ('brick', 'red_brick_03', .14), ('sheet', 'corrugated_iron_02', .13)]
src, out = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'vendor', 'textures')
def blur(a, s):  # wraps around, like the texture
    f = np.fft.fftfreq(a.shape[0]); g = np.exp(-2 * (np.pi * s) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * (g[..., None] if a.ndim == 3 else g), axes=(0, 1)))
def crowns():    # tree tops from above
    r = np.random.default_rng(5); h = np.zeros((N, N)); y, x = np.mgrid[0:N, 0:N]
    for c, amp in ((11, 1.), (27, .45)):
        p = (np.stack(np.mgrid[0:c, 0:c], -1).reshape(-1, 2) + r.random((c * c, 2))) * N / c; d = np.full((N, N), 9.)
        for py, px in p:
            dx = (x - px + N / 2) % N - N / 2; dy = (y - py + N / 2) % N - N / 2
            d = np.minimum(d, (dx * dx + dy * dy) * (c / N) ** 2)
        h += np.maximum(0, 1 - d) * amp
    h += blur(r.standard_normal((N, N)), 1.2) * .5
    n = np.stack([np.roll(h, 1, 1) - np.roll(h, -1, 1), np.roll(h, 1, 0) - np.roll(h, -1, 0)], -1) * 5
    return np.repeat((.25 + h * .5).clip(.02)[..., None], 3, 2), n / np.sqrt(1 + (n ** 2).sum(-1, keepdims=True))
total = 0
for name, photo, want in LAYERS:
    if photo:
        read = lambda k: np.asarray(Image.open(os.path.join(src, f'{photo}_{k}.jpg')).convert('RGB').resize((N, N), Image.LANCZOS), float)[::-1] / 255
        c, n = read('col') ** 2.2, read('nor')[..., :2] * 2 - 1
    else: c, n = crowns()
    mean = c.mean((0, 1)); c = c / (.35 * mean + .65 * blur(c, N / 7).clip(1e-3)) ; c /= c.mean((0, 1))
    c = c.mean(-1, keepdims=True) * .4 + c * .6                 # the palette brings most of the hue
    gain = min(3.2, want / (c.mean(-1) - 1).std()); code = (.5 + gain * (c - 1)).clip(0, 1); code += .5 - code.mean((0, 1))
    n = n - n.mean((0, 1))
    for kind, a in (('c', code), ('n', np.dstack([n * .5 + .5, np.full((N, N), .5)]))):
        f = os.path.join(out, f'{name}-{kind}.webp'); Image.fromarray((a.clip(0, 1) * 255 + .5).astype(np.uint8)).save(f, quality=80 if kind == 'c' else 72, method=6); total += os.path.getsize(f)
    print(name, 'gain %.2f' % gain, 'std %.3f' % (code.mean(-1).std()), 'normal std %.2f' % n.std())
json.dump([l[0] for l in LAYERS], open(os.path.join(out, 'layers.json'), 'w')); print('total KB', total // 1024)
