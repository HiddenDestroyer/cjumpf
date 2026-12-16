// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
// Paper Ape: PnL share card. Opened in its own tab from the panel's share button.
// The trade numbers arrive in the URL hash; everything else (name, picture, background) is the user's.

const W = 1200;
const H = 800;
const FONT = 'Inter, "Geist Variable", system-ui, sans-serif';
const SOL_PATH = new Path2D('M100.48 69.3817L83.8068 86.8015C83.4444 87.1799 83.0058 87.4816 82.5185 87.6878C82.0312 87.894 81.5055 88.0003 80.9743 88H1.93563C1.55849 88 1.18957 87.8926 0.874202 87.6912C0.558829 87.4897 0.31074 87.2029 0.160416 86.8659C0.0100923 86.529 -0.0359181 86.1566 0.0280382 85.7945C0.0919944 85.4324 0.263131 85.0964 0.520422 84.8278L17.2061 67.408C17.5676 67.0306 18.0047 66.7295 18.4904 66.5234C18.9762 66.3172 19.5002 66.2104 20.0301 66.2095H99.0644C99.4415 66.2095 99.8104 66.3169 100.126 66.5183C100.441 66.7198 100.689 67.0067 100.84 67.3436C100.99 67.6806 101.036 68.0529 100.972 68.415C100.908 68.7771 100.737 69.1131 100.48 69.3817ZM83.8068 34.3032C83.4444 33.9248 83.0058 33.6231 82.5185 33.4169C82.0312 33.2108 81.5055 33.1045 80.9743 33.1048H1.93563C1.55849 33.1048 1.18957 33.2121 0.874202 33.4136C0.558829 33.6151 0.31074 33.9019 0.160416 34.2388C0.0100923 34.5758 -0.0359181 34.9482 0.0280382 35.3103C0.0919944 35.6723 0.263131 36.0083 0.520422 36.277L17.2061 53.6968C17.5676 54.0742 18.0047 54.3752 18.4904 54.5814C18.9762 54.7875 19.5002 54.8944 20.0301 54.8952H99.0644C99.4415 54.8952 99.8104 54.7879 100.126 54.5864C100.441 54.3849 100.689 54.0981 100.84 53.7612C100.99 53.4242 101.036 53.0518 100.972 52.6897C100.908 52.3277 100.737 51.9917 100.48 51.723L83.8068 34.3032ZM1.93563 21.7905H80.9743C81.5055 21.7907 82.0312 21.6845 82.5185 21.4783C83.0058 21.2721 83.4444 20.9704 83.8068 20.592L100.48 3.17219C100.737 2.90357 100.908 2.56758 100.972 2.2055C101.036 1.84342 100.99 1.47103 100.84 1.13408C100.689 0.79713 100.441 0.510296 100.126 0.308823C99.8104 0.107349 99.4415 1.24074e-05 99.0644 0L20.0301 0C19.5002 0.000878397 18.9762 0.107699 18.4904 0.313848C18.0047 0.519998 17.5676 0.821087 17.2061 1.19848L0.524723 18.6183C0.267681 18.8866 0.0966198 19.2223 0.0325185 19.5839C-0.0315829 19.9456 0.0140624 20.3177 0.163856 20.6545C0.31365 20.9913 0.561081 21.2781 0.875804 21.4799C1.19053 21.6817 1.55886 21.7896 1.93563 21.7905Z');
const GREEN = '#2fd99c';
const PINK = '#ec4472';
const MAX_UPLOAD = 60 * 1024 * 1024;

const $ = (id) => document.getElementById(id);
const card = $('card');
const ctx = card.getContext('2d');

// ------------------------------------------------------------------ trade data
let trade;
try {
  trade = JSON.parse(decodeURIComponent(location.hash.slice(1)));
} catch {
  trade = null;
}
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
trade = {
  symbol: String(trade?.symbol || 'TOKEN').slice(0, 14),
  invested: num(trade?.invested),
  position: num(trade?.position),
  solUsd: num(trade?.solUsd),
};
trade.pnl = trade.position - trade.invested;
trade.pct = trade.invested ? (trade.pnl / trade.invested) * 100 : 0;

// 0.0021 -> 0.0₂21, like the panel
function amount(n) {
  const a = Math.abs(n);
  if (a === 0) return '0';
  if (a >= 1e5) return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(a);
  if (a >= 100) return a.toFixed(1).replace(/\.0$/, '');
  if (a >= 1) return String(+a.toFixed(2));
  if (a >= 0.001) return String(+a.toFixed(3));
  const zeros = Math.ceil(-Math.log10(a)) - 1;
  const digits = String(Math.round(a * 10 ** (zeros + 2))).replace(/0+$/, '');
  return `0.0${[...String(zeros)].map((d) => '₀₁₂₃₄₅₆₇₈₉'[d]).join('')}${digits}`;
}

