/* 路演 PPT 引擎：读 DECK_DATA（内容.json），按版式排好每一页，背景用场景库实时渲染，翻页走转场库。
   模式：普通放映 / #presenter 演讲者视图 / ?shot=N 出单页截图 / ?audit 自检排版。 */
(() => {
'use strict';
const D = window.DECK_DATA || {slides:[]};
const ASSETS = window.DECK_ASSETS || {};
const SVG = window.DECK_SVG || {};
const ICONS = window.DECK_ICONS || {};
/* 风格：默认「电影」（3D 世界、镜头移动）；"style":"editorial" 是「刊物」：纸面 + 细线网格 + 点阵，大字细、小字实，英文数字用 Jost，翻页像翻刊物 */
/* 风格：默认「杂志」（衬线大标题、暖纸面、安静）；"editorial" 刊物（瑞士网格、点阵、金页）；"cinematic" 电影（3D 世界，旧风格，只在点名时用） */
const STYLE = D.style || 'magazine';
const ED = STYLE === 'editorial', MG = STYLE === 'magazine', PAPER = ED || MG;
/* 排版：两种风格都用刊物式排版（页眉、墨线分栏、Jost 数字、大字 Medium）；电影风格只是背景、转场换成 3D 世界。"layoutStyle":"classic" 退回旧排版（玻璃卡片、粗标题） */
const EDL = PAPER || D.layoutStyle !== 'classic';
const hex = h => { h = (h || '').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const lin = h => hex(h).map(v => Math.pow(v, 2.2));
/* 配色主题（世界线自己调的，正文对比度都 ≥ 12，强调页上的字 ≥ 4.8）：杂志、刊物两种风格都能用。
   "theme":"yaqing" 选一套；也可以自己给 {"paper":"#…","ink":"#…","marker":"#…","accent":"#…","accentPage":"#…","onAccent":"#…"}。
   paper 纸 / ink 墨 / mk 荧光笔 / acc 强调线 / accp 强调整版页 / accon 强调页上的字 */
const THEMES = {
  mi:       {name: '米白', paper: '#F2EFE8', ink: '#1A1A18', mk: '#FFEC8A', acc: '#1A1A18', accp: '#FFEC8A', accon: '#1A1A18'},
  yaqing:   {name: '鸦青', paper: '#ECEFF1', ink: '#14212F', mk: '#C3D8EA', acc: '#2C4C6E', accp: '#2C4C6E', accon: '#F1F4F6'},
  songyan:  {name: '松烟', paper: '#EDEDE5', ink: '#1C2620', mk: '#D3E2B4', acc: '#3E5E47', accp: '#3E5E47', accon: '#F0F0E8'},
  zhusha:   {name: '朱砂', paper: '#F4EFE6', ink: '#1C1917', mk: '#F5CBBE', acc: '#A63A2C', accp: '#A63A2C', accon: '#FBF5EE'},
  xiangse:  {name: '缃色', paper: '#EBE2CF', ink: '#2A2118', mk: '#F0D27E', acc: '#7E5427', accp: '#2A2118', accon: '#EBE2CF'},
  yemo:     {name: '夜墨', paper: '#17181B', ink: '#ECE8DF', mk: '#FFEC8A', acc: '#FFEC8A', accp: '#FFEC8A', accon: '#17181B', dark: true},
  jin:      {name: '纸金', paper: '#FAFAF9', ink: '#18191B', mk: '#FFEC8A', acc: '#18191B', accp: '#FFEC8A', accon: '#18191B'},
  gulan:    {name: '钴蓝', paper: '#F6F7F9', ink: '#10141A', mk: '#CCD8FF', acc: '#2349D4', accp: '#2349D4', accon: '#FFFFFF'},
  shicheng: {name: '柿橙', paper: '#FAF8F5', ink: '#1A1614', mk: '#FFD4BC', acc: '#E2602A', accp: '#E2602A', accon: '#1A1614'},
  qingbi:   {name: '青碧', paper: '#F6F9F7', ink: '#111815', mk: '#C8EAD9', acc: '#17806A', accp: '#17806A', accon: '#FFFFFF'},
};
const TH = PAPER ? (() => {
  const t = D.theme;
  if (t && typeof t === 'object') { const b = THEMES[MG ? 'mi' : 'jin']; return {paper: t.paper || b.paper, ink: t.ink || b.ink, mk: t.marker || t.mk || b.mk, acc: t.accent || t.acc || t.ink || b.acc, accp: t.accentPage || t.accp || t.accent || b.accp, accon: t.onAccent || t.accon || t.ink || b.accon}; }
  return THEMES[t] || THEMES[MG ? 'mi' : 'jin'];
})() : null;
if (TH) {
  const r = document.documentElement.style, rgb = h => hex(h).map(v => Math.round(v * 255)).join(',');
  r.setProperty('--pp', TH.paper); r.setProperty('--pi', TH.ink); r.setProperty('--mk', TH.mk); r.setProperty('--acc', TH.acc); r.setProperty('--accp', TH.accp); r.setProperty('--accon', TH.accon);
  r.setProperty('--pp-rgb', rgb(TH.paper)); r.setProperty('--pi-rgb', rgb(TH.ink)); r.setProperty('--hl', TH.mk); r.setProperty('--mkon', TH.dark ? TH.paper : TH.ink);
}
const {HEAD, TAIL, S: SC} = window.DECK_SCENES;
const Q = new URLSearchParams(location.search);
const MODE = Q.has('audit') ? 'audit' : Q.has('shot') ? 'shot' : location.hash === '#presenter' ? 'presenter' : 'show';
let W = 1920; const H = 1080;   /* 高度固定 1080，宽度跟着窗口比例走（1440–2560），铺满整个窗口不留黑边 */
if (Q.has('seed')) { let s = +Q.get('seed') || 1; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- 文字工具 ---------- */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
const src = p => ASSETS[p] || p;
const icon = n => ICONS[n] ? `<svg class="ic" viewBox="0 0 24 24">${ICONS[n]}</svg>` : '';
const logo = k => (D.brand === false) ? '' : (SVG[k] || '');
const norm = x => typeof x === 'string' ? {title: x} : (x || {});
const pad2 = n => String(n).padStart(2, '0');
const isVid = p => /\.(mp4|webm|mov|m4v)$/i.test(p || '') || /^data:video\//.test(src(p) || '');
const media = (p, cls = '') => p ? (isVid(p) ? `<video class="${cls}" src="${src(p)}" muted loop playsinline preload="auto"></video>` : `<img class="${cls}" src="${src(p)}" alt="">`) : '';
const CJK = /[⺀-鿿豈-﫿　-〿＀-￯]/;
const PUNCT = /^[，。、！？；：”’）》」』〉…—·,.!?;:)\]%]+/;

function splitChars(root, base = 0) {
  let i = base, last = null;
  const walk = node => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) {
        const t = n.textContent; if (!t.trim()) continue;
        const frag = document.createDocumentFragment();
        const toks = t.match(/[⺀-鿿豈-﫿][，。、！？；：”’）》」』…—·,.!?;:%]*|[“‘（《「『][⺀-鿿豈-﫿]|[^\s⺀-鿿豈-﫿]+|\s+/g) || [];
        for (const tk of toks) {
          if (/^\s+$/.test(tk)) { frag.append(document.createTextNode(tk)); last = null; continue; }
          /* 句末标点跟前一个字粘在一起（哪怕前一个字在强调里），不让「。」单独掉到下一行 */
          if (last && /^[，。、！？；：”’）》」』…—·,.!?;:%]+$/.test(tk)) { const g = document.createElement('span'); g.style.cssText = 'color:var(--fg)'; g.textContent = tk; last.append(g); continue; }
          const s = document.createElement('span'); s.className = 'c'; s.style.setProperty('--i', i++); s.textContent = tk; frag.append(s); last = s;
        }
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName === 'BR') last = null;
      else if (n.nodeType === 1 && n.tagName !== 'svg') walk(n);
    }
  };
  walk(root);
  return i;
}

/* ---------- 数字 ---------- */
function numHTML(v) {
  const s = String(v ?? '');
  const m = s.match(/^([^\d\-]*?)(-?[\d,]*\.?\d+)(.*)$/);
  if (!m) return md(s);
  const raw = m[2], dec = (raw.split('.')[1] || '').length, sep = raw.includes(',');
  const to = parseFloat(raw.replace(/,/g, ''));
  return `${m[1] ? `<span class="pre">${esc(m[1])}</span>` : ''}<b class="cnt" data-to="${to}" data-dec="${dec}" data-sep="${sep ? 1 : 0}" style="font-weight:inherit">${esc(raw)}</b>${m[3] ? `<small>${esc(m[3])}</small>` : ''}`;
}
const fmt = (v, dec, sep) => { let s = v.toFixed(dec); if (sep) { const [a, b] = s.split('.'); s = a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? '.' + b : ''); } return s; };
function countUp(el) {
  if (el._counting) return; el._counting = 1;
  const to = +el.dataset.to, dec = +el.dataset.dec, sep = el.dataset.sep === '1', t0 = performance.now(), dur = 1700;
  const step = now => { const p = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(2, -10 * p); el.textContent = fmt(to * (p >= 1 ? 1 : e), dec, sep); if (p < 1) requestAnimationFrame(step); else el._counting = 0; };
  requestAnimationFrame(step);
}

/* ---------- 版式 ---------- */
let secNo = 0, lastSection = '';
const head = (s, cls = '') => {
  const k = s.kicker === false ? '' : (s.kicker || (D.autoKicker !== false && !EDL ? lastSection : ''));
  if (!k && !s.title && !s.lead) return '';
  return `<header class="hd ${cls}">${k ? `<div class="kicker rv" style="--d:.1s"><i class="ln" style="--d:.1s"></i><span>${md(k)}</span></div>` : ''}${s.title ? `<h2 class="hd-title chars fit" data-lines="${s.titleLines || 2}">${md(s.title)}</h2>` : ''}${s.lead ? `<p class="hd-lead rv" style="--d:.45s">${md(s.lead)}</p>` : ''}</header>`;
};
const cls = (s, base) => s.step ? `${base} bt d3` : `${base} rv d3`;
const it = s => (s.items || []).map(norm);

const L = {};
L.cover = s => `
  ${logo('combo') && !useL3D(s) ? `<div class="cv-logo rv" style="--d:.1s">${logo('combo')}</div>` : ''}
  ${s.kicker ? `<div class="kicker rv" style="--d:.35s"><i class="ln" style="--d:.35s"></i><span>${md(s.kicker)}</span></div>` : ''}
  <h1 class="cv-title chars fit" data-lines="${s.titleLines || 2}" style="--d0:.45s;--cs:.05s">${md(s.title)}</h1>
  ${s.subtitle ? `<p class="cv-sub rv" style="--d:1.2s">${md(s.subtitle)}</p>` : ''}
  ${s.meta ? `<div class="cv-meta rv" style="--d:1.5s">${md(s.meta)}</div>` : ''}`;

L.section = s => `
  <div class="sc-no rv" style="--d:.05s">${esc(s.no || pad2(secNo))}</div>
  <h1 class="sc-title chars fit" data-lines="2" style="--d0:.3s;--cs:.06s">${md(s.title)}</h1>
  <i class="sc-line ln" style="--d:.7s"></i>
  ${s.subtitle ? `<p class="sc-sub rv" style="--d:1.1s">${md(s.subtitle)}</p>` : ''}`;

L.agenda = s => { const a = it(s); return head({...s, title: s.title || '目录'}) + `<div class="main"><div class="ag ${a.length > 5 ? 'two' : ''}">${a.map((x, i) => `<div class="ag-i ${cls(s, '')}" ${s.step ? `data-beat="${i + 1}"` : `style="--d:${.45 + i * .1}s"`}><b>${pad2(i + 1)}</b><span>${md(x.title)}</span>${x.desc ? `<small>${md(x.desc)}</small>` : ''}</div>`).join('')}</div></div>`; };

/* 大字观点按字数分档（学苹果发布会：一句话 ≤ 15 字时字号 120–200px） */
const stSize = t => { const n = String(t).replace(/\*\*|\n/g, '').length; return n <= 10 ? 'sz-xl' : n <= 16 ? 'sz-lg' : n > 26 ? 'small' : ''; };
L.statement = s => {
  const arr = Array.isArray(s.text) ? s.text : [s.text];
  const center = s.align !== 'left';
  return `<div class="st ${center ? 'st-c' : ''}">${arr.map((t, i) => `<p class="st-text chars fit ${stSize(t)} ${arr.length > 1 ? 'swap' : ''}" data-lines="${s.lines || 3}" ${arr.length > 1 ? `data-swap="${i}"` : ''} style="--d0:.2s;--cs:.04s">${md(t)}</p>`).join('')}${s.sub ? `<p class="st-sub rv" style="--d:1.2s">${md(s.sub)}</p>` : ''}</div>`;
};

L.points = s => {
  const a = it(s), list = s.style === 'list' || a.length > 4;
  return head(s) + `<div class="main"><div class="pt ${list ? 'pt-list' : 'pt-cols'}" style="--n:${a.length}">${a.map((x, i) => `<div class="pt-i ${cls(s, '')}" ${s.step ? `data-beat="${i + 1}"` : `style="--d:${.5 + i * .13}s"`}><div class="pt-no">${x.icon && !list ? icon(x.icon) : pad2(i + 1)}</div><h3>${md(x.title)}</h3>${x.desc ? `<p>${md(x.desc)}</p>` : ''}</div>`).join('')}</div></div>`;
};

L.numbers = s => {
  const a = (s.items || []).map(norm);
  return head(s) + `<div class="main"><div class="nm n${a.length}" style="--n:${a.length}">${a.map((x, i) => `<div class="nm-i ${x.hl ? 'hl' : ''} ${cls(s, '')}" ${s.step ? `data-beat="${i + 1}"` : `style="--d:${.4 + i * .15}s"`}><div class="nm-v fit" data-lines="1">${numHTML(x.value)}</div><div class="nm-l">${md(x.label)}</div>${x.note ? `<div class="nm-n">${md(x.note)}</div>` : ''}</div>`).join('')}</div>${s.source ? `<div class="src rv" style="--d:1s">${md(s.source)}</div>` : ''}</div>`;
};

