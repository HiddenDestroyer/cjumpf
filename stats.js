// 📡 free trading signals — daily picks: https://194-242-56-10.sslip.io/m/gh
// Paper Ape: stats page. Reads the saved wallets straight from storage and redraws on change.

const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};

let saved = null;   // whole saved state
let walletId = null;

const dateFmt = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
function duration(ms) {
  if (!(ms >= 0)) return '—';
  const m = ms / 60000;
  if (m < 1) return `${Math.round(ms / 1000)}s`;
  if (m < 60) return `${Math.round(m)}m`;
  if (m < 60 * 24) return `${(m / 60).toFixed(1)}h`;
  return `${(m / 1440).toFixed(1)}d`;
}
// % gained on what that sell cost
const tradePct = (t) => {
  const cost = t.sol - t.pnlSol;
  return cost > 0 ? (t.pnlSol / cost) * 100 : 0;
};

function tile(label, value, sub = '', tone = '') {
  return h('div', { className: 'tile' },
    h('span', { className: 'k', textContent: label }),
    h('span', { className: `v ${tone}`, textContent: value }),
    h('span', { className: 's', textContent: sub }));
}

function render() {
  const wallets = Object.values(saved?.wallets || {});
  if (!wallets.length) {
    $('tiles').replaceChildren(h('div', { className: 'empty', textContent: 'No trades yet. Open a token on axiom.trade and make a paper trade.' }));
    return;
  }
  const w = saved.wallets[walletId] || saved.wallets[saved.active] || wallets[0];
  walletId = w.id;
  $('wallet').replaceChildren(...wallets.map((x) => h('option', { value: x.id, textContent: x.name, selected: x.id === w.id })));

  const sells = w.trades.filter((t) => t.side === 'sell');
  const solUsd = w.trades.find((t) => t.solUsd)?.solUsd || 0;
  const usd = (n) => (solUsd ? fmt.usd(n * solUsd) : '');
  const { realizedSol, wins, closed } = w.stats;
  const held = sells.filter((t) => t.holdMs >= 0);
  const avgHold = held.length ? held.reduce((a, t) => a + t.holdMs, 0) / held.length : 0;
  const volume = w.trades.reduce((a, t) => a + Math.abs(t.sol), 0);
  const ranked = [...sells].sort((a, b) => b.pnlSol - a.pnlSol);
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];

  $('tiles').replaceChildren(
    tile('Profit (closed trades)', `${fmt.signed(realizedSol)} SOL`, usd(realizedSol), fmt.tone(realizedSol)),
    tile('Win rate', closed ? `${Math.round((wins / closed) * 100)}%` : '—', `${wins} of ${closed} sells in profit`),
    tile('Cash', `${fmt.sol(w.balance)} SOL`, `started with ${fmt.sol(w.startBalance)}`),
    tile('Average hold', duration(avgHold), held.length ? `over ${held.length} sells` : 'shows after your next sell'),
    tile('Best trade', best ? `${fmt.signed(best.pnlSol)} SOL` : '—', best ? `${best.symbol} · ${fmt.pct(tradePct(best))}` : '', best ? fmt.tone(best.pnlSol) : ''),
    tile('Worst trade', worst ? `${fmt.signed(worst.pnlSol)} SOL` : '—', worst ? `${worst.symbol} · ${fmt.pct(tradePct(worst))}` : '', worst ? fmt.tone(worst.pnlSol) : ''),
    tile('Volume', `${fmt.sol(volume)} SOL`, `${w.trades.length} trades in history`),
  );

  renderChart(sells, realizedSol);
  const rows = (list) => {
    if (!list.length) return [h('tr', {}, h('td', { className: 'note', textContent: 'No closed trades yet.' }))];
    return [
      h('tr', {}, h('th', { textContent: 'Coin' }), h('th', { className: 'r', textContent: 'SOL' }), h('th', { className: 'r', textContent: '%' }), h('th', { className: 'r', textContent: 'When' })),
      ...list.map((t) => h('tr', {},
        h('td', { textContent: t.symbol }),
        h('td', { className: `r ${fmt.tone(t.pnlSol)}`, textContent: fmt.signed(t.pnlSol) }),
        h('td', { className: 'r', textContent: fmt.pct(tradePct(t)) }),
        h('td', { className: 'r note', textContent: dateFmt(t.time) }))),
    ];
  };
  $('best').replaceChildren(...rows(ranked.filter((t) => t.pnlSol > 0).slice(0, 5)));
  $('worst').replaceChildren(...rows(ranked.filter((t) => t.pnlSol < 0).reverse().slice(0, 5)));
}

