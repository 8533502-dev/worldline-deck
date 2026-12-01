#!/usr/bin/env python3
"""把 内容.json 打包成一个能离线放映的 HTML：引擎、图片、视频、字体都塞进同一个文件。

用法：
  python3 build.py 内容.json                 # 输出到同目录、同名 .html
  python3 build.py 内容.json -o 路演.html
  python3 build.py 内容.json --no-font       # 不内嵌字体（快，但别的电脑可能字体不一样）
"""
import argparse, base64, json, mimetypes, os, re, shutil, sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
ENGINE = SKILL / 'engine'
VENV_PY = SKILL / '.venv' / 'bin' / 'python'

try:
    from fontTools import subset as ft_subset  # noqa
    HAVE_FT = True
except Exception:
    HAVE_FT = False
    if VENV_PY.exists() and Path(sys.prefix).resolve() != (SKILL / '.venv').resolve() and '--no-font' not in sys.argv:
        os.execv(str(VENV_PY), [str(VENV_PY), __file__, *sys.argv[1:]])

MEDIA_EXT = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.mp4', '.webm', '.mov', '.m4v', '.avif'}
VIDEO_EXT = {'.mp4', '.webm', '.mov', '.m4v'}
BIG_VIDEO = 30 * 1024 * 1024
FONT_FILES = {300: 'SourceHanSansSC-Light.otf', 400: 'SourceHanSansSC-Regular.otf', 500: 'SourceHanSansSC-Medium.otf', 700: 'SourceHanSansSC-Bold.otf'}
FONT_DIRS = [Path.home() / 'Library/Fonts', Path('/Library/Fonts'), Path('/System/Library/Fonts'), SKILL / 'assets' / 'fonts']
UI_TEXT = ('下一步上一步总览备注演讲者视图全屏黑屏跳到第几页回车最后一页帮助这一页没有备注拍现在计时归零浏览器拦住了弹窗请允许本页面弹出窗口'
           '目录谢谢第页共一二三四五六七八九十百千万亿元年月日号时分秒％：，。、！？；“”‘’（）《》【】—…·')