L.compare = s => {
  const side = (x = {}, c, ic, beat) => `<div class="cp-s ${c} ${beat ? 'bt' : 'rv'} d3" ${beat ? 'data-beat="1"' : `style="--d:${c === 'cp-l' ? .4 : .7}s"`}>${x.label ? `<div class="cp-lab">${md(x.label)}</div>` : ''}<div class="cp-body">${x.title ? `<h3>${md(x.title)}</h3>` : ''}<ul>${(x.items || []).map(t => `<li>${icon(ic)}<span>${md(t)}</span></li>`).join('')}</ul></div></div>`;
  return head(s) + `<div class="main"><div class="cp">${side(s.left, 'cp-l', s.leftIcon || 'x')}<div class="cp-vs rv" style="--d:.6s">${icon('arrow')}</div>${side(s.right, 'cp-r', s.rightIcon || 'check', s.step)}</div></div>`;
};

L.media = s => {
  const fr = s.frame || 'browser';
  const imgs = Array.isArray(s.image) ? s.image : [s.image];
  if (fr === 'full') return `<div class="full-t">${head(s)}${s.text ? `<p class="md-p rv" style="--d:.6s">${md(s.text)}</p>` : ''}</div>`;
  /* 设备框：从景深里转进来（fr3），停稳后轻轻漂浮（fl），一道高光扫过屏幕；tilt:true 停在斜角 */
  const one = (p, i) => { const d = `style="--d:${.3 + i * .16}s"`; return fr === 'phone' ? `<div class="fr fr3 fr-phone" ${d}><div class="view">${media(p)}</div></div>`
    : fr === 'none' ? `<div class="fr fr3 fr-none" ${d}>${media(p)}</div>`
    : `<div class="fr fr3 fr-browser" ${d}><div class="bar"><i></i><i></i><i></i><span>${esc(s.url || '')}</span></div><div class="view">${media(p)}</div></div>`; };
  const items = it({items: s.items});
  const txt = `<div class="md-t">${head(s)}${s.text ? `<p class="md-p rv" style="--d:.55s">${md(s.text)}</p>` : ''}${items.length ? `<ul class="md-ul">${items.map((x, i) => `<li class="${cls(s, '')}" ${s.step ? `data-beat="${i + 1}"` : `style="--d:${.6 + i * .12}s"`}>${icon('check')}<span>${md(x.title)}</span></li>`).join('')}</ul>` : ''}</div>`;
  const pic = `<div class="md-m ${imgs.length > 1 ? 'row' : ''}">${imgs.map((p, i) => `<div class="fl" style="--fd:${i * .9}s;${fr === 'phone' ? 'height:100%;display:flex;align-items:center' : 'width:100%'}">${one(p, i)}</div>`).join('')}${s.caption ? `<div class="cap rv" style="--d:.9s">${md(s.caption)}</div>` : ''}</div>`;
  return `<div class="md ${s.side === 'left' ? 'left' : ''} mf-${fr} ${imgs.length > 1 ? 'multi' : ''} ${s.tilt ? 'tilt' : ''}">${txt}${pic}</div>`;
};

L.steps = s => {
  const a = it(s);
  return head(s) + `<div class="main"><div class="sp" style="--n:${a.length}"><i class="sp-line ln" style="--d:.4s"></i>${a.map((x, i) => `<div class="sp-i ${x.hl ? 'hl' : ''} ${cls(s, '')}" ${s.step ? `data-beat="${i + 1}"` : `style="--d:${.55 + i * .2}s"`}><b class="sp-dot"></b><div class="sp-no">${esc(x.no || ('STEP ' + pad2(i + 1)))}</div><h3>${md(x.title)}</h3>${x.desc ? `<p>${md(x.desc)}</p>` : ''}</div>`).join('')}</div></div>`;
};

L.cards = s => {
  const a = it(s), n = a.length, c = s.cols || (n <= 3 ? n : n === 4 ? (a.some(x => (x.desc || '').length > 30) ? 2 : 4) : 3);
  /* style:"stage"：卡片像立在展厅地板上，排成一道朝向观众的弧，配 sky 场景最好看 */
  const stage = s.style === 'stage';
  const rest = i => { if (!stage) return ''; const t = n > 1 ? (i - (n - 1) / 2) / ((n - 1) / 2) : 0; return `--rest:translateZ(${(-Math.abs(t) * t * 0 - t * t * 140).toFixed(0)}px) rotateY(${(-t * 16).toFixed(1)}deg);`; };
  return head(s) + `<div class="main"><div class="cd ${stage ? 'stage' : ''}" style="--c:${stage ? n : c}">${a.map((x, i) => `<div class="cd-i panel ${x.hl ? 'hl' : ''} ${cls(s, '')}" ${s.step ? `data-beat="${i + 1}" style="${rest(i)}"` : `style="--d:${.45 + i * .1}s;${rest(i)}"`}>${x.icon ? `<div class="cd-ic">${icon(x.icon)}</div>` : ''}${x.tag ? `<span class="tag">${md(x.tag)}</span>` : ''}<h3>${md(x.title)}</h3>${x.desc ? `<p>${md(x.desc)}</p>` : ''}</div>`).join('')}</div></div>`;
};

L.chart = s => {
  const side = !!s.takeaway;
  const vw = side ? 1120 : 1640, vh = s.height || 560;
  const data = (s.data || []).map(d => Array.isArray(d) ? {label: d[0], value: d[1]} : d);
  const max = Math.max(...data.map(d => +d.value), 0) * 1.15 || 1;
  const unit = s.unit || '';
  const fv = v => (s.prefix || '') + (+v).toLocaleString('en-US', {maximumFractionDigits: 2}) + unit;
  let g = '';
  const type = s.type || 'bar';
  if (type === 'bar') {
    const n = data.length, top = 70, bot = 70, ch = vh - top - bot, slot = vw / n, bw = Math.min(slot * .56, 170);
    g += `<line class="axis" x1="0" x2="${vw}" y1="${top + ch}" y2="${top + ch}"/>`;
    data.forEach((d, i) => {
      const h = Math.max(2, d.value / max * ch), x = i * slot + (slot - bw) / 2, y = top + ch - h, hl = d.hl;
      g += `<rect class="bar grow ${hl ? 'hl' : ''}" x="${x}" y="${y}" width="${bw}" height="${h}" style="--d:${.35 + i * .09}s"/>`;
      g += `<text class="val ${hl ? 'hlv' : ''} rv" x="${x + bw / 2}" y="${y - 20}" text-anchor="middle" style="font-size:${hl ? 40 : 34}px;--d:${.9 + i * .09}s">${esc(d.display || fv(d.value))}</text>`;
      g += `<text x="${x + bw / 2}" y="${top + ch + 46}" text-anchor="middle" style="font-size:28px">${esc(d.label)}</text>`;
    });
  } else if (type === 'hbar') {
    const n = data.length, lw = s.labelWidth || 300, rh = (vh - 20) / n, bh = Math.min(rh * .5, 54), cw = vw - lw - 200;
    data.forEach((d, i) => {
      const y = 10 + i * rh + (rh - bh) / 2, w = Math.max(2, d.value / max * cw), hl = d.hl;
      g += `<text x="${lw - 30}" y="${y + bh / 2 + 10}" text-anchor="end" style="font-size:30px" class="${hl ? 'val' : ''}">${esc(d.label)}</text>`;
      g += `<rect class="bar grow h ${hl ? 'hl' : ''}" x="${lw}" y="${y}" width="${w}" height="${bh}" style="--d:${.35 + i * .09}s"/>`;
      g += `<text class="val ${hl ? 'hlv' : ''} rv" x="${lw + w + 24}" y="${y + bh / 2 + 12}" style="font-size:${hl ? 38 : 32}px;--d:${.9 + i * .09}s">${esc(d.display || fv(d.value))}</text>`;
    });
  } else {
    const n = data.length, top = 90, bot = 70, l = 40, r = 120, ch = vh - top - bot, cw = vw - l - r;
    const pts = data.map((d, i) => [l + (n === 1 ? cw / 2 : i / (n - 1) * cw), top + ch - d.value / max * ch]);
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    g += `<defs><linearGradient id="ga${s._i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>`;
    g += `<line class="axis" x1="0" x2="${vw}" y1="${top + ch}" y2="${top + ch}"/>`;
    g += `<path class="rv" d="${path} L${pts[n - 1][0]} ${top + ch} L${pts[0][0]} ${top + ch} Z" fill="url(#ga${s._i})" style="color:var(--fg);--d:1.4s"/>`;
    g += `<path class="draw" d="${path}" fill="none" stroke="var(--fg)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" style="--len:${Math.ceil(len) + 2};--d:.4s"/>`;
    data.forEach((d, i) => {
      const [x, y] = pts[i], last = i === n - 1 || d.hl;
      g += `<circle class="rv" cx="${x}" cy="${y}" r="${last ? 11 : 7}" fill="${last ? 'var(--hlc)' : 'var(--fg)'}" style="--d:${.4 + 2 * i / Math.max(1, n - 1)}s"/>`;
      if (s.showValues !== false || last) g += `<text class="val ${last ? 'hlv' : ''} rv" x="${x}" y="${y - 26}" text-anchor="middle" style="font-size:${last ? 40 : 28}px;--d:${.5 + 2 * i / Math.max(1, n - 1)}s">${esc(d.display || fv(d.value))}</text>`;
      g += `<text x="${x}" y="${top + ch + 46}" text-anchor="middle" style="font-size:28px">${esc(d.label)}</text>`;
    });
  }
  const svg = `<svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="xMidYMid meet">${g}</svg>`;
  const tk = side ? `<div class="ch-take rv" style="--d:1.6s">${s.takeaway.value ? `<b>${esc(s.takeaway.value)}</b>` : ''}<p>${md(s.takeaway.text || s.takeaway)}</p></div>` : '';
  return head(s) + `<div class="ch ${side ? 'side' : ''}"><div>${svg}${s.source ? `<div class="src rv" style="--d:1.4s">${md(s.source)}</div>` : ''}</div>${tk}</div>`;
};