// ------------------------------------------------------------------ saved choices
const prefs = { handle: '', avatar: null, bg: 'neon', unit: 'sol' };
const savePrefs = () => chrome.storage.local.set({ 'share.prefs': prefs });

// The uploaded background is kept in this page's own database, so big videos fit.
function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('paper-ape-share', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function fileStore(mode, fn) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', mode);
    const req = fn(tx.objectStore('files'));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  });
}

// ------------------------------------------------------------------ backgrounds
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function glow(c, x, y, r, color, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('A', alpha));
  g.addColorStop(1, color.replace('A', 0));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}
function stars(c, seed, count, maxR) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    c.globalAlpha = 0.2 + r() * 0.7;
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(r() * W, r() * H, r() * maxR + 0.4, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}

const PRESETS = {
  neon: {
    name: 'Neon',
    draw(c) {
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#06060d'); g.addColorStop(1, '#0d0820');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      glow(c, 880, 260, 520, 'rgba(153,69,255,A)', 0.55);
      glow(c, 1120, 760, 460, 'rgba(25,251,155,A)', 0.35);
      c.save();
      c.globalCompositeOperation = 'lighter';
      const r = rng(7);
      for (let i = 0; i < 14; i++) {
        const x = 560 + r() * 760;
        const lg = c.createLinearGradient(x, 0, x - 380, H);
        const col = r() > 0.5 ? '153,69,255' : '83,111,255';
        lg.addColorStop(0, `rgba(${col},0)`); lg.addColorStop(0.5, `rgba(${col},${0.25 + r() * 0.4})`); lg.addColorStop(1, `rgba(${col},0)`);
        c.strokeStyle = lg; c.lineWidth = 1 + r() * 4;
        c.beginPath(); c.moveTo(x, -20); c.lineTo(x - 380, H + 20); c.stroke();
      }
      c.restore();
      stars(c, 3, 70, 1.4);
    },
  },
  moon: {
    name: 'Moon',
    draw(c) {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#04050c'); g.addColorStop(1, '#0b1026');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      stars(c, 11, 260, 1.6);
      const mx = 900; const my = 330; const mr = 230;
      glow(c, mx, my, mr * 2.1, 'rgba(170,190,255,A)', 0.28);
      const mg = c.createRadialGradient(mx - 70, my - 80, 20, mx, my, mr);
      mg.addColorStop(0, '#f3f1ea'); mg.addColorStop(0.7, '#c9c6bd'); mg.addColorStop(1, '#8f8d88');
      c.fillStyle = mg; c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.fill();
      const r = rng(5);
      c.save(); c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.clip();
      for (let i = 0; i < 16; i++) {
        const a = r() * Math.PI * 2; const d = r() * mr * 0.85; const cr = 8 + r() * 34;
        c.fillStyle = `rgba(110,106,98,${0.25 + r() * 0.3})`;
        c.beginPath(); c.arc(mx + Math.cos(a) * d, my + Math.sin(a) * d, cr, 0, Math.PI * 2); c.fill();
      }
      const sh = c.createLinearGradient(mx - mr, my, mx + mr, my);
      sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)');
      c.fillStyle = sh; c.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
      c.restore();
    },
  },
  chart: {
    name: 'Pump',
    draw(c) {
      c.fillStyle = '#05090a'; c.fillRect(0, 0, W, H);
      glow(c, 1000, 200, 600, 'rgba(25,251,155,A)', 0.22);
      c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1;
      for (let x = 0; x <= W; x += 60) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
      for (let y = 0; y <= H; y += 60) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      const r = rng(21);
      let price = 720;
      for (let i = 0; i < 17; i++) {
        const x = 600 + i * 34;
        const up = ![3, 7, 12].includes(i);
        const move = up ? -(12 + i * 2.6 + r() * 16) : 10 + r() * 22;
        const open = price; const close = Math.max(80, price + move);
        const hi = Math.min(open, close) - 8 - r() * 26; const lo = Math.max(open, close) + 8 + r() * 26;
        const col = up ? GREEN : PINK;
        c.strokeStyle = col; c.lineWidth = 3;
        c.beginPath(); c.moveTo(x + 11, hi); c.lineTo(x + 11, lo); c.stroke();
        c.shadowColor = col; c.shadowBlur = 18;
        c.fillStyle = col; c.fillRect(x, Math.min(open, close), 22, Math.max(4, Math.abs(close - open)));
        c.shadowBlur = 0;
        price = close;
      }
    },
  },
  plane: {
    name: 'Paper plane',
    draw(c) {
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#1d1730'); g.addColorStop(1, '#08090d');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      glow(c, 960, 300, 520, 'rgba(153,69,255,A)', 0.3);
      c.save();
      c.translate(640, 70); c.scale(1.18, 1.18);
      const trail = c.createLinearGradient(-60, 560, 262, 330);
      trail.addColorStop(0, '#9945FF'); trail.addColorStop(1, '#19FB9B');
      c.strokeStyle = trail; c.lineWidth = 16; c.lineCap = 'round'; c.setLineDash([2, 32]);
      c.beginPath(); c.moveTo(-60, 600); c.bezierCurveTo(120, 520, 214, 396, 262, 330); c.stroke();
      c.setLineDash([]);
      const poly = (pts, fill) => { c.fillStyle = fill; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
      poly([[452, 72], [76, 250], [238, 300]], '#ffffff');
      poly([[452, 72], [238, 300], [262, 446]], '#cfd1dc');
      poly([[238, 300], [262, 446], [302, 346]], '#9fa2b4');
      poly([[452, 72], [302, 346], [380, 384]], '#e9eaf1');
      c.restore();
    },
  },
};