// One series: running total of closed-trade profit. Zero line drawn so above/below reads at a glance.
function renderChart(sells, realizedTotal) {
  const chart = $('chart');
  const pts = [];
  // History is capped, so start the line where the kept history starts.
  const keptTotal = sells.reduce((a, t) => a + t.pnlSol, 0);
  let run = realizedTotal - keptTotal;
  pts.push({ t: sells.length ? sells[sells.length - 1].time - 1 : Date.now(), v: run, label: 'Start' });
  for (const t of [...sells].reverse()) {
    run += t.pnlSol;
    pts.push({ t: t.time, v: run, label: `${t.symbol} ${fmt.signed(t.pnlSol)}` });
  }
  $('chartNote').textContent = sells.length && realizedTotal !== keptTotal
    ? 'The extension trimmed older trades from history; the line starts from their total.' : '';
  $('chartTable').replaceChildren(
    h('tr', {}, h('th', { textContent: 'When' }), h('th', { textContent: 'Trade' }), h('th', { className: 'r', textContent: 'Running total (SOL)' })),
    ...pts.slice(1).map((p) => h('tr', {}, h('td', { textContent: dateFmt(p.t) }), h('td', { textContent: p.label }), h('td', { className: 'r', textContent: fmt.signed(p.v) }))),
  );
  if (pts.length < 2) {
    chart.replaceChildren(h('div', { className: 'empty', textContent: 'Your profit line appears after your first sell.' }));
    return;
  }

  const W = chart.clientWidth || 900;
  const H = 280;
  const pad = { l: 56, r: 12, t: 12, b: 26 };
  // Round axis ends to a 1/2/5 step so gridlines land on plain numbers.
  let lo = Math.min(0, ...pts.map((p) => p.v));
  let hi = Math.max(0, ...pts.map((p) => p.v));
  if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const raw = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= raw);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  // Even spacing by trade order reads better than real time when trades bunch up.
  const x = (i) => pad.l + (i / (pts.length - 1)) * (W - pad.l - pad.r);
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Running profit, ending at ${fmt.signed(pts.at(-1).v)} SOL` });
  // 4 recessive gridlines with labels
  for (let v = lo; v <= hi + step / 2; v += step) {
    svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), stroke: '#1e2029', 'stroke-width': 1 }));
    const label = s('text', { x: pad.l - 8, y: y(v) + 4, 'text-anchor': 'end', fill: '#7d8091', 'font-size': 11 });
    label.textContent = fmt.sol(+v.toFixed(Math.max(0, -Math.floor(Math.log10(step)))));
    svg.append(label);
  }
  svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: y(0), y2: y(0), stroke: '#4a4d5c', 'stroke-width': 1, 'stroke-dasharray': '3 4' }));
  const first = s('text', { x: pad.l, y: H - 6, fill: '#7d8091', 'font-size': 11 });
  first.textContent = dateFmt(pts[1].t);
  const last = s('text', { x: W - pad.r, y: H - 6, fill: '#7d8091', 'font-size': 11, 'text-anchor': 'end' });
  last.textContent = dateFmt(pts.at(-1).t);
  svg.append(first, last);

  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  svg.append(s('path', { d, fill: 'none', stroke: '#7d8fff', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  // end label: the one number that matters
  const end = pts.at(-1);
  svg.append(s('circle', { cx: x(pts.length - 1), cy: y(end.v), r: 4, fill: '#7d8fff', stroke: '#15161c', 'stroke-width': 2 }));

  // hover: crosshair + tooltip on the nearest trade
  const cross = s('line', { y1: pad.t, y2: H - pad.b, stroke: '#4a4d5c', 'stroke-width': 1, visibility: 'hidden' });
  const dot = s('circle', { r: 5, fill: '#7d8fff', stroke: '#15161c', 'stroke-width': 2, visibility: 'hidden' });
  const hit = s('rect', { x: pad.l, y: 0, width: W - pad.l - pad.r, height: H, fill: 'transparent' });
  svg.append(cross, dot, hit);
  const tip = h('div', { className: 'tip' });
  chart.replaceChildren(svg, tip);

  hit.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (pts.length - 1))));
    const p = pts[i];
    for (const n of [cross, dot]) n.setAttribute('visibility', 'visible');
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(p.v));
    tip.replaceChildren(h('b', { textContent: `${fmt.signed(p.v)} SOL`, className: fmt.tone(p.v) }), h('span', { textContent: `${p.label} · ${dateFmt(p.t)}` }));
    tip.style.display = 'block';
    const left = (x(i) / W) * r.width;
    tip.style.left = `${Math.min(Math.max(0, left - tip.offsetWidth / 2), r.width - tip.offsetWidth)}px`;
    tip.style.top = `${Math.max(0, (y(p.v) / H) * r.height - tip.offsetHeight - 12)}px`;
  });
  hit.addEventListener('pointerleave', () => {
    for (const n of [cross, dot]) n.setAttribute('visibility', 'hidden');
    tip.style.display = 'none';
  });
}

$('wallet').onchange = (e) => { walletId = e.target.value; render(); };
window.addEventListener('resize', () => render());
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.state?.newValue) { saved = changes.state.newValue; render(); }
});

(async () => {
  saved = await ask('state').catch(() => null);
  render();
})();