L.table = s => {
  const cols = s.columns || [], hl = s.hl, rows = s.rows || [];
  const cell = (v, j) => { const t = String(v ?? ''); const yes = /^(✓|✔|yes|有|是)$/i.test(t), no = /^(✗|✕|×|no|无|否|-)$/i.test(t); return yes ? `<span class="yes">${icon('check')}</span>` : no ? `<span class="no">${icon('x')}</span>` : md(t); };
  return head(s) + `<div class="tb-w"><table class="tb"><thead><tr>${cols.map((c, j) => `<th class="${j === hl ? 'hl' : ''}">${md(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => { const rr = Array.isArray(r) ? r : r.cells; const big = !Array.isArray(r) && r.big; return `<tr class="${big ? 'big' : ''} rv" style="--d:${.4 + i * .08}s">${rr.map((v, j) => j === 0 ? `<th class="${j === hl ? 'hl' : ''}">${md(v)}</th>` : `<td class="${j === hl ? 'hl' : ''}">${cell(v, j)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
};

L.team = s => {
  const a = it(s);
  return head(s) + `<div class="main"><div class="tm n${a.length}" style="--n:${Math.min(a.length, 4)}">${a.map((x, i) => `<div class="tm-i ${cls(s, '')}" ${s.step ? `data-beat="${i + 1}"` : `style="--d:${.45 + i * .14}s"`}><div class="tm-ph">${x.photo ? media(x.photo) : esc(x.initial || ((x.name || x.title || '?').match(/[A-Za-z0-9]$/) ? (x.name || x.title).slice(-1) : (x.name || x.title || '?').slice(0, 1)))}</div><h3>${md(x.name || x.title)}</h3>${x.role ? `<div class="tm-r">${md(x.role)}</div>` : ''}${x.desc ? `<p>${md(x.desc)}</p>` : ''}</div>`).join('')}</div></div>`;
};

/* 大图横幅：上方通栏大图（缓慢推近）+ 左上压一块实底标题 + 下方 1–3 个关键数字。适合「产品 / 现场图 + 关键指标」 */
L.banner = s => {
  const a = (s.items || []).map(norm).slice(0, 4);
  /* 标题照常在左上，照片做成圆角大图卡片，数字在下，整页一个版面 */
  return head({...s, lead: s.lead || s.text}) + `<div class="bn-img rv" style="--d:.35s">${media(s.image)}</div>
  <div class="bn-k" style="--n:${Math.max(1, a.length)}">${a.map((x, i) => `<div class="bn-i ${x.hl ? 'hl' : ''} ${cls(s, '')}" ${s.step ? `data-beat="${i + 1}"` : `style="--d:${.9 + i * .15}s"`}><div class="nm-v fit" data-lines="1">${numHTML(x.value)}</div><div class="nm-l">${md(x.label)}</div>${x.note ? `<div class="nm-n">${md(x.note)}</div>` : ''}</div>`).join('')}</div>`;
};

/* 一屏两半：左边一句巨字（观点），右边灰底讲清楚（一段话 + 最多 3 条要点） */
L.split = s => {
  const a = it(s).slice(0, 4), k = s.kicker === false ? '' : (s.kicker || lastSection);
  return `<div class="spl-l">${k ? `<div class="kicker rv"><i class="ln"></i><span>${md(k)}</span></div>` : ''}<h2 class="spl-big chars fit" data-lines="${s.lines || 4}" style="--d0:.2s;--cs:.045s">${md(s.big || s.title || '')}</h2></div>
  <div class="spl-r"><div class="spl-in">${s.title && s.big ? `<h3 class="spl-h rv" style="--d:.6s">${md(s.title)}</h3>` : ''}${s.text ? `<p class="md-p rv" style="--d:.75s">${md(s.text)}</p>` : ''}${a.length ? `<div class="spl-pts">${a.map((x, i) => `<div class="spl-p ${cls(s, '')}" ${s.step ? `data-beat="${i + 1}"` : `style="--d:${.9 + i * .14}s"`}><b>${pad2(i + 1)}</b><div><h4>${md(x.title)}</h4>${x.desc ? `<p>${md(x.desc)}</p>` : ''}</div></div>`).join('')}</div>` : ''}</div></div>`;
};

L.quote = s => `<div class="qt"><div class="qt-m rv">${icon('quote')}</div><p class="qt-t chars fit" data-lines="4" style="--d0:.3s;--cs:.03s">${md(s.text)}</p>${s.author ? `<div class="qt-a rv" style="--d:1.3s">${s.photo ? `<div class="ph">${media(s.photo)}</div>` : ''}<div><b>${md(s.author)}</b>${s.role ? `<span>${md(s.role)}</span>` : ''}</div></div>` : ''}</div>`;

L.logos = s => {
  const a = s.items || [], n = a.length, c = s.cols || (n <= 4 ? n : n <= 8 ? 4 : n <= 10 ? 5 : 6);
  return head(s) + `<div class="main"><div class="lg ${s.mono === false ? '' : 'mono'}" style="--c:${c}">${a.map((x, i) => { const p = typeof x === 'string' ? x : x.image; const nm = typeof x === 'string' ? x : x.name; const isImg = p && /\.(png|jpe?g|svg|webp|gif)$/i.test(p); return `<div class="lg-i rv" style="--d:${.35 + i * .05}s">${isImg ? `<img src="${src(p)}" alt="">` : `<span>${esc(nm)}</span>`}</div>`; }).join('')}</div></div>`;
};

L.end = s => `
  ${logo('combo') && !useL3D(s) ? `<div class="en-logo rv">${logo('combo')}</div>` : ''}
  <div class="en"><div>
    <h1 class="en-t chars fit" data-lines="2" style="--d0:.3s;--cs:.08s">${md(s.title || '谢谢')}</h1>
    ${s.subtitle ? `<p class="en-s rv" style="--d:1s">${md(s.subtitle)}</p>` : ''}
    ${s.contact ? `<div class="en-c">${s.contact.map((c, i) => `<div class="rv" style="--d:${1.2 + i * .1}s"><b>${md(c.label)}</b><span>${md(c.value)}</span></div>`).join('')}</div>` : ''}
  </div>${s.qr ? `<div class="en-q rv" style="--d:1.4s"><div class="q"><img src="${src(s.qr)}" alt=""></div>${s.qrLabel ? `<span>${md(s.qrLabel)}</span>` : ''}</div>` : ''}</div>`;

L.html = s => s.html || '';

/* 品牌页：世界线官方动态片头（标志手册第 6 章），开场、片尾用。别的品牌没有动态数据时退回静态横版组合。 */
const LOGO = window.DECK_LOGO;
/* 大 logo 一律 3D：默认用 emblem 场景把标志做成立体件，照手册片头顺序组装（黑的世界长出 → 白的世界打开 → 线走进来 → 图形左移 → 中文从线上升起、英文从线下落下）；
   字是手册的官方字形（DECK_LOGO_A 里的 cn / en 路径），按标志高 100 = 340px 摆在官方位置。kind:"flat" 用平面版片头，"loop" 用加载动画。 */
/* Blender 渲染的银色金属标志（照标志手册首页的金属效果）：开场一段从侧面转到正面，接 8 秒循环轻摆；静态时用一张图。
   build.py 从 assets/worldline-3d-*.webm / .png 注入 DECK_L3D。大 logo（品牌页、封面、章节、结尾）都用它。 */
const L3D = window.DECK_L3D;
const L3D_K = 4, L3D_FILL = .6745;
const LOCK_W = window.DECK_LOGO_A ? window.DECK_LOGO_A.WX + window.DECK_LOGO_A.W + 50 : 278.1;   /* 横版组合总宽（图形高 100）*/   /* 标志高 100 = 400px；视频画面里标志占 67.45% */
const useL3D = s => !!(L3D && D.brand !== false && s.logo3d !== false && (PAPER ? ['brand', 'cover', 'end'] : ['brand', 'cover', 'section', 'end']).includes(s.layout) && !(s.layout === 'brand' && s.kind));
const l3dPos = layout => {
  if (layout === 'brand') { const gx = 960 - (LOCK_W / 2 - 50) * L3D_K; return {size: Math.round(100 * L3D_K / L3D_FILL), cx: `calc(50% + ${(gx - 960).toFixed(1)}px)`, cy: 540, ux: (gx - 960) / 1080 - .47}; }
  if (layout === 'cover') return {size: 780, cx: 'calc(100% - 480px)', cy: 540, ux: (960 - 480) / 1080 - .47};
  if (layout === 'section') return {size: 700, cx: 'calc(100% - 450px)', cy: 520, ux: (960 - 450) / 1080 - .47};
  return {size: 640, cx: 'calc(100% - 440px)', cy: 500, ux: (960 - 440) / 1080 - .47};
};
const l3dHTML = layout => { const p = l3dPos(layout); return `<div class="l3d" style="width:${p.size}px;height:${p.size}px;left:${p.cx};top:${p.cy}px"><i class="l3d-sh"></i><img class="l3d-still" src="${L3D.still}" alt=""><canvas class="l3d-cv" width="800" height="800"></canvas><video class="l3d-v l3d-intro" src="${L3D.intro}" muted playsinline preload="auto"></video><video class="l3d-v l3d-loop" src="${L3D.loop}" muted loop playsinline preload="auto"></video></div>`; };
function l3dPlay(el, skipIntro) {
  /* 防卡防闪：视频只当解码源，帧一张张画到画布上；画布一直留着上一帧，循环接头不空；阴影是固定图层，不随帧重算 */
  const w = $('.l3d', el); if (!w) return;
  const iv = $('.l3d-intro', w), lv = $('.l3d-loop', w), st = $('.l3d-still', w), cv = $('.l3d-cv', w), cx = cv.getContext('2d');
  const token = (w._tk = (w._tk || 0) + 1);
  iv.onended = null; iv.pause(); lv.pause();
  if (!(skipIntro && w._hasFrame)) cx.clearRect(0, 0, cv.width, cv.height);
  w._hasFrame = false; st.style.opacity = 0; cv.style.opacity = 1;
  const pump = v => {
    const draw = () => { if (w._tk !== token || v.paused) return; if (v.readyState >= 2) { cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(v, 0, 0, cv.width, cv.height); } if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw); else requestAnimationFrame(draw); };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw); else requestAnimationFrame(draw);
  };
  const playLoop = () => { if (w._tk !== token) return; lv.play().then(() => pump(lv)).catch(() => { st.style.opacity = 1; cv.style.opacity = 0; }); };
  if (skipIntro) {
    const t0 = el._l3dT;
    if (t0 === -1) {   // 上一页还在播开场：这一页接着播开场，从相同进度开始
      iv.onended = playLoop; try { lv.currentTime = 0; } catch (e) {}
      iv.play().then(() => pump(iv)).catch(() => {}); return;
    }
    try { lv.currentTime = t0 || 0; } catch (e) {}
    lv.addEventListener('seeked', playLoop, {once: true}); if (!t0) playLoop(); return;
  }
  try { lv.currentTime = 0; } catch (e) {}
  iv.onended = playLoop;
  const go = () => iv.play().then(() => pump(iv)).catch(() => { st.style.opacity = 1; cv.style.opacity = 0; });
  if (iv.currentTime > 0.001) { iv.addEventListener('seeked', go, {once: true}); iv.currentTime = 0; } else go();
}
const brand3D = s => LOGO && window.DECK_LOGO_A && !s.kind && (useL3D(s) || (s.scene || 'emblem') === 'emblem');
L.brand = s => {
  const txt = s.text ? `<p class="br-t rv" style="--d:${LOGO && s.kind !== 'loop' ? 3.5 : .8}s">${md(s.text)}</p>` : '';
  if (brand3D(s)) {
    const A = window.DECK_LOGO_A, k = useL3D(s) ? L3D_K : 3.4, gx = 960 - (LOCK_W / 2 - 50) * k, gy = 540, ly = gy + A.LY * k;
    const cnTop = gy + A.WY * k, enTop = gy + (A.WY + A.CH + A.GP) * k, left = gx + A.WX * k;
    const svg = (d, w, h) => `<svg viewBox="0 0 ${w} ${h}" style="width:${w * k}px;height:${h * k}px;display:block"><path fill="currentColor" d="${d}"/></svg>`;
    const X = v => `calc(50% + ${(v - 960).toFixed(1)}px)`;
    return `<div class="br3">
      <i class="br3-ln" style="left:${X(gx + 58 * k)};top:${ly - 2.7}px;width:${(A.WX + A.W - 58) * k}px"></i>
      <div class="br3-w" style="left:${X(left)};top:${cnTop - 20}px;height:${ly - cnTop + 20}px"><div class="br3-cn" style="padding-top:20px">${svg(A.cn, A.W, A.CH)}</div></div>
      <div class="br3-w" style="left:${X(left)};top:${ly}px;height:${(enTop - ly) + A.EH * k + 10}px"><div class="br3-en" style="padding-top:${enTop - ly}px">${svg(A.en, A.W, A.EH)}</div></div>
    </div>${txt}`;
  }
  return `<div class="br">${LOGO ? `<canvas class="br-cv" width="1920" height="1080" data-kind="${s.kind === 'loop' ? 'loop' : 'intro'}"></canvas>` : `<div class="br-static rv">${logo('combo')}</div>`}${txt}</div>`;
};
function brandDraw(el, t) {
  if (!LOGO) return;
  const ink = el.classList.contains('tone-light') ? '#18191B' : '#FFFFFF';
  for (const cv of $$('.br-cv', el)) LOGO.draw(cv, cv.dataset.kind, t, ink, cv.dataset.kind === 'loop' ? 3.2 : 3.4);
}

/* ---------- 每页的场景、深浅、转场 ---------- */
/* 默认亮色；"mode":"dark" 才整套深色 */
const MODE_TONE = D.mode === 'dark' ? 'dark' : 'light';
const LIGHT = MODE_TONE === 'light';
const PSC = MG ? 'press' : 'folio';
const DEF_SCENE = PAPER ? Object.assign({brand: PSC, cover: PSC, section: PSC, end: PSC, banner: PSC, content: PSC}, D.scenes || {}) : Object.assign({brand: 'emblem', banner: 'plain', cover: 'emblem', section: 'emblem', end: 'emblem', statement: D.journey !== false ? 'world' : LIGHT ? 'sky' : 'ink', quote: D.journey !== false ? 'world' : LIGHT ? 'sky' : 'ink', content: D.journey !== false ? 'world' : LIGHT ? 'paper' : 'ink'}, D.scenes || {});
let skyK = 0;   /* 连续世界：第几个天空页 */
/* 每章一个世界：晨海 → 晴空 → 金沙 → 夜空 循环；"worlds":[1,0,2,3] 可改顺序，单页 "world":2 可指定 */
const WORLDS = (D.worlds || [0, 1, 2, 3]).map(Number);
const WNAME = {sea: 0, sunrise: 0, sky: 1, clear: 1, dunes: 2, gold: 2, night: 3};
let chapter = 0, worldK = 0, lastWorld = -1;
const worldOf = s => s.world != null ? (WNAME[s.world] ?? +s.world) : WORLDS[chapter % WORLDS.length];
const DENSE = new Set(['points', 'numbers', 'compare', 'media', 'steps', 'cards', 'chart', 'table', 'team', 'logos', 'agenda', 'split', 'banner']);
function sceneOf(s) {
  if (s.layout === 'media' && s.frame === 'full') return 'plain';
  if (s.layout === 'brand' && s.kind && !s.scene) return 'plain';
  if (useL3D(s) && !s.scene) return PAPER ? PSC : 'studio';
  if (PAPER && s.layout === 'media' && s.frame === 'full') return 'plain';
  const n = s.scene || DEF_SCENE[s.layout] || DEF_SCENE.content;
  return SC[n] ? n : 'ink';
}
function toneOf(s, sc) {
  if (s.tone === 'gold') return 'light';
  if (s.tone) return s.tone;
  if (ED && s.layout === 'section') return 'dark';
  if (sc === 'sky' && s.palette === 'night') return 'dark';
  if (sc === 'world') return [0, 3].includes(worldOf(s)) ? 'dark' : 'light';
  const t = SC[sc].tone;
  return t === 'theme' ? MODE_TONE : t;
}

/* ---------- 搭页面 ---------- */
const stage = document.createElement('div'); stage.id = 'stage';
const deckEl = document.createElement('div'); deckEl.id = 'deck'; deckEl.style.cssText = 'position:absolute;inset:0';
const fx = document.createElement('div'); fx.id = 'fx';
const hud = document.createElement('div'); hud.id = 'hud'; hud.innerHTML = '<i class="hud-l"></i><b class="hud-d"></b>';
stage.append(deckEl, hud, fx);
if (PAPER) setTimeout(() => { if (TH) stage.style.setProperty('background', TH.paper, 'important'); });
const META = [];
const slides = (D.slides || []).filter(s => !s.hide);
const N = slides.length;
function buildSlide(s, i) {
  s._i = i;
  if (s.layout === 'section' && i > 0) chapter++;
  if (s.layout === 'section') { secNo++; lastSection = `${pad2(secNo)} · ${String(s.title || '').replace(/\*\*/g, '')}`; }
  if (s.layout === 'cover' || s.layout === 'end') lastSection = '';
  const scene = sceneOf(s), tone = toneOf(s, scene);
  const el = document.createElement('section');
  const layout = L[s.layout] ? s.layout : 'statement';
  el.className = `slide L-${layout} tone-${tone} ${EDL ? 'ed' : ''} ${MG ? 'mg' : ''} ${TH && TH.dark ? 'th-dark' : ''} ${EDL && !PAPER ? 'cine' : ''} ${s.tone === 'gold' ? 'ed-gold' : ''} ${scene === 'world' ? 'w-world' : ''} ${s.align === 'center' && layout === 'cover' ? 'ct' : ''} ${s.layout === 'media' && s.frame === 'full' ? 'full' : ''} ${s.chrome === false ? 'nochrome' : ''} ${s.step === 'dim' ? 'dimmed' : ''} ${s.fit === 'contain' ? 'fit-contain' : ''} ${layout === 'numbers' && (s.style === 'rows' || (s.items || []).length >= 5) ? 'rows' : ''}`;
  const busy = SC[scene].busy;
  let scrim = '';
  const a = s.scrim != null ? +s.scrim : null;
  const rgb = 'var(--scr)';
  if (scene === 'world' && s.scrim == null) {
    const v = tone === 'light' ? (DENSE.has(layout) ? .42 : .34) : (DENSE.has(layout) ? .5 : .28);
    scrim = DENSE.has(layout) ? `linear-gradient(90deg,rgba(${rgb},${v}) 0%,rgba(${rgb},${v * .75}) 55%,rgba(${rgb},${v * .4}) 100%)` : `linear-gradient(90deg,rgba(${rgb},${v}) 0%,rgba(${rgb},${v * .5}) 45%,rgba(${rgb},0) 75%)`;
  } else if (s.layout === 'media' && s.frame === 'full') scrim = `linear-gradient(0deg,rgba(${rgb},.88) 0%,rgba(${rgb},.45) 40%,rgba(${rgb},.05) 75%)`;
  else if (DENSE.has(layout)) { const v = a ?? Math.min(.82, busy * 1.45); scrim = `linear-gradient(180deg,rgba(${rgb},${v}) 0%,rgba(${rgb},${v * .82}) 100%)`; }
  else if (layout === 'statement' && s.align !== 'left' || layout === 'quote') { const v = a ?? Math.min(.75, busy * 1.2); scrim = `radial-gradient(ellipse 70% 60% at 50% 50%,rgba(${rgb},${v}) 0%,rgba(${rgb},${v * .5}) 60%,rgba(${rgb},${v * .2}) 100%)`; }
  else { const v = a ?? Math.min(.8, busy * 1.35); scrim = `linear-gradient(90deg,rgba(${rgb},${v}) 0%,rgba(${rgb},${v * .7}) 40%,rgba(${rgb},0) 72%)`; }
  const bgExtra = s.layout === 'media' && s.frame === 'full' ? media(Array.isArray(s.image) ? s.image[0] : s.image, 'bgimg') : (s.background ? media(s.background, 'bgimg') : '');
  const pg = D.pageNumbers === false ? '' : `<div class="pg">${pad2(i + 1)}<span style="opacity:.5"> / ${pad2(N)}</span></div>`;
  const mkSvg = logo('mark-m') || logo('mark');
  const mk = mkSvg || D.footer ? `<div class="mk">${mkSvg}${D.footer ? `<span>${esc(D.footer)}</span>` : ''}</div>` : '';
  const monu = ['sky'].includes(sceneOf(s)) && L3D && D.monument !== false && s.monument !== false && !DENSE.has(L[s.layout] ? s.layout : 'statement');
  /* 刊物页眉：左边品牌，中间章节，右边期号；章节页、封面、结尾、品牌页不放 */
  const mast = EDL && !['brand', 'cover', 'section', 'end'].includes(layout) && s.chrome !== false && !(layout === 'media' && s.frame === 'full')
    ? `<div class="ed-mast"><span class="ed-b">${logo('mark-s') || ''}<b>WORLDLINE</b><i>世界线</i></span><span class="ed-s">${esc(s.section || lastSection)}</span><span class="ed-n">${esc(D.issue || '')}</span><i class="ed-rule ln" style="--d:.05s"></i></div>` : '';
  const ghost = ED && layout === 'section' ? `<div class="ed-ghost">${esc(s.no || pad2(secNo))}</div>` : ED && layout === 'statement' && s.ghost ? `<div class="ed-ghost st-g">${esc(s.ghost)}</div>` : '';
  el.innerHTML = `<div class="bg">${bgExtra}${monu ? `<img class="monu ${DENSE.has(layout) ? 'dim' : ''}" src="${L3D.still}" alt="">` : ''}<div class="scrim" style="background:${scrim}"></div></div>${useL3D(s) ? l3dHTML(layout) : ''}${ghost}${mast}<div class="content">${L[layout](s)}</div>${pg}${mk}`;
  let ci = 0;
  for (const c of $$('.chars', el)) splitChars(c);
  const maxBeat = Math.max(0, ...$$('[data-beat]', el).map(e => +e.dataset.beat), ...$$('[data-swap]', el).map(e => +e.dataset.swap));
  el._beat = 0;
  /* uP：[x 偏移, y 偏移, 大小倍数, 模式]。rings 的第 4 位是线长；emblem 的第 4 位 1 = 片头组装；road 1 = 彩色；sky 1 黄昏 / 2 夜晚 */
  const big = layout === 'section' || layout === 'end';
  const sp = s.sceneParams || (
    scene === 'rings' ? (big ? [.1, .16, .78, 1.55] : [0, 0, 1, 2.3]) :
    scene === 'emblem' ? (layout === 'brand' && brand3D(s) ? [-.7506, .02, .4361, 1] : big ? [.06, .1, .82, 0] : [0, 0, 1, 0]) :
    scene === 'studio' ? (useL3D(s) ? [+l3dPos(layout).ux.toFixed(4), (540 - l3dPos(layout).cy) / 1080 + .02, 1, 0] : [0, 0, 1, 0]) :
    scene === 'road' ? [0, 0, 1, s.palette === 'spectrum' ? 1 : 0] :
    scene === 'press' ? (() => { const hero = ['brand', 'cover', 'section', 'end', 'statement', 'quote'].includes(layout); return [hero ? 1 : 0, layout === 'section' ? .2 : .6, 0, s.tone === 'gold' ? 2 : 0]; })() :
    scene === 'folio' ? (() => { const hero = ['brand', 'cover', 'section', 'end', 'statement', 'quote'].includes(layout); return [hero ? 1 : .5, layout === 'section' ? 0 : hero ? .55 : 1, 0, s.tone === 'gold' ? 2 : 0]; })() :
    scene === 'world' ? (() => { const w = worldOf(s); if (w !== lastWorld) { worldK = 0; lastWorld = w; } const k = worldK++; return [+(.25 * Math.sin(k * 1.37)).toFixed(3), 0, +(k * 6).toFixed(2), w]; })() :
    scene === 'sky' ? (() => { const k = skyK++; const pal = s.palette === 'sunset' ? 1 : s.palette === 'night' ? 2 : s.palette === 'day' ? 0 : Math.min(.75, Math.max(0, (i / Math.max(1, N - 1) - .35) * 1.1)); return [+(.22 * Math.sin(k * 1.37)).toFixed(3), 0, +(k * 7).toFixed(2), +pal.toFixed(3)]; })() : [0, 0, 1, 0]);
  META[i] = {s, scene, tone, light: tone === 'light' ? 1 : 0, maxBeat, gl: !SC[scene].plain, sp};
  const mo = $('.monu', el); if (mo) mo.style.left = `calc(50% + ${(600 - sp[0] * 300).toFixed(0)}px)`;
  return el;
}
const ELS = slides.map(buildSlide);

/* ---------- 节拍 ---------- */
function setBeat(i, b, entering) {
  const el = ELS[i]; if (!el) return;
  const m = META[i]; b = clamp(b, 0, m.maxBeat); const prev = el._beat; el._beat = b;
  for (const e of $$('[data-beat]', el)) { const on = +e.dataset.beat <= b; if (on && !e.classList.contains('on')) { e.classList.add('on'); if (!entering) $$('.cnt', e).forEach(countUp); } else if (!on) e.classList.remove('on'); }
  const sw = $$('[data-swap]', el);
  if (sw.length) for (const e of sw) { const on = +e.dataset.swap === b; if (on !== e.classList.contains('on')) { e.classList.toggle('on', on); if (on) { e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); e.classList.toggle('later', !entering); } } }
  if (MODE === 'show' && i === cur) sync();
}
function enter(el) {
  el.classList.add('in');
  for (const c of $$('.cnt', el)) if (!c.closest('[data-beat]') || c.closest('.on')) countUp(c);
  for (const v of $$('video:not(.l3d-v)', el)) { try { v.currentTime = 0; v.play().catch(() => {}); } catch (e) {} }
  l3dPlay(el, el._l3dCont); el._l3dCont = false;
  const sw = $$('[data-swap].on', el); sw.forEach(e => { e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); });
  const bc = $('.br-cv', el);
  if (bc && LOGO) {
    const t0 = performance.now(), loop = bc.dataset.kind === 'loop';
    const tick = now => { if (!el.classList.contains('in')) return; const t = (now - t0) / 1000; brandDraw(el, loop ? t : Math.min(t, LOGO.DUR.intro)); if (loop || t < LOGO.DUR.intro) requestAnimationFrame(tick); };
    brandDraw(el, 0); requestAnimationFrame(tick);
  }
}
function leave(el) {
  el.classList.remove('in', 'vis'); for (const v of $$('video', el)) v.pause();
  const w = $('.l3d', el); if (w) { w._tk = (w._tk || 0) + 1; $('.l3d-still', w).style.opacity = 0; const c = $('.l3d-cv', w); c.getContext('2d').clearRect(0, 0, c.width, c.height); }
}