// Presets are drawn once into their own canvas and reused every frame.
const presetCache = {};
function presetCanvas(id) {
  if (!presetCache[id]) {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    PRESETS[id].draw(cv.getContext('2d'));
    presetCache[id] = cv;
  }
  return presetCache[id];
}

let custom = null; // { el: <img>|<video>, url, animated, video }

function drawCover(c, el, w, h) {
  const sw = el.videoWidth || el.naturalWidth || el.width;
  const sh = el.videoHeight || el.naturalHeight || el.height;
  if (!sw || !sh) return;
  const s = Math.max(w / sw, h / sh);
  c.drawImage(el, (w - sw * s) / 2, (h - sh * s) / 2, sw * s, sh * s);
}

// ------------------------------------------------------------------ the card
function planeMark(c, x, y, size) {
  c.save();
  c.translate(x, y); c.scale(size / 512, size / 512);
  const poly = (pts, fill) => { c.fillStyle = fill; c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); c.fill(); };
  poly([[452, 72], [76, 250], [238, 300]], '#ffffff');
  poly([[452, 72], [238, 300], [262, 446]], '#cfd1dc');
  poly([[238, 300], [262, 446], [302, 346]], '#9fa2b4');
  poly([[452, 72], [302, 346], [380, 384]], '#e9eaf1');
  c.restore();
}

function solMark(c, x, y, h, fill) {
  c.save();
  c.translate(x, y); c.scale(h / 88, h / 88);
  if (fill) c.fillStyle = fill;
  else {
    const g = c.createLinearGradient(8.5, 90, 89, -3);
    g.addColorStop(0.08, '#9945FF'); g.addColorStop(0.5, '#5497D5'); g.addColorStop(0.97, '#19FB9B');
    c.fillStyle = g;
  }
  c.fill(SOL_PATH);
  c.restore();
}

let avatarImg = null;

