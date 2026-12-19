# 12-20 手機版小圖：長寬各一半＋輕微銳化（省顯示記憶體；使用者看過對照圖說好）。原圖改了要重跑：python tools/make-phone-textures.py
# 產出放在原圖旁邊、檔名多 .phone（js/ball-look.js、js/avatar-real.js、球館陰影圖在手機上改讀這份）
import io, json, struct, glob, os
from PIL import Image, ImageFilter

def small(im, sharp=True):
    s = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
    if not sharp:
        return s
    f = ImageFilter.UnsharpMask(radius=0.8, percent=50, threshold=2)
    if s.mode == 'RGBA':   # 透明度不銳化
        a = s.getchannel('A'); s = s.convert('RGB').filter(f); s.putalpha(a); return s
    return s.filter(f)

def save(im, fmt):
    b = io.BytesIO()
    if fmt == 'PNG':
        im.save(b, 'PNG', optimize=True)
    elif fmt == 'WEBP':
        im.save(b, 'WEBP', quality=92, method=6, exact=True)
    else:
        im.convert('RGB').save(b, 'JPEG', quality=92, subsampling=0, optimize=True)
    return b.getvalue()

def img_file(p, sharp):
    im = Image.open(p); fmt = im.format; root, ext = os.path.splitext(p)
    open(root + '.phone' + ext, 'wb').write(save(small(im.convert('RGB'), sharp), fmt))

def glb_file(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bn = b[28 + n:]
    views = j['bufferViews']
    assert len(j['buffers']) == 1 and not any('EXT_meshopt_compression' in v.get('extensions', {}) for v in views), p
    data = [bn[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in views]
    for img in j.get('images', []):
        i = img['bufferView']; im = Image.open(io.BytesIO(data[i])); fmt = im.format
        if max(im.size) >= 512:
            data[i] = save(small(im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')), fmt)
    out = bytearray()
    for v, d in zip(views, data):
        out += b'\0' * (-len(out) % 4); v['byteOffset'] = len(out); v['byteLength'] = len(d); out += d
    out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out)
    js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * (-len(js) % 4)
    open(p[:-4] + '.phone.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(out)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
for p in glob.glob('assets/img/ball/**/ball_*', recursive=True):
    if '.phone.' not in p:
        img_file(p, 'color' in os.path.basename(p))   # 法線、粗糙度圖不銳化
img_file('assets/models/gym-kit-ao.jpg', False)
for p in glob.glob('assets/models/vroid/*.glb'):
    if not p.endswith('.phone.glb'):
        glb_file(p)
