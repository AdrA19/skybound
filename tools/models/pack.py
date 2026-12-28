# One picture per plane from all its paints: python pack.py model.glb out.webp out.json. Plain paints become colours, printed ones go into the picture.
import sys, struct, json, io
from PIL import Image
glb, out, info = sys.argv[1:4]
b = open(glb, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); base = 28 + n
def image(i):
    v = j['bufferViews'][j['images'][i]['bufferView']]; o = base + v.get('byteOffset', 0); return Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGBA')
REPAINT = 'fa18' in glb                                   # show paint (Blue Angels, flown without a gun): turned into navy grey
def grey(im):
    from PIL import ImageOps
    l = ImageOps.autocontrast(im.convert('L'), cutoff=2).point(lambda v: 112 + v * 0.26); r = Image.merge('RGBA', (l.point(lambda v: v * 0.95), l, l.point(lambda v: min(255, v * 1.035)), im.getchannel('A'))); return r
# Foreign markings that are part of the picture (see marks.cjs)
import os
KEY = os.path.basename(glb)[:-4]; byname = {}
for m in j['materials']:
    t = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if t: x = j['textures'][t['index']]; byname[m['name']] = x.get('extensions', {}).get('EXT_texture_webp', x)['source']
raw = image
def image(i):
    im = raw(i); who = [n for n, q in byname.items() if q == i]; is_ = lambda t: any(t in n for n in who)
    if KEY == 'su27':                                      # Ukraine: the outer sides of the fins take the paint of the inner ones, the rings on the wings go
        if is_('fin_po'): return raw(byname['su_fin_pi_paint_side'])
        if is_('fin_so'): return raw(byname['su_fin_si_paint_side'])
        if is_('paint_top') or is_('paint_bottom'):
            px = im.load(); W0, H0 = im.size; hit = [(x, y) for y in range(H0) for x in range(W0) if px[x, y][0] > 150 and px[x, y][1] > 130 and px[x, y][2] < 130]
            for side in (0, 1):
                h = [p for p in hit if (p[0] > W0 / 2) == side]
                if len(h) > 20: xs = sorted(p[0] for p in h); ys = sorted(p[1] for p in h); q = len(h) // 50; a, b, c, d = xs[q] - 12, ys[q] - 12, xs[-q - 1] + 12, ys[-q - 1] + 12; im.paste(im.crop((a, d + 6, c, d + 6 + d - b)), (a, b))
    if KEY == 'mig29' and is_('fus_paint_top'): im.paste((71, 80, 90, 255), (46, 480, 508, 966))      # Polish badge
    if KEY == 'su17' and is_('paint_side'): im.paste((88, 88, 59, 255), (1800, 0, 2048, 226))         # Polish show tail
    if KEY == 'jf17' and is_('paint'):                      # Pakistan's flag: plain grey with the soft shades of the old paint
        px = im.load()
        for y in range(im.height):
            for x in range(im.width):
                r, g, b, a = px[x, y]
                if g > r + 25 and g > b + 15: v = max(-14, min(14, (g - 116) // 2)); px[x, y] = (146 + v, 154 + v, 160 + v, a)
                elif max(r, g, b) > 120 and (min(r, g, b) > 120 or r > b + 40): px[x, y] = (146, 154, 160, a)
                elif g > 70 and g > r: px[x, y] = (130, 138, 144, a)
    return im
mats, pics = [], {}
for m in j['materials']:
    p = m.get('pbrMetallicRoughness', {}); f = p.get('baseColorFactor', [1, 1, 1, 1]); t = p.get('baseColorTexture'); e = {'factor': f, 'blend': m.get('alphaMode') == 'BLEND'}
    if t:
        x = j['textures'][t['index']]; i = x.get('extensions', {}).get('EXT_texture_webp', x)['source']; im = pics.get(i) or (grey(image(i)) if REPAINT and image(i).width * image(i).height >= 6000 else image(i)); pics[i] = im
        if im.width * im.height < 6000: e['palette'] = [im.width, im.height, [list(im.getpixel((min(im.width - 1, k * 4 + 2), im.height // 2))) for k in range(im.width // 4)]]
        if REPAINT and 'palette' in e: e['palette'][2] = [[118, 124, 128, c[3]] if c[2] > c[0] * 1.6 and c[2] > 60 or c[0] > c[2] * 2 and c[0] > 130 and c[1] > 100 else c for c in e['palette'][2]]
        else: e['pic'] = i
    if KEY == 'jf17' and 'palette' in e: e['palette'][2] = [[140, 148, 154, c[3]] if c[1] > c[0] + 25 and c[1] > c[2] + 15 else c for c in e['palette'][2]]
    if KEY == 'jf17' and not t and f[1] > f[0] * 1.5 and f[1] > f[2] * 1.3: e['factor'] = [0.26, 0.29, 0.32, f[3]]
    mats.append(e)
big = sorted({e['pic'] for e in mats if 'pic' in e}, key=lambda i: -pics[i].height)
def lay(k, W, H):
    x = y = row = 0; r = {}
    for i in sorted(big, key=lambda i: -(pics[i].height)):
        w, h = max(8, int(pics[i].width * k)), max(8, int(pics[i].height * k)); 
        turn = h > w * 1.6 and False
        if x + w + 4 > W: x, y, row = 0, y + row + 4, 0
        if w + 4 > W or y + h + 4 > H - 20: return None
        r[i] = [x + 2, y + 2, w, h]; x += w + 4; row = max(row, h)
    return r
W = H = int(sys.argv[4]) if len(sys.argv) > 4 else 1536; k = 1.0
while (r := lay(k, W, H)) is None: k *= 0.985          # {} = no pictures at all, only colours
sheet = Image.new('RGB', (W, H), (255, 255, 255))
for i, (x, y, w, h) in r.items():
    im = pics[i].convert('RGB').resize((w, h), Image.LANCZOS)
    sheet.paste(im.resize((w + 4, h + 4)), (x - 2, y - 2)); sheet.paste(im, (x, y))
sheet.save(out, quality=80, method=6)
json.dump({'mats': mats, 'rects': {str(i): v for i, v in r.items()}, 'size': [W, H], 'k': k}, open(info, 'w')); print(out.split('/')[-1], 'scale %.2f' % k, len(open(out, 'rb').read()) // 1024, 'KB')