function drawCard(c) {
  // background
  if (prefs.bg === 'custom' && custom) {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    drawCover(c, custom.el, W, H);
  } else {
    c.drawImage(presetCanvas(PRESETS[prefs.bg] ? prefs.bg : 'neon'), 0, 0);
  }
  // keep the left side readable on any picture
  const shade = c.createLinearGradient(0, 0, W * 0.66, 0);
  shade.addColorStop(0, 'rgba(4,4,8,.82)'); shade.addColorStop(0.7, 'rgba(4,4,8,.45)'); shade.addColorStop(1, 'rgba(4,4,8,0)');
  c.fillStyle = shade; c.fillRect(0, 0, W, H);

  const usd = prefs.unit === 'usd' && trade.solUsd > 0;
  const money = (n) => (usd ? `$${amount(n * trade.solUsd)}` : amount(n));
  const up = trade.pnl >= 0;
  const tone = up ? GREEN : PINK;

  // header
  planeMark(c, 34, 22, 96);
  c.fillStyle = '#fff';
  c.textBaseline = 'alphabetic';
  c.font = `500 50px ${FONT}`;
  c.textAlign = 'right';
  c.fillText('PAPER APE', W - 46, 96);
  c.textAlign = 'left';

  // ticker
  c.font = `500 70px ${FONT}`;
  c.fillText(trade.symbol, 46, 222);

  // PnL box
  const value = `${up ? '+' : '-'}${money(Math.abs(trade.pnl))}`;
  c.font = `800 92px ${FONT}`;
  const textW = c.measureText(value).width;
  const boxW = Math.max(555, (usd ? 70 : 150) + textW + 40);
  c.fillStyle = tone;
  c.fillRect(46, 244, boxW, 112);
  let tx = 74;
  if (!usd) { solMark(c, tx, 272, 54, '#0b0b10'); tx += 82; }
  c.fillStyle = '#0b0b10';
  c.fillText(value, tx, 334);

  // rows
  const rows = [
    ['PNL', `${up ? '+' : ''}${trade.pct.toFixed(2)}%`, tone, false],
    ['Invested', money(trade.invested), '#fff', !usd],
    ['Position', money(trade.position), '#fff', !usd],
  ];
  rows.forEach(([label, val, color, sol], i) => {
    const y = 438 + i * 58;
    c.font = `400 38px ${FONT}`;
    c.fillStyle = '#ececf2';
    c.textAlign = 'left';
    c.fillText(label, 74, y);
    c.fillStyle = color;
    c.textAlign = 'right';
    c.fillText(val, 552, y);
    if (sol) {
      const vw = c.measureText(val).width;
      solMark(c, 552 - vw - 40, y - 26, 26);
    }
  });
  c.textAlign = 'left';

  // name + picture
  let nx = 46;
  if (avatarImg) {
    c.save();
    c.beginPath(); c.roundRect(46, 622, 92, 92, 16); c.clip();
    c.translate(46, 622); drawCover(c, avatarImg, 92, 92);
    c.restore();
    nx = 158;
  }
  if (prefs.handle) {
    c.fillStyle = '#fff';
    c.font = `500 66px ${FONT}`;
    c.fillText(prefs.handle, nx, 692);
  }

  // footer: always says it's a paper trade
  c.font = `400 26px ${FONT}`;
  c.fillStyle = 'rgba(236,236,242,.85)';
  planeMark(c, 44, 738, 34);
  c.fillText('Paper Ape  ·  Paper trade, no real SOL', 84, 765);
}

function frame() {
  drawCard(ctx);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ picker
const bgs = $('bgs');
function tile(id, label, content) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'bg';
  b.dataset.id = id;
  const span = document.createElement('span');
  span.textContent = label;
  b.append(content, span);
  b.onclick = () => pick(id);
  return b;
}
function pick(id) {
  if (id === 'custom' && !custom) { $('bgFile').click(); return; }
  prefs.bg = id;
  savePrefs();
  for (const t of bgs.querySelectorAll('.bg')) t.classList.toggle('on', t.dataset.id === id);
  updateButtons();
}
function buildPicker() {
  const tiles = Object.entries(PRESETS).map(([id, p]) => {
    const cv = document.createElement('canvas');
    cv.width = 240; cv.height = 160;
    cv.getContext('2d').drawImage(presetCanvas(id), 0, 0, 240, 160);
    return tile(id, p.name, cv);
  });
  if (custom) tiles.push(tile('custom', 'Your upload', custom.el));
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'bg add';
  add.textContent = custom ? 'Change upload\n(png, jpg, gif, mp4)' : '+ Upload your own\n(png, jpg, gif, mp4)';
  add.style.whiteSpace = 'pre-line';
  add.onclick = () => $('bgFile').click();
  tiles.push(add);
  bgs.replaceChildren(...tiles);
  for (const t of bgs.querySelectorAll('.bg')) t.classList.toggle('on', t.dataset.id === prefs.bg);
}

// Loads a File/Blob as something the card can draw. GIFs and videos keep playing because their
// element stays on the page (as the picker tile), so each frame draws the current picture.
function loadMedia(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    if (blob.type.startsWith('video/')) {
      const v = document.createElement('video');
      Object.assign(v, { src: url, muted: true, loop: true, autoplay: true, playsInline: true });
      v.onloadeddata = () => { v.play().catch(() => {}); resolve({ el: v, url, animated: true, video: true }); };
      v.onerror = () => reject(new Error('Could not play that video'));
    } else {
      const img = new Image();
      img.onload = () => resolve({ el: img, url, animated: blob.type === 'image/gif', video: false });
      img.onerror = () => reject(new Error('Could not open that image'));
      img.src = url;
    }
  });
}

$('bgFile').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!/^(image\/(png|jpeg|gif|webp)|video\/(mp4|webm))$/.test(file.type)) return say('Use a png, jpg, gif, webp, mp4 or webm file', 'err');
  if (file.size > MAX_UPLOAD) return say('That file is over 60 MB', 'err');
  try {
    const media = await loadMedia(file);
    if (custom) URL.revokeObjectURL(custom.url);
    custom = media;
    await fileStore('readwrite', (s) => s.put(file, 'bg')).catch(() => {});
    buildPicker();
    pick('custom');
    say('');
  } catch (err) {
    say(err.message, 'err');
  }
};