def walk_strings(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for v in o.values():
            yield from walk_strings(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk_strings(v)


def data_url(p: Path):
    mt = mimetypes.guess_type(p.name)[0] or 'application/octet-stream'
    if p.suffix.lower() == '.svg':
        mt = 'image/svg+xml'
    if p.suffix.lower() == '.mov':
        mt = 'video/mp4'
    return f'data:{mt};base64,' + base64.b64encode(p.read_bytes()).decode()


def svg_inline(p: Path):
    s = p.read_text(encoding='utf-8')
    s = re.sub(r'<\?xml.*?\?>', '', s, flags=re.S)
    s = re.sub(r'<!DOCTYPE.*?>', '', s, flags=re.S)
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    return s.strip()


def find_font(name):
    for d in FONT_DIRS:
        f = d / name
        if f.exists():
            return f
    return None


def build_fonts(chars: str):
    if not HAVE_FT:
        print('· 没装 fontTools，字体不内嵌（本机放映没问题，换电脑可能字体不同）')
        return ''
    from fontTools import subset
    from io import BytesIO
    from fontTools.ttLib import TTFont
    chars = ''.join(sorted(set(chars)))
    out = []
    for w, name in FONT_FILES.items():
        f = find_font(name)
        if not f:
            print(f'· 没找到字体 {name}，跳过')
            continue
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['kern', 'liga', 'palt', 'vert', 'locl']
        opts.name_IDs = []
        opts.hinting = False
        opts.desubroutinize = True
        font = TTFont(str(f), lazy=True)
        s = subset.Subsetter(options=opts)
        s.populate(text=chars)
        s.subset(font)
        buf = BytesIO()
        font.flavor = 'woff2'
        font.save(buf)
        b64 = base64.b64encode(buf.getvalue()).decode()
        out.append(f"@font-face{{font-family:'DeckSans';font-weight:{w};font-style:normal;font-display:block;src:url(data:font/woff2;base64,{b64}) format('woff2')}}")
    return '\n'.join(out)


def build_latin(chars: str):
    """刊物风格：英文、数字用 Jost（世界线标志的英文字体，OFL），可变字重 100–900，只留用到的拉丁字符。"""
    f = SKILL / 'assets' / 'fonts' / 'Jost-Variable.ttf'
    if not HAVE_FT or not f.exists():
        return ''
    from fontTools import subset
    from io import BytesIO
    from fontTools.ttLib import TTFont
    lat = ''.join(sorted({c for c in chars if ord(c) < 0x2000}))
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['kern', 'liga', 'tnum', 'lnum']; opts.name_IDs = []; opts.hinting = False
    font = TTFont(str(f)); ss = subset.Subsetter(options=opts); ss.populate(text=lat); ss.subset(font)
    buf = BytesIO(); font.flavor = 'woff2'; font.save(buf)
    b64 = base64.b64encode(buf.getvalue()).decode()
    return f"@font-face{{font-family:'DeckLatin';font-weight:100 900;font-style:normal;font-display:block;src:url(data:font/woff2;base64,{b64}) format('woff2')}}"


def build_serif(chars: str):
    """杂志风格：标题用思源宋体（Source Han Serif，OFL），只留用到的字。"""
    if not HAVE_FT:
        return ''
    from fontTools import subset
    from io import BytesIO
    from fontTools.ttLib import TTFont
    chars = ''.join(sorted(set(chars)))
    out = []
    for w, name in {500: 'SourceHanSerifSC-Medium.otf', 600: 'SourceHanSerifSC-SemiBold.otf'}.items():
        f = find_font(name)
        if not f:
            print(f'· 没找到字体 {name}，标题会用系统宋体')
            continue
        opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['kern', 'liga', 'palt', 'locl']; opts.name_IDs = []; opts.hinting = False; opts.desubroutinize = True
        font = TTFont(str(f), lazy=True); ss = subset.Subsetter(options=opts); ss.populate(text=chars); ss.subset(font)
        buf = BytesIO(); font.flavor = 'woff2'; font.save(buf)
        b64 = base64.b64encode(buf.getvalue()).decode()
        out.append(f"@font-face{{font-family:'DeckSerif';font-weight:{w};font-style:normal;font-display:block;src:url(data:font/woff2;base64,{b64}) format('woff2')}}")
    return '\n'.join(out)


def js_json(o):
    return json.dumps(o, ensure_ascii=False).replace('</', '<\\/')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('json')
    ap.add_argument('-o', '--out')
    ap.add_argument('--no-font', action='store_true')
    a = ap.parse_args()

    jp = Path(a.json).resolve()
    base = jp.parent
    deck = json.loads(jp.read_text(encoding='utf-8'))
    out = Path(a.out).resolve() if a.out else jp.with_suffix('.html')

    assets, missing, copied = {}, [], []
    for s in set(walk_strings(deck)):
        if s.startswith(('data:', 'http://', 'https://')):
            continue
        ext = os.path.splitext(s)[1].lower()
        if ext not in MEDIA_EXT:
            continue
        p = Path(os.path.expanduser(s))
        p = p if p.is_absolute() else (base / p)
        if not p.exists():
            missing.append(s)
            continue
        if ext in VIDEO_EXT and p.stat().st_size > BIG_VIDEO:
            side = out.parent / (out.stem + '_素材')
            side.mkdir(exist_ok=True)
            dst = side / p.name
            if not dst.exists() or dst.stat().st_size != p.stat().st_size:
                shutil.copy2(p, dst)
            assets[s] = f'{side.name}/{p.name}'
            copied.append(p.name)
        else:
            assets[s] = data_url(p)

    svg = {}
    logo_js = ''
    brand = deck.get('brand', 'worldline')
    if brand == 'worldline' or brand is None or brand is True:
        # 手册里的官方版本，按显示尺寸选：combo ≥220px 宽、combo-s 130–220、cn-s 80–130；mark ≥40px 高、mark-m 20–39、mark-s 12–19
        for k in ('combo', 'combo-s', 'cn', 'cn-s', 'en', 'vertical', 'mark', 'mark-m', 'mark-s'):
            svg[k] = svg_inline(SKILL / 'assets' / f'worldline-{k}.svg')
        anim = (SKILL / 'assets' / 'worldline-anim.json').read_text(encoding='utf-8')
        logo_js = f'window.DECK_LOGO_A={anim};\n' + (ENGINE / 'logo-anim.js').read_text(encoding='utf-8')
        # Blender 渲染的银色金属标志
        l3d = {k: SKILL / 'assets' / f for k, f in (('intro', 'worldline-3d-intro.webm'), ('loop', 'worldline-3d-loop.webm'), ('still', 'worldline-3d.png'))}
        if deck.get('logo3d', True) and all(p.exists() for p in l3d.values()):
            logo_js = 'window.DECK_L3D=' + js_json({k: data_url(p).replace('video/webm', 'video/webm') for k, p in l3d.items()}) + ';\n' + logo_js
    elif isinstance(brand, dict):
        for k in ('logo', 'mark'):
            v = brand.get(k)
            if not v:
                continue
            p = Path(os.path.expanduser(v))
            p = p if p.is_absolute() else base / p
            if not p.exists():
                missing.append(v)
                continue
            key = 'combo' if k == 'logo' else 'mark'
            svg[key] = svg_inline(p) if p.suffix.lower() == '.svg' else f'<img src="{data_url(p)}" alt="" style="height:100%;width:auto;display:block">'
        deck['brand'] = True
    if deck.get('footer') is False:
        deck.pop('footer')

    fonts = ''
    if not a.no_font:
        chars = ''.join(walk_strings(deck)) + UI_TEXT + ''.join(chr(c) for c in range(32, 127))
        fonts = build_fonts(chars)
        if deck.get('style') == 'editorial' or deck.get('layoutStyle') != 'classic':
            fonts += '\n' + build_latin(chars)
        if deck.get('style', 'magazine') == 'magazine':
            fonts += '\n' + build_serif(chars)

    tpl = (ENGINE / 'template.html').read_text(encoding='utf-8')
    rep = {
        '{{TITLE}}': deck.get('title', '路演'),
        '{{FONTS}}': fonts,
        '{{CSS}}': (ENGINE / 'deck.css').read_text(encoding='utf-8'),
        '{{DATA}}': js_json(deck),
        '{{ASSETS}}': js_json(assets),
        '{{SVG}}': js_json(svg),
        '{{ICONS}}': (ENGINE / 'icons.js').read_text(encoding='utf-8'),
        '{{SCENES}}': (ENGINE / 'scenes.js').read_text(encoding='utf-8'),
        '{{LOGO}}': logo_js,
        '{{JS}}': (ENGINE / 'deck.js').read_text(encoding='utf-8'),
    }
    for k, v in rep.items():
        tpl = tpl.replace(k, v)
    out.write_text(tpl, encoding='utf-8')

    mb = out.stat().st_size / 1024 / 1024
    print(f'✓ 已生成 {out}（{len(deck.get("slides", []))} 页，{mb:.1f} MB）')
    if copied:
        print(f'· 大视频没塞进文件，放在 {out.stem}_素材/ 里，发给别人要连这个文件夹一起：' + '、'.join(copied))
    if missing:
        print('✗ 这些图片/视频没找到：\n  ' + '\n  '.join(missing))
        sys.exit(2)


if __name__ == '__main__':
    main()