/* ---------- 颜色 ---------- */
const css = getComputedStyle(document.documentElement);
if (D.accent && D.accent !== 'none') document.documentElement.style.setProperty('--hl', D.accent);
if (D.accent === 'none') document.documentElement.style.setProperty('--hl', '#FFFFFF');
const COL = TH ? {ink: lin(TH.ink), paper: lin(TH.paper), silver: lin('#C9CCD0'), acc: lin(TH.accp)} : {ink: lin(css.getPropertyValue('--ink').trim() || '#18191B'), paper: lin(css.getPropertyValue('--paper').trim() || '#FAFAF9'), silver: lin(css.getPropertyValue('--silver').trim() || '#C9CCD0'), acc: lin(D.accent && D.accent !== 'none' ? D.accent : '#FFEC8A')};

/* ---------- WebGL 背景 ---------- */
/* 世界里远处那座纪念碑用 Blender 渲染的 logo（磨砂金属）当贴图，比程序算的模型精致 */
const LOGO_IMG = (() => { if (!window.DECK_L3D) return null; const im = new Image(); im.src = window.DECK_L3D.still; return im; })();
class GLR {
  constructor() {
    this.c = document.createElement('canvas');
    const gl = this.gl = this.c.getContext('webgl2', {antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: MODE === 'shot', powerPreference: 'high-performance'});
    this.ok = !!gl; this.P = {}; this.slide = -1; this.t0 = 0; this.beat = 0;
    if (!gl) return;
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.vs = this.sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
  }
  sh(type, code) { const gl = this.gl, s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; } return s; }
  prog(name) {
    if (name in this.P) return this.P[name];
    const sc = SC[name], gl = this.gl;
    if (!sc || sc.plain || !this.ok) return this.P[name] = null;
    const fs = this.sh(gl.FRAGMENT_SHADER, HEAD + (sc.hdr ? '#define HDR\n' : '') + sc.src + TAIL);
    if (!fs) return this.P[name] = null;
    const p = gl.createProgram(); gl.attachShader(p, this.vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(p)); return this.P[name] = null; }
    const u = {}; for (const k of ['uRes', 'uT', 'uB', 'uLight', 'uP', 'uInk', 'uPaper', 'uSilver', 'uAcc', 'uLogo', 'uHasLogo']) u[k] = gl.getUniformLocation(p, k);
    return this.P[name] = {p, u};
  }
  draw(name, t, beat, light, w, h, sp) {
    const P = this.prog(name); if (!P) return false;
    const gl = this.gl;
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
    gl.viewport(0, 0, w, h); gl.useProgram(P.p);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = P.u;
    if (!this.tex && LOGO_IMG && LOGO_IMG.complete && LOGO_IMG.naturalWidth) {
      this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, LOGO_IMG);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex || null);
    gl.uniform1i(u.uLogo, 0); gl.uniform1f(u.uHasLogo, this.tex ? 1 : 0);
    gl.uniform2f(u.uRes, w, h); gl.uniform1f(u.uT, t); gl.uniform1f(u.uB, beat); gl.uniform1f(u.uLight, light); gl.uniform4fv(u.uP, sp || [0, 0, 1, 2.3]);
    gl.uniform3fv(u.uInk, COL.ink); gl.uniform3fv(u.uPaper, COL.paper); gl.uniform3fv(u.uSilver, COL.silver); gl.uniform3fv(u.uAcc, COL.acc);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
}
const R = MODE === 'audit' || MODE === 'presenter' ? [] : [new GLR(), new GLR()];
const GL_OK = R.length ? R[0].ok : false;
let Qy = +(Q.get('q') || (MODE === 'shot' ? 1 : .8));
function attach(r, i, t0) {
  r.slide = i; r.t0 = t0; r.beat = ELS[i]._beat;
  const bg = $('.bg', ELS[i]); bg.prepend(r.c);
  r.c.style.display = META[i].gl ? 'block' : 'none';
}
function detach(r) { r.slide = -1; r.c.remove(); }
function fallbackBg() { for (let i = 0; i < N; i++) { const m = META[i]; if (!m.gl) continue; $('.bg', ELS[i]).style.background = m.tone === 'light' ? 'radial-gradient(ellipse at 30% 30%,#fff,#ecebe8)' : 'radial-gradient(ellipse at 70% 40%,#2a2c30,#0d0e10 70%)'; } }

/* 场景缩略图：给总览和演讲者视图用 */
const THUMB = {};
function makeThumbs() {
  const r = new GLR(); if (!r.ok) return;
  const done = {};
  for (const m of META) { if (!m.gl) continue; const k = m.scene + ':' + m.light + ':' + m.sp.join(','); if (done[k]) continue; done[k] = 1; if (r.draw(m.scene, 8, 0, m.light, 480, 270, m.sp)) THUMB[k] = r.c.toDataURL('image/jpeg', .82); }
  const lose = r.gl.getExtension('WEBGL_lose_context'); lose && lose.loseContext();
}
const thumbOf = i => THUMB[META[i].scene + ':' + META[i].light + ':' + META[i].sp.join(',')];
function staticClone(i, final = true) {
  const c = ELS[i].cloneNode(true);
  c.classList.add('vis', 'in'); if (final) c.classList.add('final');
  $$('canvas:not(.br-cv)', c).forEach(x => x.remove());
  brandDraw(c, LOGO ? LOGO.DUR.intro : 0);
  const t = thumbOf(i); if (t) { const im = document.createElement('img'); im.className = 'shot'; im.src = t; $('.bg', c).prepend(im); }
  $$('.cnt', c).forEach(e => e.textContent = fmt(+e.dataset.to, +e.dataset.dec, e.dataset.sep === '1'));
  $$('video', c).forEach(v => v.removeAttribute('autoplay'));
  $$('.l3d-v,.l3d-cv', c).forEach(v => v.remove()); $$('.l3d-still', c).forEach(v => v.style.opacity = 1);
  return c;
}

/* ---------- 缩放 ---------- */
let SCALE = 1, fitted = false;
function layoutStage() {
  const prevW = W;
  if (MODE === 'show') W = Math.round(clamp(H * innerWidth / Math.max(1, innerHeight), 1440, 2560));
  SCALE = Math.min(innerWidth / W, innerHeight / H);
  stage.style.cssText = `position:absolute;left:50%;top:50%;width:${W}px;height:${H}px;--sw:${W}px;transform:translate(-50%,-50%) scale(${SCALE})`;
  if (W !== prevW && ELS.length && fitted) for (let i = 0; i < N; i++) { const keep = ELS[i].className, kb = ELS[i]._beat; fitSlide(i); ELS[i].className = keep; setBeat(i, kb, true); }
}

/* ---------- 放不下就缩小 ---------- */
function fitSlide(i) {
  const el = ELS[i], m = META[i];
  const was = el.className;
  el.classList.add('vis', 'final', 'measuring'); setBeat(i, m.maxBeat, true);
  for (const f of $$('.fit', el)) {
    let s = 1; f.style.setProperty('--fit', 1);
    const lines = +f.dataset.lines || 2;
    const over = () => { const lh = parseFloat(getComputedStyle(f).lineHeight) || 1; return f.scrollWidth > f.clientWidth + 2 || f.offsetHeight > lh * lines + 4; };
    while (s > .55 && over()) { s -= .04; f.style.setProperty('--fit', s.toFixed(2)); }
    f._fit = s;
  }
  const c = $('.content', el);
  const over = () => c.scrollHeight > c.clientHeight + 2 || c.scrollWidth > c.clientWidth + 2 || [...c.querySelectorAll('.main,.md,.ch,.tb-w')].some(x => x.scrollHeight > x.clientHeight + 2);
  let k = 1; el.style.setProperty('--k', 1);
  while (k > .72 && over()) { k -= .03; el.style.setProperty('--k', k.toFixed(2)); }
  m.k = k; m.overflow = over();
  el.className = was; setBeat(i, 0, true);
}

