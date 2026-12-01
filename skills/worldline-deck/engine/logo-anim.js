/* 世界线官方动态标志：照《世界线标志手册》第 6 章「动态」移植。
   intro 片头 4.4 秒（0.6s 线从画面外走来、黑的世界长出 → 1.0s 白的世界打开、线跨过边界颜色翻转 →
   1.9s 线停在黄金点、图形左移 → 2.5s 中文从线上升起、英文从线下落下 → 3.0s 延长线收走 → 3.6s 起静止）；
   loop 加载每圈 2.4 秒。数据 window.DECK_LOGO_A 由 build.py 从 assets/worldline-anim.json 注入。 */
window.DECK_LOGO = (() => {
  const A = window.DECK_LOGO_A;
  if (!A) return null;
  const PI = Math.PI * 2;
  const cl = t => Math.max(0, Math.min(1, t)), io = t => { t = cl(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const out = (t, p) => 1 - Math.pow(1 - cl(t), p || 5), sg = (t, a, b) => (t - a) / (b - a);
  let cn = null, en = null;
  const paths = () => { if (!cn) { cn = new Path2D(A.cn); en = new Path2D(A.en); } };
  const DUR = {intro: 4.4, loop: 2.4};
  function draw(cv, kind, t, color, S) {
    paths();
    const x = cv.getContext('2d'), W = cv.width, H = cv.height;
    const disc = (a, b, r) => { if (r <= 0) return; x.beginPath(); x.arc(a, b, r, 0, PI); x.fill(); };
    const bar = (x0, x1, y, h, both) => { if (x1 + h / 2 <= x0) return; x.beginPath(); x.moveTo(x0, y - h / 2); x.lineTo(x1, y - h / 2); x.arc(x1, y, h / 2, -PI / 4, PI / 4); x.lineTo(x0, y + h / 2); if (both) x.arc(x0, y, h / 2, PI / 4, PI * .75); x.closePath(); x.fill(); };
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H);
    x.fillStyle = color;
    if (kind === 'intro') {
      const s = io(sg(t, 1.95, 2.75)), tot = A.WX + A.W + 50, cx = W / 2 - (tot / 2 - 50) * S * s, cy = H / 2;
      x.setTransform(S, 0, 0, S, cx, cy);
      const d = out(sg(t, .62, 1.4)), n = out(sg(t, 1, 1.85)), hd = -330 + (330 + A.LY) * io(sg(t, 0, 1.65)), tl = t >= 1.85 ? -60 : -420 + 371 * io(sg(t, .85, 1.85));
      const far = W / S / 2 + 40;
      disc(0, 0, 50 * d); x.globalCompositeOperation = 'xor';
      if (n > 0) { x.save(); x.beginPath(); x.arc(0, 0, 50 * d, 0, PI); x.clip(); disc(A.D, -A.D, A.r * n); x.restore(); }
      x.save(); if (t >= 1.85) { x.beginPath(); x.arc(0, 0, 50, 0, PI); x.clip(); }
      bar(Math.max(tl, -far - cx / S), hd, A.LY, A.T); x.restore(); x.globalCompositeOperation = 'source-over';
      const h1 = io(sg(t, 2.05, 2.75)), h0 = io(sg(t, 2.95, 3.55)), E = A.WX + A.W;
      if (h1 > 0 && h0 < 1) bar(58 + (E - 58) * h0, 58 + (E - 58) * h1, A.LY, 1.6);
      const c = out(sg(t, 2.45, 3.2), 4), e = out(sg(t, 2.55, 3.3), 4);
      if (c > 0) { x.save(); x.beginPath(); x.rect(A.WX - 5, -200, A.W + 10, 200 + A.LY); x.clip(); x.translate(A.WX, A.WY + (1 - c) * (A.CH + A.GP / 2)); x.fill(cn); x.restore(); }
      if (e > 0) { x.save(); x.beginPath(); x.rect(A.WX - 5, A.LY, A.W + 10, 200); x.clip(); x.translate(A.WX, A.WY + A.CH + A.GP - (1 - e) * (A.EH + A.GP / 2)); x.fill(en); x.restore(); }
    } else {
      const u = t / DUR.loop % 1, th = (-45 + 360 * u) * Math.PI / 180, e = A.D * Math.SQRT2;
      x.setTransform(S, 0, 0, S, W / 2, H / 2);
      disc(0, 0, 50); x.globalCompositeOperation = 'xor'; disc(e * Math.cos(th), e * Math.sin(th), A.r);
      x.save(); x.beginPath(); x.arc(0, 0, 50, 0, PI); x.clip(); const k = -120 + 240 * u; bar(k - 31, k + 31, A.LY, A.T, true); x.restore();
    }
    x.globalCompositeOperation = 'source-over';
  }
  return {draw, DUR};
})();
