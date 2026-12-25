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
mats, pics = [], {}
for m in j['materials']:
    p = m.get('pbrMetallicRoughness', {}); f = p.get('baseColorFactor', [1, 1, 1, 1]); t = p.get('baseColorTexture'); e = {'factor': f, 'blend': m.get('alphaMode') == 'BLEND'}
    if t:
        x = j['textures'][t['index']]; i = x.get('extensions', {}).get('EXT_texture_webp', x)['source']; im = pics.get(i) or (grey(image(i)) if REPAINT and image(i).width * image(i).height >= 6000 else image(i)); pics[i] = im
        if im.width * im.height < 6000: e['palette'] = [im.width, im.height, [list(im.getpixel((min(im.width - 1, k * 4 + 2), im.height // 2))) for k in range(im.width // 4)]]
        if REPAINT and 'palette' in e: e['palette'][2] = [[118, 124, 128, c[3]] if c[2] > c[0] * 1.6 and c[2] > 60 or c[0] > c[2] * 2 and c[0] > 130 and c[1] > 100 else c for c in e['palette'][2]]
        else: e['pic'] = i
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
while not (r := lay(k, W, H)): k *= 0.985
sheet = Image.new('RGB', (W, H), (255, 255, 255))
for i, (x, y, w, h) in r.items():
    im = pics[i].convert('RGB').resize((w, h), Image.LANCZOS)
    sheet.paste(im.resize((w + 4, h + 4)), (x - 2, y - 2)); sheet.paste(im, (x, y))
sheet.save(out, quality=80, method=6)
json.dump({'mats': mats, 'rects': {str(i): v for i, v in r.items()}, 'size': [W, H], 'k': k}, open(info, 'w')); print(out.split('/')[-1], 'scale %.2f' % k, len(open(out, 'rb').read()) // 1024, 'KB')