/* ---------- 转场 ---------- */
const TR = {};
const R1110 = 1110;
TR.cut = (A, B, x) => x.mid(0);
TR.first = (A, B, x) => { x.anim(B, [{opacity: 0}, {opacity: 1}], {duration: 1200, easing: 'ease-out'}); x.mid(80); };
TR.content = (A, B, x) => {
  A.style.zIndex = 3;
  x.anim($('.content', A), [{opacity: 1, transform: 'none', filter: 'blur(0px)'}, {opacity: 0, transform: `translateY(${-28 * x.dir}px)`, filter: 'blur(10px)'}], {duration: 520, easing: 'cubic-bezier(.4,0,.7,.2)'});
  x.anim(A, [{opacity: 1}, {opacity: 1, offset: .6}, {opacity: 0}], {duration: 760});
  x.mid(380);
};
TR.fade = (A, B, x) => {
  x.anim(A, [{opacity: 1, transform: 'scale(1)', filter: 'blur(0px)'}, {opacity: 0, transform: 'scale(1.04)', filter: 'blur(12px)'}], {duration: 1000, easing: 'cubic-bezier(.45,0,.55,1)'});
  x.anim(B, [{opacity: 0, transform: 'scale(1.035)', filter: 'blur(10px)'}, {opacity: 0, transform: 'scale(1.035)', filter: 'blur(10px)', offset: .22}, {opacity: 1, transform: 'scale(1)', filter: 'blur(0px)'}], {duration: 1400, easing: 'cubic-bezier(.22,.61,.36,1)'});
  x.mid(450);
};
TR.circle = (A, B, x) => {
  const ov = x.div({background: TH ? TH.ink : '#18191B', zIndex: 3});
  const wd = x.div({background: TH ? TH.paper : '#FAFAF9', zIndex: 4});
  B.style.zIndex = 5;
  const c = r => `circle(${r}px at 50% 50%)`;
  x.anim(ov, [{clipPath: c(0)}, {clipPath: c(R1110)}], {duration: 700, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'both'});
  x.anim(wd, [{clipPath: c(0)}, {clipPath: c(0), offset: .34, easing: 'cubic-bezier(.45,0,.2,1)'}, {clipPath: c(R1110 + 90)}], {duration: 1700, fill: 'both'});
  x.anim(B, [{clipPath: c(0)}, {clipPath: c(0), offset: .41, easing: 'cubic-bezier(.45,0,.2,1)'}, {clipPath: c(R1110)}], {duration: 1700, fill: 'both'});
  x.mid(1000);
};
TR.line = (A, B, x) => {
  const y = Math.round(H * .618);
  const bar = x.div({top: y - 2 + 'px', height: '4px', bottom: 'auto', background: '#fff', mixBlendMode: 'difference', zIndex: 6, transformOrigin: x.dir > 0 ? '0 50%' : '100% 50%'});
  x.anim(bar, [{transform: 'scaleX(0)', opacity: 1}, {transform: 'scaleX(1)', opacity: 1, offset: .32}, {transform: 'scaleX(1)', opacity: 1, offset: .55}, {transform: 'scaleX(1)', opacity: 0}], {duration: 1500, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'both'});
  x.anim(B, [{clipPath: `inset(${y}px 0px ${H - y}px 0px)`}, {clipPath: `inset(${y}px 0px ${H - y}px 0px)`, offset: .3}, {clipPath: 'inset(0px 0px 0px 0px)'}], {duration: 1500, easing: 'cubic-bezier(.75,0,.2,1)', fill: 'both'});
  x.anim(A, [{filter: 'brightness(1)'}, {filter: 'brightness(.45)'}], {duration: 1500, fill: 'both'});
  x.mid(800);
};
TR.portal = (A, B, x) => {
  x.anim(A, [{transform: 'scale(1)', filter: 'blur(0px)', opacity: 1}, {transform: 'scale(1.7)', filter: 'blur(18px)', opacity: 0}], {duration: 1400, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'both'});
  x.anim(B, [{clipPath: 'circle(0px at 50% 50%)', transform: 'scale(1.3)'}, {clipPath: `circle(${R1110}px at 50% 50%)`, transform: 'scale(1)'}], {duration: 1400, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'both'});
  x.mid(600);
};
/* 翻页：页面绕一侧翻走，纸面随角度变暗、有一道高光扫过，下一页靠书脊处有投影 */
TR.fold = (A, B, x) => {
  const d = x.dir, hinge = d > 0 ? 'left' : 'right';
  A.style.zIndex = 3; B.style.zIndex = 1; A.style.transformOrigin = d > 0 ? '0 50%' : '100% 50%';
  const shade = document.createElement('div');
  shade.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:20;background:linear-gradient(${d > 0 ? 90 : 270}deg,rgba(0,0,0,0) 0%,rgba(0,0,0,.25) 45%,rgba(0,0,0,.75) 100%)`;
  const gloss = document.createElement('div');
  gloss.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:21;mix-blend-mode:screen;background:linear-gradient(${d > 0 ? 90 : 270}deg,rgba(255,255,255,0) 30%,rgba(255,255,255,.22) 50%,rgba(255,255,255,0) 70%);background-size:300% 100%`;
  A.append(shade, gloss); x.extra.push(shade, gloss);
  const cast = x.div({zIndex: 2, background: `linear-gradient(${d > 0 ? 90 : 270}deg,rgba(0,0,0,.7) 0%,rgba(0,0,0,.35) 18%,rgba(0,0,0,0) 55%)`, transformOrigin: `${hinge} center`});
  const ease = 'cubic-bezier(.5,0,.3,1)';
  x.anim(A, [{transform: 'perspective(2200px) rotateY(0deg)'}, {transform: `perspective(2200px) rotateY(${d > 0 ? -4 : 4}deg)`, offset: .12}, {transform: `perspective(2200px) rotateY(${d > 0 ? -100 : 100}deg)`}], {duration: 1400, easing: ease});
  x.anim(shade, [{opacity: 0}, {opacity: .15, offset: .2}, {opacity: 1}], {duration: 1400, easing: ease});
  x.anim(gloss, [{backgroundPosition: `${d > 0 ? 100 : 0}% 0`, opacity: 0}, {opacity: 1, offset: .3}, {backgroundPosition: `${d > 0 ? 0 : 100}% 0`, opacity: 0}], {duration: 1400, easing: ease});
  x.anim(cast, [{opacity: 0, transform: 'scaleX(1)'}, {opacity: 1, transform: 'scaleX(.9)', offset: .35}, {opacity: 0, transform: 'scaleX(.15)'}], {duration: 1400, easing: ease});
  x.anim(B, [{transform: 'scale(1.04)', filter: 'brightness(.6)'}, {transform: 'scale(1)', filter: 'brightness(1)'}], {duration: 1400, easing: 'cubic-bezier(.4,0,.2,1)'});
  x.mid(600);
};
/* 撕纸：分形撕口、两半各留一截纤维白芯、纸被抬起带投影、先上后下裂开、飘纸屑。两半用同一张背景定格，不会一半动一半不动。 */
function noise1(seed) {
  let s = seed % 2147483646 + 1; const r = [];
  for (let i = 0; i < 512; i++) { s = s * 16807 % 2147483647; r.push(s / 2147483647); }
  return t => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return r[i & 511] * (1 - u) + r[(i + 1) & 511] * u; };
}
TR.tear = (A, B, x) => {
  const seed = 1 + Math.floor(Math.random() * 1e6);
  const n1 = noise1(seed), n2 = noise1(seed + 7), n3 = noise1(seed + 13);
  const jag = y => n1(y * .005) * 110 + n1(y * .017 + 50) * 40 + n2(y * .05) * 15 + n2(y * .16 + 9) * 6 + n3(y * .55) * 2.4 + n3(y * 1.7 + 3) * 1;
  const x0 = W * (.47 + Math.random() * .06) - 85, slope = (Math.random() - .5) * .16;
  const pts = []; for (let y = -40; y <= H + 40; y += 4) pts.push([x0 + slope * (y - H / 2) + jag(y), y]);
  const share = pts.map(p => { const v = n3(p[1] * .0045 + 20); return v * v * (3 - 2 * v); });
  const core = pts.map(p => 3 + 15 * Math.pow(n2(p[1] * .009 + 31), 1.6));
  const wl = core.map((c, i) => c * share[i] + .6), wr = core.map((c, i) => c * (1 - share[i]) + .6);
  const P = pts.map(p => `${p[0].toFixed(1)}px ${p[1]}px`).join(',');
  const snap = x.snap(A);
  const A2 = A.cloneNode(true); $$('canvas', A2).forEach(c => c.remove());
  const addSnap = el => { if (!snap) return null; const im = new Image(); im.className = 'shot'; im.src = snap; $('.bg', el).prepend(im); return im; };
  const cv = $('canvas', A);
  if (cv && snap) { cv.style.visibility = 'hidden'; x.after(() => { cv.style.visibility = ''; }); const im = addSnap(A); if (im) x.extra.push(im); }
  addSnap(A2);
  const NS = 'http://www.w3.org/2000/svg';
  const band = (dir, ws) => {
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${W} ${H}`);
    s.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:9;overflow:visible';
    const outer = pts.map(p => `${(p[0] - dir * 2).toFixed(1)},${p[1]}`);
    const inner = pts.map((p, i) => `${(p[0] + dir * ws[i]).toFixed(1)},${p[1]}`);
    const id = `tf${seed}${dir > 0 ? 'r' : 'l'}`;
    s.innerHTML = `<defs><filter id="${id}" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency="0.03 0.85" numOctaves="3" seed="${seed % 97}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="10" xChannelSelector="R" yChannelSelector="G"/></filter>
      <filter id="${id}s"><feGaussianBlur stdDeviation="1.6"/></filter></defs>
      <polyline points="${inner.join(' ')}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="3" filter="url(#${id}s)" transform="translate(${dir * 2} 1)"/>
      <polygon points="${outer.concat(inner.slice().reverse()).join(' ')}" fill="#EFEBE3" filter="url(#${id})"/>
      <polyline points="${inner.join(' ')}" fill="none" stroke="#FFFFFF" stroke-width=".8" opacity=".7" filter="url(#${id})"/>`;
    return s;
  };
  const w1 = x.div({zIndex: 3}), w2 = x.div({zIndex: 3});
  w1.append(A); w2.append(A2); x.after(() => deckEl.append(A));
  A.style.clipPath = `polygon(-60px -60px,${P},-60px ${H + 60}px)`;
  A2.style.clipPath = `polygon(${P},${W + 60}px ${H + 60}px,${W + 60}px -60px)`;
  const b1 = band(-1, wl), b2 = band(1, wr); A.append(b1); A2.append(b2); x.extra.push(b1);
  for (const b of [b1, b2]) x.anim(b, [{opacity: 0}, {opacity: 0, offset: .07}, {opacity: 1, offset: .2}, {opacity: 1}], {duration: 1800});
  B.style.zIndex = 1;
  const org = `${x0.toFixed(0)}px ${H + 40}px`;
  A.style.transformOrigin = org; A2.style.transformOrigin = org;
  const T = (tx, ty, tz, rz, ry) => `perspective(2400px) translate3d(${tx}px,${ty}px,${tz}px) rotateZ(${rz}deg) rotateY(${ry}deg)`;
  const e1 = 'cubic-bezier(.3,0,.5,1)', e2 = 'cubic-bezier(.55,0,.25,1)';
  x.anim(A, [{transform: T(0, 0, 0, 0, 0)}, {transform: T(-5, 1, 6, -.35, .6), offset: .14, easing: e1}, {transform: T(-80, 16, 45, -3.8, 5), offset: .42, easing: e2}, {transform: T(-W * .8, H * .18, 90, -14, 17)}], {duration: 1750, easing: 'linear'});
  x.anim(A2, [{transform: T(0, 0, 0, 0, 0)}, {transform: T(4, 0, 4, .25, -.4), offset: .16, easing: e1}, {transform: T(64, 10, 38, 3, -4), offset: .45, easing: e2}, {transform: T(W * .78, H * .14, 80, 12, -15)}], {duration: 1800, easing: 'linear'});
  const sh = a => `drop-shadow(0px ${18 * a}px ${34 * a}px rgba(0,0,0,${.5 * Math.min(a, 1)}))`;
  for (const w of [w1, w2]) x.anim(w, [{filter: sh(0)}, {filter: sh(.15), offset: .14}, {filter: sh(1), offset: .45}, {filter: sh(1.6)}], {duration: 1800});
  x.anim(B, [{transform: 'scale(1.05)', filter: 'brightness(.42)'}, {transform: 'scale(1.05)', filter: 'brightness(.42)', offset: .16}, {transform: 'scale(1)', filter: 'brightness(1)'}], {duration: 1800, easing: 'cubic-bezier(.4,0,.2,1)'});
  for (let k = 0; k < 26; k++) {
    const i = Math.floor(Math.random() * pts.length * .8), [px, py] = pts[i], sz = 4 + Math.random() * 12;
    const poly = Array.from({length: 5 + (k % 3)}, (_, j) => { const a = j / (5 + (k % 3)) * 6.283 + Math.random() * .6, r = 30 + Math.random() * 20; return `${(50 + Math.cos(a) * r).toFixed(0)}% ${(50 + Math.sin(a) * r).toFixed(0)}%`; }).join(',');
    const f = x.div({inset: 'auto', left: '0px', top: '0px', width: sz + 'px', height: sz * (.5 + Math.random() * .7) + 'px', background: Math.random() < .3 ? '#2a2b2e' : 'linear-gradient(135deg,#F6F3EC,#CBC6BB)', clipPath: `polygon(${poly})`, zIndex: 5});
    const dx = (Math.random() - .5) * 260, dy = 260 + Math.random() * 520, r = (Math.random() - .5) * 1100, rx = (Math.random() - .5) * 720;
    x.anim(f, [{transform: `translate(${px}px,${py}px) rotate(0deg)`, opacity: 0}, {opacity: 1, offset: .06}, {transform: `translate(${px + dx * .55}px,${py + dy * .2}px) rotate(${r * .4}deg) rotateX(${rx * .4}deg)`, offset: .35, easing: 'cubic-bezier(.4,0,.9,.6)'}, {transform: `translate(${px + dx}px,${py + dy}px) rotate(${r}deg) rotateX(${rx}deg)`, opacity: 0}], {duration: 1300 + Math.random() * 700, delay: 200 + Math.random() * 450, easing: 'cubic-bezier(.2,.6,.4,1)'});
  }
  x.mid(650);
};
TR.slam = (A, B, x) => {
  x.anim(B, [{transform: 'scale(1.55)', opacity: 0, filter: 'blur(20px)'}, {transform: 'scale(1)', opacity: 1, filter: 'blur(0px)'}], {duration: 520, easing: 'cubic-bezier(.75,0,.95,.45)', fill: 'both'});
  const fl = x.div({background: '#fff', zIndex: 6, mixBlendMode: 'overlay'});
  x.anim(fl, [{opacity: 0}, {opacity: 0, offset: .5}, {opacity: .55, offset: .55}, {opacity: 0}], {duration: 1000, fill: 'both'});
  x.mid(360);
};
/* 静态副本：把一页复制一份，WebGL 背景换成当下这一帧的截图。百叶这类要把一页切成很多条的转场用 */
function frozen(el, snap, final) {
  const c = el.cloneNode(true);
  $$('canvas', c).forEach(k => k.remove());
  if (snap) { const im = new Image(); im.className = 'shot'; im.src = snap; $('.bg', c).prepend(im); }
  c.classList.add('vis'); if (final) c.classList.add('in', 'final');
  c.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;display:block`;
  return c;
}
/* 百叶：切成 12 条竖条依次 3D 翻过去，正面是上一页、背面是下一页的背景，翻完下一页的字再进场 */
TR.slats = (A, B, x) => {
  const n = 12, w = W / n, sa = x.snap(A), sb = x.snap(B);
  const box = x.div({zIndex: 6, perspective: '2400px'});
  B.style.opacity = 0; x.after(() => { B.style.opacity = ''; });
  for (let k = 0; k < n; k++) {
    const sl = document.createElement('div');
    sl.style.cssText = `position:absolute;top:0;left:${k * w}px;width:${w + .6}px;height:${H}px;transform-style:preserve-3d`;
    const face = (el, snap, back) => { const f = document.createElement('div'); f.style.cssText = `position:absolute;inset:0;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden;${back ? 'transform:rotateY(180deg)' : ''}`; const c = frozen(el, snap, !back); c.style.left = -k * w + 'px'; f.append(c); return f; };
    const fa = face(A, sa, false), fb = face(B, sb, true);
    sl.append(fa, fb); box.append(sl);
    const dl = (x.dir > 0 ? k : n - 1 - k) * 45;
    x.anim(sl, [{transform: 'rotateY(0deg)'}, {transform: `rotateY(${x.dir > 0 ? -180 : 180}deg)`}], {duration: 950, delay: dl, easing: 'cubic-bezier(.6,0,.25,1)'});
    x.anim(fa, [{filter: 'brightness(1)'}, {filter: 'brightness(.35)'}], {duration: 475, delay: dl, easing: 'ease-in'});
    x.anim(fb, [{filter: 'brightness(.35)'}, {filter: 'brightness(.35)', offset: .5}, {filter: 'brightness(1)'}], {duration: 950, delay: dl, easing: 'ease-out'});
  }
  x.anim(box, [{opacity: 1}, {opacity: 1}], {duration: 950 + n * 45});
  x.mid(950 + n * 45 - 200);
};
TR.blinds = TR.slats;
/* 板子向后倒下：上一页像立着的板子绕底边往后倒，倒地时轻轻一震 */
TR.fall = (A, B, x) => {
  A.style.zIndex = 3; B.style.zIndex = 1; A.style.transformOrigin = '50% 100%';
  const sh = x.div({zIndex: 2, background: 'linear-gradient(0deg,rgba(0,0,0,.55),rgba(0,0,0,0) 70%)'});
  x.anim(A, [{transform: 'perspective(1700px) rotateX(0deg)', filter: 'brightness(1)'}, {transform: 'perspective(1700px) rotateX(5deg)', offset: .18, easing: 'cubic-bezier(.5,0,.95,.35)'}, {transform: 'perspective(1700px) rotateX(89deg)', filter: 'brightness(.3)'}], {duration: 1100});
  x.anim(sh, [{opacity: 1}, {opacity: .8, offset: .8}, {opacity: 0}], {duration: 1300});
  x.anim(B, [{transform: 'scale(1.04)', filter: 'brightness(.6)'}, {transform: 'scale(1)', filter: 'brightness(1)'}], {duration: 1300, easing: 'cubic-bezier(.3,0,.2,1)'});
  x.mid(950);
};
/* 甩镜头：whip 向上甩，pan 向右甩，中间带运动模糊 */
const whip = axis => (A, B, x) => {
  const d = x.dir, T = (v) => axis === 'y' ? `translateY(${v}%)` : `translateX(${v}%)`, s = axis === 'y' ? -1 : -1;
  const kf = (a, b) => [{transform: T(a), filter: 'blur(0px)'}, {transform: T((a + b) / 2), filter: 'blur(18px)', offset: .5}, {transform: T(b), filter: 'blur(0px)'}];
  x.anim(A, kf(0, 100 * s * d), {duration: 900, easing: 'cubic-bezier(.7,0,.3,1)'});
  x.anim(B, kf(-100 * s * d, 0), {duration: 900, easing: 'cubic-bezier(.7,0,.3,1)'});
  x.mid(450);
};
TR.whip = whip('y'); TR.pan = whip('x');
/* 光带扫过：六条斜光带从左扫到右，带子后面就是下一页。默认品牌色，palette:"spectrum" 时彩色 */
TR.bands = (A, B, x) => {
  const cols = D.palette === 'spectrum' ? ['#FF3A40', '#FF8C1A', '#FFE433', '#33E04C', '#26BFFF', '#4066FF'] : ['#3A3D42', '#73767A', '#C9CCD0', '#FAFAF9', '#FFEC8A', '#C9CCD0'];
  const bw = 120, tot = bw * 6, skew = 220, dist = W + tot + skew * 2;
  const g = x.div({zIndex: 6, left: '0px', width: tot + skew + 'px', right: 'auto'});
  cols.forEach((c, i) => { const b = document.createElement('div'); b.style.cssText = `position:absolute;top:-10%;bottom:-10%;left:${i * bw}px;width:${bw + 1}px;background:linear-gradient(90deg,${c},${c} 70%,rgba(255,255,255,.35) 72%,${c} 76%);transform:skewX(-12deg)`; g.append(b); });
  const ease = 'cubic-bezier(.55,0,.35,1)', dur = 1300;
  x.anim(g, [{transform: `translateX(${-tot - skew}px)`}, {transform: `translateX(${W + skew}px)`}], {duration: dur, easing: ease});
  const edge = (p) => { const X = -tot - skew + p * dist; return `polygon(-300px 0px,${X + skew * .2}px 0px,${X - skew * .2}px ${H}px,-300px ${H}px)`; };
  x.anim(B, [{clipPath: edge(0)}, {clipPath: edge(1)}], {duration: dur, easing: ease});
  x.anim(A, [{transform: 'translateX(0px)'}, {transform: 'translateX(40px)'}], {duration: dur, easing: ease});
  x.mid(650);
};
/* 闪黑（苹果最常用的溶解之一）：先暗到底再亮出下一页 */
TR.dip = (A, B, x) => {
  const k = x.div({zIndex: 6, background: '#F4F4F2'});
  x.anim(k, [{opacity: 0}, {opacity: 1, offset: .45}, {opacity: 1, offset: .55}, {opacity: 0}], {duration: 1100, easing: 'ease-in-out'});
  x.anim(B, [{opacity: 0}, {opacity: 0, offset: .5}, {opacity: 1, offset: .51}, {opacity: 1}], {duration: 1100});
  x.mid(600);
};
/* 展厅推拉：像在 3D 展厅里，上一页退到侧后方，下一页从另一侧走到面前 */
TR.gallery = (A, B, x) => {
  const d = x.dir, P = 'perspective(2400px) ';
  A.style.zIndex = 2; B.style.zIndex = 3;
  x.anim(A, [{transform: 'scale(1) translateX(0)', opacity: 1, filter: 'blur(0px)'}, {transform: `scale(1.06) translateX(${-6 * d}%)`, opacity: 0, filter: 'blur(10px)'}], {duration: 1300, easing: 'cubic-bezier(.45,0,.3,1)'});
  x.anim(B, [{transform: `scale(1.06) translateX(${6 * d}%)`, opacity: 0, filter: 'blur(10px)'}, {transform: 'scale(1) translateX(0)', opacity: 1, filter: 'blur(0px)'}], {duration: 1300, easing: 'cubic-bezier(.45,0,.3,1)'});
  x.mid(750);
};
/* 镜头移动（学苹果「神奇移动」的连续世界）：前后两页同一个场景、位置 / 天色不同时，背景不切，镜头直接滑过去；字照常换 */
TR.morph = (A, B, x) => {
  A.style.zIndex = 3;
  const bg = $('.bg', A); bg.style.visibility = 'hidden'; x.after(() => { bg.style.visibility = ''; });
  const ma = $('.monu', A), mb = $('.monu', B);
  if (ma && mb) { const dx = (parseFloat(ma.style.left.replace(/[^\-\d.]+/g, ' ').trim().split(' ').pop()) || 0) - (parseFloat(mb.style.left.replace(/[^\-\d.]+/g, ' ').trim().split(' ').pop()) || 0); x.anim(mb, [{transform: `translateX(-50%) translateX(${dx}px)`, opacity: getComputedStyle(ma).opacity}, {transform: 'translateX(-50%)', opacity: getComputedStyle(mb).opacity}], {duration: 1600, easing: 'cubic-bezier(.65,0,.35,1)'}); }
  /* 两页都有 3D 标志：标志从上一页的位置飞到这一页的位置，不重播开场（苹果「神奇移动」） */
  const la = $('.l3d', A), lb = $('.l3d', B);
  if (la && lb) {
    const ra = la.getBoundingClientRect(), rb = lb.getBoundingClientRect();
    const dx = (ra.left + ra.width / 2 - rb.left - rb.width / 2) / SCALE, dy = (ra.top + ra.height / 2 - rb.top - rb.height / 2) / SCALE, k = ra.width / rb.width;
    la.style.visibility = 'hidden'; x.after(() => { la.style.visibility = ''; });
    B._l3dCont = true;
    /* 防闪：起飞那一刻就把上一页 logo 的当前画面拷过来，循环也从同一个时间点接着播 */
    const ca = $('.l3d-cv', la), cb = $('.l3d-cv', lb);
    if (ca && cb) { const g = cb.getContext('2d'); g.clearRect(0, 0, cb.width, cb.height); g.drawImage(ca, 0, 0, cb.width, cb.height); cb.style.opacity = 1; lb._hasFrame = true; }
    const lva = $('.l3d-loop', la), iva = $('.l3d-intro', la);
    B._l3dT = lva && !lva.paused ? lva.currentTime : (iva && !iva.paused ? -1 : 0);
    if (B._l3dT === -1) { const ivb = $('.l3d-intro', lb); try { ivb.currentTime = iva.currentTime; } catch (e) {} }
    x.anim(lb, [{transform: `translate(-50%,-50%) translate(${dx}px,${dy}px) scale(${k})`}, {transform: 'translate(-50%,-50%)'}], {duration: 1400, easing: 'cubic-bezier(.65,0,.25,1)'});
  }
  x.anim(A, [{opacity: 1, filter: 'blur(0px)'}, {opacity: 0, filter: 'blur(8px)'}], {duration: 650, easing: 'cubic-bezier(.4,0,.7,.2)'});
  x.mid(650);
};
TR.push = (A, B, x) => {
  const d = x.dir;
  x.anim(A, [{transform: 'translateX(0%)', filter: 'brightness(1)'}, {transform: `translateX(${-28 * d}%)`, filter: 'brightness(.75)'}], {duration: 1150, easing: 'cubic-bezier(.75,0,.2,1)', fill: 'both'});
  x.anim(B, [{transform: `translateX(${100 * d}%)`, boxShadow: '0 0 90px rgba(0,0,0,.18)'}, {transform: 'translateX(0%)', boxShadow: '0 0 0 rgba(0,0,0,0)'}], {duration: 1150, easing: 'cubic-bezier(.75,0,.2,1)', fill: 'both'});
  x.mid(500);
};
/* 刊物：一条细线从右往左扫过，线后面就是下一页；上一页的字轻轻往左让开。像翻过一页刊物 */
TR.rule = (A, B, x) => {
  const d = x.dir, dur = 1150, ease = 'cubic-bezier(.7,0,.2,1)';
  B.style.zIndex = 4;
  const bar = x.div({left: '0', width: '2px', right: 'auto', background: '#fff', mixBlendMode: 'difference', zIndex: 6});
  x.anim(bar, [{transform: `translateX(${d > 0 ? W : 0}px)`, opacity: 0}, {opacity: 1, offset: .08}, {opacity: 1, offset: .92}, {transform: `translateX(${d > 0 ? 0 : W}px)`, opacity: 0}], {duration: dur, easing: ease});
  x.anim(B, [{clipPath: d > 0 ? `inset(0px 0px 0px ${W}px)` : `inset(0px ${W}px 0px 0px)`}, {clipPath: 'inset(0px 0px 0px 0px)'}], {duration: dur, easing: ease});
  const ca = $('.content', A);
  if (ca) x.anim(ca, [{transform: 'translateX(0px)', opacity: 1}, {transform: `translateX(${-90 * d}px)`, opacity: 0}], {duration: 800, easing: 'cubic-bezier(.5,0,.75,0)'});
  x.mid(260);
};
/* 刊物：墨黑整版从右边推进来盖住，再往左退开露出下一页（章节页用，和墨黑章节页同色就像直接翻到黑页） */
TR.panel = (A, B, x) => {
  const d = x.dir;
  const p = x.div({background: B.classList.contains('ed-gold') ? (TH ? TH.accp : '#FFEC8A') : (TH ? TH.ink : '#18191B'), zIndex: 6});
  const edge = x.div({left: 'auto', right: 'auto', width: '6px', background: TH ? TH.mk : '#FFEC8A', zIndex: 7});
  const ease = 'cubic-bezier(.76,0,.24,1)';
  x.anim(p, [{transform: `translateX(${100 * d}%)`}, {transform: 'translateX(0%)', offset: .45}, {transform: 'translateX(0%)', offset: .55}, {transform: `translateX(${-100 * d}%)`}], {duration: 1500, easing: ease});
  x.anim(B, [{opacity: 0}, {opacity: 0, offset: .46}, {opacity: 1, offset: .47}, {opacity: 1}], {duration: 1500});
  x.anim(edge, [{transform: `translateX(${d > 0 ? W : -6}px)`}, {transform: `translateX(${d > 0 ? 0 : W - 6}px)`, offset: .45}, {transform: `translateX(${d > 0 ? 0 : W - 6}px)`, opacity: 0, offset: .46}, {opacity: 0}], {duration: 1500, easing: ease});
  x.mid(700);
};
TR.daybreak = (A, B, x) => {
  const w = x.div({background: '#FAFAF9', zIndex: 6});
  x.anim(w, [{opacity: 0}, {opacity: 1, offset: .42}, {opacity: 1, offset: .5}, {opacity: 0}], {duration: 1700, easing: 'ease-in-out', fill: 'both'});
  x.anim(A, [{filter: 'brightness(1)'}, {filter: 'brightness(2.6)'}], {duration: 720, fill: 'both'});
  x.anim(B, [{opacity: 0, filter: 'brightness(2.4)'}, {opacity: 0, filter: 'brightness(2.4)', offset: .44}, {opacity: 1, filter: 'brightness(1.9)', offset: .5}, {opacity: 1, filter: 'brightness(1)'}], {duration: 1700, fill: 'both'});
  x.mid(880);
};
/* 自动挑转场（见 references/设计规范.md 第五节）：同背景只换字；同场景不同位置走镜头移动；章节用标志的黑白圆；
   大观点用穿越 / 过曝；数据用砸下来；其余在克制的几种里轮换。重转场（撕纸、百叶、倒下、光带）只在内容.json 里点名时用。 */
const AUTO = ['fade', 'line', 'push', 'gallery', 'fade', 'pan'];
const sameBg = (a, b) => a >= 0 && META[a].gl && META[a].scene === META[b].scene && META[a].tone === META[b].tone && META[a].sp.join() === META[b].sp.join() && META[b].s.layout !== 'brand';
const canMorph = (a, b) => a >= 0 && META[a].gl && META[a].scene === META[b].scene && !sameBg(a, b) && META[b].s.layout !== 'brand' && (META[a].scene !== 'world' || META[a].sp[3] === META[b].sp[3]);
const AUTO_ED = ['rule', 'content', 'rule', 'fade'];
function pickTransition(from, to, dir) {
  const s = META[to].s, same = sameBg(from, to);
  if (PAPER) {
    if (dir < 0) return same ? 'content' : 'fade';
    if (s.transition && s.transition !== 'auto' && TR[s.transition]) return s.transition;
    if (s.layout === 'cover' && META[from] && META[from].s.layout === 'brand') return 'morph';
    if (s.layout === 'brand') return 'circle';
    if (s.layout === 'section' || s.tone === 'gold' || (META[from] && (META[from].s.layout === 'section' || META[from].s.tone === 'gold'))) return MG ? (s.tone === 'gold' ? 'panel' : 'push') : 'panel';
    if (s.layout === 'end' || s.layout === 'cover') return 'fade';
    if (s.layout === 'statement' || s.layout === 'quote' || s.layout === 'numbers') return 'fade';
    return MG ? (same ? 'content' : 'fade') : AUTO_ED[to % AUTO_ED.length];
  }
  if (dir < 0) { const t = s.transition || D.transition; return same ? 'content' : canMorph(from, to) ? 'morph' : (t === 'push' || t === 'fold' || t === 'line' || t === 'pan' || t === 'gallery') ? t : 'fade'; }
  if (s.transition && s.transition !== 'auto' && TR[s.transition]) return s.transition;
  if (D.transition && D.transition !== 'auto' && TR[D.transition]) return same && D.transition !== 'cut' ? 'content' : D.transition;
  if (canMorph(from, to)) return 'morph';
  if (s.layout === 'section' || s.layout === 'end' || s.layout === 'brand') return 'circle';
  if (s.layout === 'cover' && META[from].s.layout === 'brand') return 'line';
  if (same) return 'content';
  if (s.layout === 'statement' || s.layout === 'quote') return to % 2 ? 'portal' : 'daybreak';
  if (s.layout === 'numbers') return 'fade';
  if (s.layout === 'media' && s.frame === 'full') return 'daybreak';
  return AUTO[to % AUTO.length];
}

/* ---------- 翻页 ---------- */
let cur = -1, busy = null, PW = null;
function runTransition(name, A, B, dir) {
  const anims = [], timers = [], divs = [], extra = [], afters = [];
  let midDone = false;
  const x = {
    dir,
    anim(el, kf, o) { const a = el.animate(kf, Object.assign({fill: 'both'}, o)); anims.push(a); return a; },
    div(st) { const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;pointer-events:none'; Object.assign(d.style, st); deckEl.append(d); divs.push(d); return d; },
    after(f) { afters.push(f); },
    mid(ms) { const f = () => { if (!midDone) { midDone = true; enter(B); } }; if (!ms) f(); else timers.push([setTimeout(f, ms), f]); },
    extra,
    snap(el) { const r = R.find(r => r.c.parentNode && el.contains(r.c)); if (!r || r.slide < 0 || !META[r.slide].gl) return ''; const m = META[r.slide]; r.draw(m.scene, (performance.now() - r.t0) / 1000 + (+m.s.sceneTime || 0), r.beat, m.light, r.c.width, r.c.height, m.sp); try { return r.c.toDataURL('image/jpeg', .9); } catch (e) { return ''; } }
  };
  (TR[name] || TR.fade)(A, B, x);
  let done = false;
  const cleanup = () => {
    if (done) return; done = true;
    timers.forEach(([t, f]) => { clearTimeout(t); f(); });
    anims.forEach(a => { try { a.cancel(); } catch (e) {} });
    afters.forEach(f => { try { f(); } catch (e) {} });
    divs.forEach(d => d.remove()); extra.forEach(e => e.remove());
    for (const el of [A, B]) if (el) { el.style.zIndex = ''; el.style.clipPath = ''; el.style.transformOrigin = ''; }
    if (A && A !== B) leave(A);
    for (const r of R) if (r.slide >= 0 && r.slide !== cur) detach(r);
    busy = null;
  };
  const p = Promise.all(anims.map(a => a.finished.catch(() => {}))).then(cleanup);
  if (MODE === 'show') setTimeout(() => { if (!done) { anims.forEach(a => { try { a.finish(); } catch (e) {} }); cleanup(); } }, 3200);
  return {finish: () => { anims.forEach(a => { try { a.finish(); } catch (e) {} }); cleanup(); }, p};
}
function go(to, o = {}) {
  to = clamp(to, 0, N - 1);
  if (busy) busy.finish();
  if (to === cur && !o.force) { setBeat(cur, o.beat ?? 0); return; }
  const dir = o.dir || (to >= cur ? 1 : -1);
  const from = cur, A = from >= 0 ? ELS[from] : null, B = ELS[to];
  const same = from >= 0 && sameBg(from, to);
  const name = o.instant ? 'cut' : !A ? 'first' : pickTransition(from, to, dir);
  const rA = R.find(r => r.slide === from && from >= 0);
  const now = performance.now();
  let rB;
  if (name === 'morph' && rA && rA.ok) {
    /* 镜头移动：同一个渲染器搬到下一页，参数在 1.6 秒里从上一页的值滑到下一页的值 */
    rB = rA; const spA = rA.spNow || META[from].sp;
    attach(rB, to, rA.t0); rB.spA = spA.slice(); rB.spT0 = now;
  } else {
    rB = R.find(r => r !== rA);
    if (rB && rB.ok) { attach(rB, to, same && rA ? rA.t0 : now); rB.spT0 = 0; }
    if (rB && same && rA) rB.beat = rA.beat;
  }
  B.classList.remove('in', 'final'); void B.offsetWidth;
  setBeat(to, o.beat ?? 0, true);
  B.classList.add('vis'); B.style.zIndex = 2; if (A) A.style.zIndex = 1;
  cur = to;
  busy = runTransition(name, A, B, dir);
  sync();
}
function next() { if (cur < 0) return; if (ELS[cur]._beat < META[cur].maxBeat) setBeat(cur, ELS[cur]._beat + 1); else if (cur < N - 1) go(cur + 1, {dir: 1}); }
function prev() { if (cur < 0) return; if (ELS[cur]._beat > 0) setBeat(cur, ELS[cur]._beat - 1); else if (cur > 0) go(cur - 1, {dir: -1, beat: META[cur - 1].maxBeat}); }
function hudSync() {
  if (cur < 0) return;
  const m = META[cur], L = m.s.layout, show = D.hud !== false && !PAPER && !['brand', 'cover', 'end'].includes(L) && m.s.chrome !== false;
  hud.className = `${show ? 'on' : ''} ${m.tone === 'dark' ? 'dk' : ''}`;
  const p = N > 1 ? cur / (N - 1) : 0;
  hud.style.setProperty('--p', p.toFixed(4));
}
function sync() {
  hudSync();
  if (MODE !== 'show' || cur < 0) return;
  const b = ELS[cur]._beat;
  try { history.replaceState(null, '', '#' + (cur + 1) + (b ? '.' + b : '')); } catch (e) {}
  if (PW && !PW.closed) PW.postMessage({deck: 'state', i: cur, b}, '*');
  renderNotes();
}

/* ---------- 界面 ---------- */
const ui = document.createElement('div'); ui.id = 'ui';
let notesOn = false, overOn = false, helpOn = false, blackOn = false, toastT = 0;
function notesText(i, b) { const n = META[i].s.notes; if (!n) return ''; return Array.isArray(n) ? (n[Math.min(b, n.length - 1)] || '') : n; }
function renderNotes() {
  $('.u-notes', ui)?.remove();
  if (!notesOn || cur < 0) return;
  const d = document.createElement('div'); d.className = 'u-notes';
  d.innerHTML = `<p>${esc(notesText(cur, ELS[cur]._beat)) || '<span style="color:#8b8f96">这一页没有备注</span>'}</p><div class="meta">${cur + 1} / ${N}${META[cur].maxBeat ? `　拍 ${ELS[cur]._beat}/${META[cur].maxBeat}` : ''}</div>`;
  ui.append(d);
}
function toast(t) { let d = $('.u-toast', ui); if (!d) { d = document.createElement('div'); d.className = 'u-toast'; ui.append(d); } d.textContent = t; d.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => d.style.opacity = 0, 1800); }
function toggleOverview(on = !overOn) {
  overOn = on; $('.u-over', ui)?.remove(); if (!on) return;
  const o = document.createElement('div'); o.className = 'u-over';
  for (let i = 0; i < N; i++) {
    const b = document.createElement('button'); b.setAttribute('aria-current', i === cur);
    const th = document.createElement('div'); th.className = 'th'; th.append(staticClone(i));
    const t = META[i].s; const lab = document.createElement('span'); lab.textContent = `${pad2(i + 1)}　${String(t.title || (Array.isArray(t.text) ? t.text[0] : t.text) || t.layout).replace(/\*\*/g, '').replace(/\n/g, ' ').slice(0, 26)}`;
    b.append(th, lab); b.onclick = e => { e.stopPropagation(); toggleOverview(false); go(i, {instant: false, dir: i >= cur ? 1 : -1}); };
    o.append(b);
  }
  ui.append(o);
  requestAnimationFrame(() => { for (const th of $$('.th', o)) { const s = th.clientWidth / W; th.firstChild.style.transform = `scale(${s})`; } $('[aria-current=true]', o)?.scrollIntoView({block: 'center'}); });
}
function toggleHelp(on = !helpOn) {
  helpOn = on; $('.u-help', ui)?.remove(); if (!on) return;
  const d = document.createElement('div'); d.className = 'u-help';
  d.innerHTML = [['→ 空格 点击', '下一步'], ['← 右键', '上一步'], ['O', '总览'], ['N', '备注'], ['P', '演讲者视图'], ['F', '全屏'], ['B', '黑屏'], ['数字 + 回车', '跳到第几页'], ['Home / End', '第一页 / 最后一页'], ['H', '帮助']].map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('');
  ui.append(d);
}
function toggleBlack(on = !blackOn) { blackOn = on; $('.u-black', ui)?.remove(); if (on) { const d = document.createElement('div'); d.className = 'u-black'; ui.append(d); } }
function openPresenter() {
  PW = window.open(location.href.split('#')[0].split('?')[0] + '#presenter', 'deck-presenter', 'width=1400,height=860');
  if (!PW) { toast('浏览器拦住了弹窗，请允许本页面弹出窗口'); return; }
  setTimeout(sync, 800);
}
let typed = '';
function onKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (/^[0-9]$/.test(k)) { typed += k; toast('跳到第 ' + typed + ' 页，按回车'); return; }
  if (k === 'Enter' && typed) { go(+typed - 1); typed = ''; return; }
  typed = '';
  if (overOn && k !== 'o' && k !== 'O' && k !== 'Escape') return;
  switch (k) {
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': case 'Enter': e.preventDefault(); if (blackOn) toggleBlack(false); else next(); break;
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': e.preventDefault(); if (blackOn) toggleBlack(false); else prev(); break;
    case 'Home': go(0); break;
    case 'End': go(N - 1); break;
    case 'o': case 'O': toggleOverview(); break;
    case 'Escape': toggleOverview(false); toggleHelp(false); break;
    case 'n': case 'N': notesOn = !notesOn; renderNotes(); break;
    case 'p': case 'P': openPresenter(); break;
    case 'f': case 'F': (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); break;
    case 'b': case 'B': case '.': toggleBlack(); break;
    case 'h': case 'H': case '?': toggleHelp(); break;
  }
}

/* ---------- 演讲者视图 ---------- */
function presenter() {
  document.body.classList.add('presenter');
  document.title = '演讲者视图 · ' + (D.title || '');
  const pv = document.createElement('div'); pv.className = 'pv';
  pv.innerHTML = `<div><div class="pv-lab">现在</div><div class="pv-cur" style="aspect-ratio:16/9"></div></div><div><div class="pv-lab">下一页</div><div class="pv-next" style="aspect-ratio:16/9"></div></div><div style="display:flex;flex-direction:column;min-height:0"><div class="pv-lab">备注</div><div class="pv-notes"></div></div><div class="pv-bar"><b class="pv-time">00:00</b><span class="pv-clock"></span><span class="pv-pos"></span><span class="pv-dots"></span><span style="flex:1"></span><button data-c="prev">← 上一步</button><button data-c="next">下一步 →</button><button data-c="reset">计时归零</button></div>`;
  document.body.append(pv);
  let i = 0, b = 0, t0 = Date.now();
  const send = c => window.opener && window.opener.postMessage({deck: 'cmd', cmd: c}, '*');
  const put = (box, el) => { box.innerHTML = ''; const w = document.createElement('div'); w.className = 'pv-box'; w.append(el); box.append(w); w.style.transform = `scale(${box.clientWidth / W})`; };
  const show = () => {
    const c = staticClone(i, false); c.classList.add('final'); $$('[data-beat]', c).forEach(e => e.classList.toggle('on', +e.dataset.beat <= b)); $$('[data-swap]', c).forEach(e => e.classList.toggle('on', +e.dataset.swap === b));
    put($('.pv-cur', pv), c);
    if (i < N - 1) put($('.pv-next', pv), staticClone(i + 1)); else $('.pv-next', pv).innerHTML = '<div style="color:#8b8f96;padding:40px;font-size:22px">最后一页了</div>';
    $('.pv-notes', pv).textContent = notesText(i, b) || '（这一页没有备注）';
    $('.pv-pos', pv).textContent = `第 ${i + 1} / ${N} 页`;
    $('.pv-dots', pv).innerHTML = META[i].maxBeat ? Array.from({length: META[i].maxBeat + 1}, (_, k) => `<i class="${k <= b ? 'on' : ''}"></i>`).join('') : '';
  };
  addEventListener('message', e => { const d = e.data; if (d && d.deck === 'state') { i = d.i; b = d.b; show(); } });
  pv.addEventListener('click', e => { const c = e.target.dataset.c; if (c === 'reset') t0 = Date.now(); else if (c) send(c); });
  addEventListener('keydown', e => { const k = e.key; if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); send('next'); } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); send('prev'); } else if (k === 'b' || k === 'B') send('black'); });
  setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $('.pv-time', pv).textContent = pad2(Math.floor(s / 60)) + ':' + pad2(s % 60); $('.pv-clock', pv).textContent = new Date().toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit'}); }, 500);
  addEventListener('resize', show);
  show();
}