// ------------------------------------------------------------------ profile
const handle = $('handle');
handle.oninput = () => {
  const v = handle.value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24);
  prefs.handle = v && !v.startsWith('@') ? `@${v}` : v;
  savePrefs();
};
$('avatarBtn').onclick = () => $('avatarFile').click();
$('avatarClear').onclick = () => { prefs.avatar = null; avatarImg = null; savePrefs(); };
$('avatarFile').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const { el, url } = await loadMedia(file);
    // shrink to a small square so it fits in settings storage
    const cv = document.createElement('canvas');
    cv.width = 192; cv.height = 192;
    drawCover(cv.getContext('2d'), el, 192, 192);
    URL.revokeObjectURL(url);
    prefs.avatar = cv.toDataURL('image/jpeg', 0.88);
    avatarImg = await loadImage(prefs.avatar);
    savePrefs();
  } catch (err) {
    say(err.message, 'err');
  }
};
const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

for (const b of $('unit').querySelectorAll('button')) {
  b.onclick = () => {
    prefs.unit = b.dataset.unit;
    savePrefs();
    for (const x of $('unit').querySelectorAll('button')) x.classList.toggle('on', x === b);
  };
}

// ------------------------------------------------------------------ export
function say(text, kind = '') {
  $('msg').textContent = text;
  $('msg').className = `msg ${kind}`;
}
const animated = () => prefs.bg === 'custom' && custom?.animated;
const fileName = (ext) => `paper-ape-${trade.symbol.replace(/[^\w-]+/g, '') || 'pnl'}.${ext}`;

function updateButtons() {
  $('download').textContent = animated() ? 'Download video' : 'Download';
  $('copy').disabled = animated();
  $('copy').title = animated() ? 'Videos can\'t be copied; download instead' : '';
}

function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

const pngBlob = () => new Promise((resolve) => card.toBlob(resolve, 'image/png'));

async function recordVideo() {
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const type = types.find((t) => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error('This browser can\'t record video');
  const seconds = custom.video && Number.isFinite(custom.el.duration) ? Math.min(Math.max(custom.el.duration, 2), 15) : 6;
  if (custom.video) { custom.el.currentTime = 0; await custom.el.play().catch(() => {}); }
  const rec = new MediaRecorder(card.captureStream(30), { mimeType: type, videoBitsPerSecond: 8e6 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((resolve) => { rec.onstop = resolve; });
  rec.start(250);
  for (let left = seconds; left > 0; left -= 1) {
    say(`Recording… ${Math.ceil(left)}s`);
    await new Promise((r) => setTimeout(r, Math.min(1, left) * 1000));
  }
  rec.stop();
  await done;
  return { blob: new Blob(chunks, { type: type.split(';')[0] }), ext: type.startsWith('video/mp4') ? 'mp4' : 'webm' };
}

$('download').onclick = async () => {
  const btn = $('download');
  btn.disabled = true;
  try {
    if (animated()) {
      const { blob, ext } = await recordVideo();
      save(blob, fileName(ext));
      say(`Saved ${ext.toUpperCase()} video`);
    } else {
      save(await pngBlob(), fileName('png'));
      say('Saved PNG');
    }
  } catch (err) {
    say(err.message, 'err');
  } finally {
    btn.disabled = false;
  }
};

$('copy').onclick = async () => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]);
    say('Copied. Paste it into X or Discord');
  } catch {
    say('Your browser blocked copying. Use Download instead', 'err');
  }
};

// ------------------------------------------------------------------ start
(async () => {
  const saved = (await chrome.storage.local.get('share.prefs'))['share.prefs'];
  Object.assign(prefs, saved || {});
  handle.value = prefs.handle;
  for (const x of $('unit').querySelectorAll('button')) x.classList.toggle('on', x.dataset.unit === prefs.unit);
  if (prefs.avatar) avatarImg = await loadImage(prefs.avatar).catch(() => null);
  // Show the card straight away; the saved upload (if any) joins when it has loaded.
  const wantCustom = prefs.bg === 'custom';
  if (wantCustom) prefs.bg = 'neon';
  buildPicker();
  updateButtons();
  frame();
  const blob = await fileStore('readonly', (s) => s.get('bg')).catch(() => null);
  if (!blob) return;
  custom = await loadMedia(blob).catch(() => null);
  if (!custom) return;
  buildPicker();
  if (wantCustom) pick('custom');
})();
