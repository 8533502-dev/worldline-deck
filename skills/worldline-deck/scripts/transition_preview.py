#!/usr/bin/env python3
"""把转场逐帧渲染成预览视频（检查转场细节用）。

用法：
  python3 transition_preview.py 路演.html tear --from 5 --to 7
  python3 transition_preview.py 路演.html all          # 10 种转场各出一段，再拼成一个总视频
输出在 HTML 同目录的 `<名字>_转场预览/`：每种转场一个 mp4 + 一张 12 帧拼图 png。
"""
import argparse, shutil, subprocess, sys, time
from pathlib import Path
from urllib.parse import quote

C = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
ALL = ['circle', 'morph', 'gallery', 'slats', 'fall', 'bands', 'whip', 'pan', 'dip', 'tear', 'fold', 'portal', 'slam', 'line', 'daybreak', 'push', 'fade']
DUR = {'morph': 1.0, 'gallery': 1.5, 'slats': 1.6, 'fall': 1.4, 'bands': 1.4, 'whip': 1.0, 'pan': 1.0, 'dip': 1.2, 'circle': 1.8, 'line': 1.6, 'portal': 1.5, 'fold': 1.5, 'tear': 2.3, 'slam': 1.1, 'blinds': 1.8, 'push': 1.2, 'daybreak': 1.8, 'fade': 1.4}


def frames(f, tr, a, b, n, d: Path, par=6):
    d.mkdir(parents=True, exist_ok=True)
    jobs = []
    for k in range(n):
        at = k / (n - 1)
        url = 'file://' + quote(str(f)) + f'?shot=1&tr={tr}&from={a}&to={b}&at={at:.4f}&seed=7'
        jobs.append([C, '--headless=new', '--hide-scrollbars', '--window-size=1920,1080', '--virtual-time-budget=3000', f'--screenshot={d / f"{k:03d}.png"}', url])
    procs = []
    while jobs or procs:
        while jobs and len(procs) < par:
            procs.append(subprocess.Popen(jobs.pop(0), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        time.sleep(.2)
        procs = [p for p in procs if p.poll() is None]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('html'); ap.add_argument('tr')
    ap.add_argument('--from', dest='a', type=int, default=5); ap.add_argument('--to', dest='b', type=int, default=7)
    ap.add_argument('--fps', type=int, default=30)
    o = ap.parse_args()
    f = Path(o.html).resolve()
    out = f.parent / (f.stem + '_转场预览'); out.mkdir(exist_ok=True)
    trs = ALL if o.tr == 'all' else o.tr.split(',')
    vids = []
    for tr in trs:
        n = max(12, round(DUR.get(tr, 1.6) * o.fps))
        tmp = out / f'_{tr}'
        frames(f, tr, o.a, o.b, n, tmp)
        mp4 = out / f'{tr}.mp4'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(o.fps), '-i', str(tmp / '%03d.png'),
                        '-vf', 'tpad=start_mode=clone:start_duration=0.4:stop_mode=clone:stop_duration=0.6,scale=1280:-2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '20', str(mp4)])
        picks = [round(i * (n - 1) / 11) for i in range(12)]
        imgs = ''.join(f'<img src="_{tr}/{i:03d}.png">' for i in picks)
        sheet = out / f'_{tr}.html'
        sheet.write_text(f'<style>body{{margin:0;background:#000;display:grid;grid-template-columns:repeat(4,1fr);gap:3px;width:1920px}}img{{width:100%;display:block}}</style>{imgs}')
        subprocess.run([C, '--headless=new', '--hide-scrollbars', '--window-size=1920,830', f'--screenshot={out / (tr + "_拼图.png")}', 'file://' + quote(str(sheet))], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        sheet.unlink(); shutil.rmtree(tmp)
        vids.append(mp4)
        print(f'✓ {tr}：{mp4}')
    if len(vids) > 1:
        lst = out / '_list.txt'
        lst.write_text(''.join(f"file '{v.name}'\n" for v in vids))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', str(out / '全部转场.mp4')], cwd=out)
        lst.unlink()
        print(f'✓ 合集：{out / "全部转场.mp4"}')


if __name__ == '__main__':
    main()