/* ---------- 自检 ---------- */
function audit() {
  const out = [];
  const LIMIT = {points: 5, cards: 6, steps: 6, numbers: 6, team: 4, agenda: 8, banner: 3, split: 3};
  let run = 1;
  for (let i = 0; i < N; i++) {
    const el = ELS[i], m = META[i], s = m.s, issues = [];
    el.classList.add('vis', 'final', 'in'); setBeat(i, m.maxBeat, true);
    const sr = stage.getBoundingClientRect(), k = sr.width / W;
    const rel = r => ({l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k});
    if (m.overflow) issues.push(['错', '内容放不下：已经缩到最小还是超出，请删字或拆成两页']);
    else if (m.k < .86) issues.push(['提醒', `字偏多，已自动缩小到 ${Math.round(m.k * 100)}%`]);
    for (const f of $$('.fit', el)) if (f._fit < .8) issues.push(['提醒', `「${f.textContent.trim().slice(0, 14)}…」太长，标题已缩小到 ${Math.round(f._fit * 100)}%`]);
    for (const t of $$('h1,h2,h3,p,li,td,th,.nm-v,.nm-l,.nm-n,.kicker,.cap,.tag,.sp-no,.tm-r,.ag-i span,.en-c div,.src,.cv-meta', el)) {
      if (t.closest('[data-swap]:not(.on)')) continue;
      const r = rel(t.getBoundingClientRect()); if (r.r - r.l < 1) continue;
      if (r.l < 40 || r.t < 30 || r.r > W - 40 || r.b > H - 30) issues.push(['错', `「${t.textContent.trim().slice(0, 14)}」出了画面边缘`]);
      const fs = parseFloat(getComputedStyle(t).fontSize);
      if (fs < 21.5 && !t.closest('.fr')) issues.push(['提醒', `「${t.textContent.trim().slice(0, 12)}」字号 ${Math.round(fs)}px，投屏偏小`]);
    }
    for (const im of $$('img', el)) if (im.complete && !im.naturalWidth) issues.push(['错', `图片没找到：${(im.getAttribute('src') || '').slice(0, 60)}`]);
    const n = (s.items || []).length;
    if (LIMIT[s.layout] && n > LIMIT[s.layout]) issues.push(['提醒', `${s.layout} 放了 ${n} 条，建议不超过 ${LIMIT[s.layout]} 条`]);
    const txt = [].concat(s.text || []).join('');
    if (s.layout === 'statement' && txt.length > 60) issues.push(['提醒', '大字观点超过 60 字，台下读不完']);
    /* 学苹果 / 小米：强调色一页只给一个东西 */
    const ems = $$('em', el).filter(e => !e.closest('[data-swap]:not(.on)')).length + $$('.hl', el).length;
    if (ems > 1 && !['table', 'chart'].includes(s.layout)) issues.push(['提醒', `这一页有 ${ems} 处强调（金色 / 高亮），发布会规范是一页只强调一个`]);
    /* 版式节奏、数据页必须有真数字、标题不留孤字 */
    run = i && slides[i - 1].layout === s.layout ? run + 1 : 1;
    if (run === 3 && !['statement', 'section', 'brand'].includes(s.layout)) issues.push(['提醒', `连续 3 页都是 ${s.layout}，换一种版式会更有节奏`]);
    if ((s.layout === 'numbers' || s.layout === 'banner') && (s.items || []).some(x => !/\d/.test(String(norm(x).value ?? '')))) issues.push(['错', '数据页里有一项没有数字。没有真实数字就别用数据版式，改用要点或大字观点']);
    if (s.layout === 'chart' && !(s.data || []).length) issues.push(['错', '图表没有数据']);
    for (const t of $$('.chars', el)) {
      if (t.closest('[data-swap]:not(.on)')) continue;
      const cs = $$('.c', t); if (cs.length < 4) continue;
      const lastTop = cs[cs.length - 1].offsetTop; const onLast = cs.filter(c => Math.abs(c.offsetTop - lastTop) < 4);
      if (onLast.length === 1 && cs[cs.length - 1].textContent.replace(/[，。、！？；：…—·,.!?]/g, '').length <= 1) issues.push(['提醒', `「${t.textContent.trim().slice(0, 14)}」最后一行只剩一个字，改短一点或换个断句`]);
    }
    if (!L[s.layout]) issues.push(['错', `没有这个版式：${s.layout}`]);
    if (s.scene && !SC[s.scene]) issues.push(['错', `没有这个场景：${s.scene}`]);
    el.classList.remove('vis', 'final', 'in'); setBeat(i, 0, true);
    const uniq = []; const seen = new Set(); for (const x of issues) { const key = x.join(); if (!seen.has(key)) { seen.add(key); uniq.push(x); } }
    out.push({page: i + 1, layout: s.layout, scene: m.scene, title: String(s.title || (Array.isArray(s.text) ? s.text[0] : s.text) || '').replace(/\*\*/g, '').slice(0, 30), scale: +m.k.toFixed(2), issues: uniq});
  }
  /* 场景着色器编译检查：任何一个编译失败，那几页背景就是全黑 */
  try { const g = new GLR(); if (g.ok) for (const name of new Set(META.filter(m => m.gl).map(m => m.scene))) if (!g.prog(name)) out.unshift({page: 0, layout: 'scene', scene: name, title: '', scale: 1, issues: [['错', `场景 ${name} 的着色器编译失败，用到它的页背景会全黑`]]}); } catch (e) {}
  const pre = document.createElement('pre'); pre.id = 'audit'; pre.textContent = JSON.stringify(out); document.body.append(pre);
  document.title = 'AUDIT-DONE';
}

