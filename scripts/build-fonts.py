"""Builds src/ui/fonts/*.woff2 from the upstream OFL .ttf files (python scripts/build-fonts.py <folder with the ttf files>): Latin subset, one width for every digit so counters never jitter (CSS `font:` shorthands and canvas text would drop font-variant-numeric)."""
import glob, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'src', 'ui', 'fonts')
FONTS = [('Barlow-Regular', None, 'barlow-400'), ('Barlow-Medium', None, 'barlow-500'), ('Barlow-SemiBold', None, 'barlow-600'), ('Barlow-Bold', None, 'barlow-700'), ('Barlow-ExtraBold', None, 'barlow-800'), ('Barlow-Black', None, 'barlow-900'),
         ('Cinzel', 700, 'cinzel-700'), ('ChakraPetch-Bold', None, 'chakra-petch-700'), ('BigShouldersDisplay', 800, 'big-shoulders-800'), ('Almendra-Bold', None, 'kz-duel-700'),
         ('Philosopher-Regular', None, 'philosopher-400'), ('Philosopher-Bold', None, 'philosopher-700'), ('Alegreya', 500, 'alegreya-500'), ('Alegreya', 750, 'alegreya-750'), ('Kanit-ExtraBoldItalic', None, 'kanit-800i')]
UNICODES = [*range(0x20, 0x7F), *range(0xA0, 0x180), 0x2010, 0x2011, *range(0x2013, 0x2015), *range(0x2018, 0x201F), 0x2020, 0x2022, 0x2026, 0x2030, 0x2032, 0x2033, 0x2039, 0x203A, 0x20AC, 0x2122, *range(0x2190, 0x2194), 0x2212, 0x2248, 0x2260, 0x2264, 0x2265]


def single_subs(font, tag):
    gsub = font['GSUB'].table if 'GSUB' in font else None
    out = {}
    if not gsub: return out
    for rec in gsub.FeatureList.FeatureRecord:
        if rec.FeatureTag != tag: continue
        for i in rec.Feature.LookupListIndex:
            for st in gsub.LookupList.Lookup[i].SubTable:
                st = getattr(st, 'ExtSubTable', st)
                if hasattr(st, 'mapping'): out.update(st.mapping)
    return out


def tabular_digits(font):
    lnum, tnum = single_subs(font, 'lnum'), single_subs(font, 'tnum')
    for table in font['cmap'].tables:
        if not table.isUnicode(): continue
        for cp in range(0x30, 0x3A):
            g = table.cmap.get(cp)
            if g: g = lnum.get(g, g); table.cmap[cp] = tnum.get(g, g)
    cmap, hmtx, glyf, gs = font.getBestCmap(), font['hmtx'], font['glyf'], font.getGlyphSet()
    names = [cmap[c] for c in range(0x30, 0x3A)]
    if len({hmtx[n][0] for n in names}) == 1: return
    width, new = max(hmtx[n][0] for n in names), {}
    for n in names:
        dx = (width - hmtx[n][0]) // 2; pen = TTGlyphPen(gs); gs[n].draw(TransformPen(pen, (1, 0, 0, 1, dx, 0))); new[n] = (pen.glyph(), hmtx[n][1] + dx)
    for n, (g, lsb) in new.items(): glyf[n] = g; hmtx[n] = (width, lsb)


def main():
    os.makedirs(OUT, exist_ok=True); total = 0
    for name, wght, out in FONTS:
        path = next(p for p in glob.glob(os.path.join(SRC, '*.ttf')) if os.path.basename(p).startswith(name)); font = TTFont(path)
        if wght: font = instancer.instantiateVariableFont(font, {'wght': wght})
        tabular_digits(font)
        opt = subset.Options(); opt.layout_features = ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'liga']; opt.hinting = False; opt.flavor = 'woff2'; opt.name_IDs = ['*']; opt.notdef_outline = True
        s = subset.Subsetter(opt); s.populate(unicodes=UNICODES); s.subset(font)
        if name.startswith('Almendra'):  # Reserved Font Name: a modified copy must be called something else
            for r in font['name'].names:
                if r.nameID in (1, 3, 4, 6, 16): r.string = 'KZDuel-Bold' if r.nameID == 6 else 'KZ Duel'
        dst = os.path.join(OUT, out + '.woff2'); font.flavor = 'woff2'; font.save(dst); total += os.path.getsize(dst)
        f = TTFont(dst); c, h = f.getBestCmap(), f['hmtx']; assert len({h[c[d]][0] for d in range(0x30, 0x3A)}) == 1, out
        print(f'{out:20} {os.path.getsize(dst) / 1024:6.1f} KB  asc {f["hhea"].ascent / f["head"].unitsPerEm:.2f} desc {f["hhea"].descent / f["head"].unitsPerEm:.2f}')
    print(f'total {total / 1024:.0f} KB')


main()
