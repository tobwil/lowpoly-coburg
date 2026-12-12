"""Step 4: rendered landmarks -> stickers with a white edge (public/raetselkarte/img/<slug>.webp) and their anchor
(CACHE/sticker/<slug>.json: footprint centre in px, px per metre, size)."""
import json
import os

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

from common import CACHE, OUT

MIN_PIECE = {'naturkundemuseum': 0.3}  # drop separate bits smaller than this share of the biggest one (default 4 %)


def main():
    src = os.path.join(CACHE, 'lmimg')
    os.makedirs(os.path.join(OUT, 'img'), exist_ok=True)
    os.makedirs(os.path.join(CACHE, 'sticker'), exist_ok=True)
    for fn in sorted(os.listdir(src)):
        if not fn.endswith('.png'):
            continue
        f = fn[:-4]
        im = Image.open(os.path.join(src, fn)).convert('RGBA')
        a = im.getchannel('A').point(lambda v: 255 if v > 20 else 0)
        a = a.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(9))  # thin slivers away
        arr = np.array(a) > 0
        lab, k = ndimage.label(arr)
        if k > 1:
            sizes = ndimage.sum(arr, lab, range(1, k + 1))
            arr = np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz >= MIN_PIECE.get(f, 0.04) * sizes.max()])
            a = Image.fromarray((arr * 255).astype('uint8'))
        body = Image.new('RGBA', im.size)
        body.paste(im, mask=a)
        pad = 40
        big = Image.new('L', (im.width + 2 * pad, im.height + 2 * pad))
        big.paste(a, (pad, pad))
        edge = big.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(2)).point(lambda v: 255 if v > 110 else 0)
        line = edge.filter(ImageFilter.MaxFilter(5))
        out = Image.new('RGBA', big.size)
        out.paste(Image.new('RGBA', big.size, (60, 45, 30, 255)), (5, 8), line.filter(ImageFilter.GaussianBlur(6)).point(lambda v: int(v * .35)))
        out.paste(Image.new('RGBA', big.size, (43, 38, 34, 255)), (0, 0), line)
        out.paste(Image.new('RGBA', big.size, (255, 253, 248, 255)), (0, 0), edge)
        out.alpha_composite(body, (pad, pad))
        bb = out.getbbox()
        out = out.crop(bb)
        m = json.load(open(os.path.join(src, f + '.json')))
        m['ax'] += pad - bb[0]; m['ay'] += pad - bb[1]
        # at most 640 px on the long side: sharp enough for print at the size it has on the map
        sc = min(1.0, 640 / max(out.size))
        if sc < 1:
            out = out.resize((round(out.width * sc), round(out.height * sc)), Image.LANCZOS)
            m['ax'] *= sc; m['ay'] *= sc; m['ppm'] *= sc
        m['w'], m['h'] = out.size
        out.save(os.path.join(OUT, 'img', f + '.webp'), 'WEBP', quality=88, method=6)
        json.dump(m, open(os.path.join(CACHE, 'sticker', f + '.json'), 'w'))
        print('sticker', f, out.size)


if __name__ == '__main__':
    main()