/* ---------- 启动 ---------- */
async function boot() {
  document.title = D.title || document.title;
  const wrap = document.createElement('div'); wrap.id = 'wrap'; wrap.append(stage); document.body.append(wrap);
  if (MODE === 'presenter') { stage.style.cssText = 'position:absolute;left:-99999px;top:0;width:1920px;height:1080px'; }
  else if (MODE === 'shot') { stage.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px'; }
  else layoutStage();
  for (const el of ELS) deckEl.append(el);
  const load = document.createElement('div'); load.className = 'u-load';
  if (LOGO) {
    const lc = document.createElement('canvas'); lc.width = 480; lc.height = 240; lc.style.cssText = 'width:240px;height:120px'; load.append(lc);
    const t0 = performance.now(); const spin = now => { if (!load.isConnected && MODE === 'show' && t0 + 500 < now) return; LOGO.draw(lc, 'loop', (now - t0) / 1000, '#C9CCD0', 1.7); requestAnimationFrame(spin); };
    requestAnimationFrame(spin);
  } else load.innerHTML = logo('mark') || '';
  if (MODE === 'show') { ui.append(load); document.body.append(ui); }
  try { await Promise.race([Promise.all(['300', '400', '500', '700'].map(w => document.fonts.load(`${w} 40px DeckSans`, '永A1'))), new Promise(r => setTimeout(r, 2500))]); await document.fonts.ready; } catch (e) {}
  await Promise.race([Promise.all($$('img', deckEl).map(im => im.decode ? im.decode().catch(() => {}) : 0)), new Promise(r => setTimeout(r, 3000))]);
  for (let i = 0; i < N; i++) fitSlide(i);
  fitted = true;
  if (MODE === 'audit') { audit(); return; }
  if (MODE === 'presenter') { makeThumbs(); presenter(); return; }
  if (!GL_OK) fallbackBg();
  for (const r of R) for (const m of META) if (m.gl) r.prog(m.scene);
  if (MODE === 'shot' && Q.has('tr')) {
    /* 转场定格：?shot&tr=名字&from=A&to=B&at=0.5，检查转场中间帧用 */
    document.body.classList.add('shot');
    const a = clamp(+Q.get('from') - 1, 0, N - 1), b = clamp(+Q.get('to') - 1, 0, N - 1), at = +(Q.get('at') || .5), T = 6;
    [[0, a], [1, b]].forEach(([k, i]) => {
      const el = ELS[i]; el.classList.add('vis', 'in', 'final'); setBeat(i, META[i].maxBeat, true);
      $$('.cnt', el).forEach(e => e.textContent = fmt(+e.dataset.to, +e.dataset.dec, e.dataset.sep === '1'));
      brandDraw(el, LOGO ? LOGO.DUR.intro : 0);
      if (GL_OK) { attach(R[k], i, 0); if (META[i].gl) R[k].draw(META[i].scene, T, ELS[i]._beat, META[i].light, Math.round(W * Qy), Math.round(H * Qy), META[i].sp); }
    });
    ELS[b].style.zIndex = 2; ELS[a].style.zIndex = 1; cur = b;
    runTransition(Q.get('tr'), ELS[a], ELS[b], 1);
    const an = document.getAnimations();
    const end = Math.max(...an.map(x => x.effect.getComputedTiming().endTime));
    an.forEach(x => { x.pause(); x.currentTime = end * at; });
    requestAnimationFrame(() => requestAnimationFrame(() => { document.title = 'READY'; }));
    return;
  }
  if (MODE === 'shot') {
    document.body.classList.add('shot');
    const i = clamp((+Q.get('shot') || 1) - 1, 0, N - 1), T = +(Q.get('t') || 6);
    const el = ELS[i]; el.classList.add('vis', 'in', 'final'); cur = i; hudSync();
    setBeat(i, Q.has('beat') ? +Q.get('beat') : META[i].maxBeat, true);
    $$('.cnt', el).forEach(e => e.textContent = fmt(+e.dataset.to, +e.dataset.dec, e.dataset.sep === '1'));
    $$('[data-swap].on', el).forEach(e => e.classList.add('go'));
    if (GL_OK && META[i].gl) { attach(R[0], i, 0); for (let f = 0; f < 3; f++) R[0].draw(META[i].scene, T, ELS[i]._beat, META[i].light, Math.round(W * Qy), Math.round(H * Qy), META[i].sp); }
    $$('video', el).forEach(v => { v.removeAttribute('autoplay'); v.currentTime = .5; });
    brandDraw(el, Q.has('lt') ? +Q.get('lt') : (LOGO ? LOGO.DUR.intro : 0));
    requestAnimationFrame(() => requestAnimationFrame(() => { document.title = 'READY'; }));
    return;
  }
  addEventListener('resize', () => { layoutStage(); if (overOn) toggleOverview(true); });
  addEventListener('keydown', onKey);
  stage.addEventListener('click', e => { if (e.target.closest('a,video[controls],button')) return; if (overOn) return; next(); });
  addEventListener('contextmenu', e => { e.preventDefault(); prev(); });
  let tx = 0; addEventListener('touchstart', e => tx = e.touches[0].clientX, {passive: true});
  addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) d < 0 ? next() : prev(); }, {passive: true});
  addEventListener('wheel', (() => { let t = 0; return e => { const n = Date.now(); if (n - t < 700 || Math.abs(e.deltaY) < 30) return; t = n; e.deltaY > 0 ? next() : prev(); }; })(), {passive: true});
  addEventListener('message', e => { const d = e.data; if (!d || d.deck !== 'cmd') return; if (d.cmd === 'next') next(); else if (d.cmd === 'prev') prev(); else if (d.cmd === 'black') toggleBlack(); });
  let idle = 0; addEventListener('mousemove', () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 2500); });
  const h = (location.hash.match(/^#(\d+)(?:\.(\d+))?/) || []);
  const start = h[1] ? clamp(+h[1] - 1, 0, N - 1) : 0;
  load.style.opacity = 0; setTimeout(() => load.remove(), 700);
  go(start, {beat: h[2] ? +h[2] : 0, force: true});
  let last = performance.now(), acc = 0, frames = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (document.hidden) return;
    for (const r of R) {
      if (r.slide < 0 || !r.ok) continue;
      const m = META[r.slide]; if (!m.gl) continue;
      r.beat += (ELS[r.slide]._beat - r.beat) * (1 - Math.exp(-dt * 1.8));
      let sp = m.sp;
      if (r.spT0) { const k = clamp((now - r.spT0) / 1600, 0, 1), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; sp = m.sp.map((v, j) => r.spA[j] + (v - r.spA[j]) * e); if (k >= 1) r.spT0 = 0; }
      r.spNow = sp;
      r.draw(m.scene, (now - r.t0) / 1000 + (+m.s.sceneTime || 0), r.beat, m.light, Math.round(W * Qy), Math.round(H * Qy), sp);
    }
    acc += dt; frames++;
    if (acc > 1.2) { const fps = frames / acc; if (fps < 42 && Qy > .5) Qy = Math.max(.5, Qy - .05); else if (fps > 57 && Qy < 1) Qy = Math.min(1, Qy + .03); acc = 0; frames = 0; }
  };
  requestAnimationFrame(loop);
  setTimeout(makeThumbs, 1500);
  document.body.append(ui);
}
boot();
})();
