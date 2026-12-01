#!/usr/bin/env python3
"""检查打包好的 PPT：逐页截图、查字有没有出画 / 放不下 / 太小 / 图片丢失，出一张总览页；可选导出 PDF。

用法：
  python3 check.py 路演.html               # 自检 + 每页截图 + 总览.html
  python3 check.py 路演.html --pages 3,5   # 只截这几页
  python3 check.py 路演.html --pdf         # 另外导出 PDF（每页一张图，发给不方便放 HTML 的人）
  python3 check.py 路演.html --audit-only  # 只查排版，不截图
"""
import argparse, html, json, os, re, subprocess, sys, time
from pathlib import Path
from urllib.parse import quote

CHROMES = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
           '/Applications/Chromium.app/Contents/MacOS/Chromium',
           '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']


def chrome():
    for c in CHROMES:
        if os.path.exists(c):
            return c
    sys.exit('✗ 没找到 Chrome')


def url(p: Path, q=''):
    return 'file://' + quote(str(p)) + q


def run(args, timeout=90):
    p = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    try:
        out, _ = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        p.kill()
        out, _ = p.communicate()
    return out.decode('utf-8', 'ignore')


def audit(c, f: Path):
    dom = run([c, '--headless=new', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--window-size=1920,1080',
               '--virtual-time-budget=20000', '--dump-dom', url(f, '?audit')], timeout=120)
    m = re.search(r'<pre id="audit">(.*?)</pre>', dom, re.S)
    if not m:
        sys.exit('✗ 自检没跑完（页面可能有脚本错误，用浏览器打开按 F12 看看）')
    return json.loads(html.unescape(m.group(1)))


def shots(c, f: Path, pages, outdir: Path, par=4):
    outdir.mkdir(exist_ok=True)
    procs = []
    todo = list(pages)
    while todo or procs:
        while todo and len(procs) < par:
            i = todo.pop(0)
            png = outdir / f'{i:02d}.png'
            if png.exists():
                png.unlink()
            args = [c, '--headless=new', '--hide-scrollbars', '--window-size=1920,1080', '--force-device-scale-factor=1',
                    '--enable-unsafe-swiftshader', '--virtual-time-budget=6000', f'--screenshot={png}', url(f, f'?shot={i}')]
            procs.append((subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL), time.time(), i))
        time.sleep(.3)
        for t in procs[:]:
            p, t0, i = t
            if p.poll() is not None:
                procs.remove(t)
            elif time.time() - t0 > 90:
                p.kill()
                procs.remove(t)
                print(f'· 第 {i} 页截图超时')


def sheet(rep, outdir: Path, title):
    rows = []
    for r in rep:
        iss = ''.join(f'<li class="{"e" if lv == "错" else "w"}">{html.escape(lv)}：{html.escape(msg)}</li>' for lv, msg in r['issues'])
        rows.append(f'<figure><img src="{r["page"]:02d}.png" loading="lazy"><figcaption><b>{r["page"]:02d}</b> {html.escape(r["layout"])} · {html.escape(r["scene"])} · {html.escape(r["title"])}<ul>{iss or "<li class=ok>没问题</li>"}</ul></figcaption></figure>')
    doc = f'''<!doctype html><meta charset="utf-8"><title>{html.escape(title)} · 检查</title>
<style>body{{margin:0;background:#111214;color:#e8e9ea;font:15px/1.6 -apple-system,"PingFang SC",sans-serif;padding:32px}}h1{{font-weight:400;font-size:22px;margin:0 0 24px}}
main{{display:grid;grid-template-columns:repeat(auto-fill,minmax(440px,1fr));gap:28px}}img{{width:100%;display:block;aspect-ratio:16/9;background:#222}}figure{{margin:0}}figcaption{{margin-top:8px;color:#a4abb8}}figcaption b{{color:#fff}}
ul{{margin:6px 0 0;padding-left:18px}}.e{{color:#ff8a7a}}.w{{color:#FFEC8A}}.ok{{color:#7fd19b;list-style:none;margin-left:-18px}}</style>
<h1>{html.escape(title)} · 共 {len(rep)} 页</h1><main>{"".join(rows)}</main>'''
    (outdir / '总览.html').write_text(doc, encoding='utf-8')


def pdf(c, outdir: Path, pages, out: Path):
    imgs = ''.join(f'<img src="{i:02d}.png">' for i in pages)
    doc = f'<!doctype html><meta charset="utf-8"><style>@page{{size:1920px 1080px;margin:0}}body{{margin:0}}img{{display:block;width:1920px;height:1080px;page-break-after:always}}</style>{imgs}'
    tmp = outdir / '_pdf.html'
    tmp.write_text(doc, encoding='utf-8')
    run([c, '--headless=new', '--disable-gpu', '--no-pdf-header-footer', f'--print-to-pdf={out}', url(tmp)], timeout=180)
    tmp.unlink()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('html')
    ap.add_argument('--pages')
    ap.add_argument('--pdf', action='store_true')
    ap.add_argument('--audit-only', action='store_true')
    a = ap.parse_args()
    f = Path(a.html).resolve()
    c = chrome()

    rep = audit(c, f)
    errs = sum(1 for r in rep for lv, _ in r['issues'] if lv == '错')
    warns = sum(1 for r in rep for lv, _ in r['issues'] if lv != '错')
    for r in rep:
        for lv, msg in r['issues']:
            print(f'{"✗" if lv == "错" else "·"} 第 {r["page"]} 页（{r["layout"]}）{msg}')
    print(f'排版自检：{len(rep)} 页，{errs} 个错，{warns} 个提醒')
    if a.audit_only:
        sys.exit(1 if errs else 0)

    pages = [int(x) for x in a.pages.split(',')] if a.pages else [r['page'] for r in rep]
    outdir = f.parent / (f.stem + '_检查')
    shots(c, f, pages, outdir)
    sheet(rep, outdir, f.stem)
    print(f'✓ 截图和总览：{outdir / "总览.html"}')
    if a.pdf:
        out = f.with_suffix('.pdf')
        pdf(c, outdir, [r['page'] for r in rep], out)
        print(f'✓ PDF：{out}')
    sys.exit(1 if errs else 0)


if __name__ == '__main__':
    main()
