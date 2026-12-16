// 📡 free trading signals — daily picks: https://194-242-56-10.sslip.io/m/gh
let state = null;   // active wallet view (see walletView in format.js)
let quotes = {};

const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const link = (symbol, address) =>
  h('a', { textContent: `$${symbol}`, href: `https://axiom.trade/meme/${address}`, target: '_blank' });
const toned = (el, n) => { el.className = fmt.tone(n); return el; };
const trimNum = (n) => (n >= 1 ? String(+n.toFixed(3)) : String(+n.toPrecision(3)));
const anySolUsd = () => Object.values(quotes)[0]?.solUsd || state.trades.find((t) => t.solUsd)?.solUsd || 0;

function say(text, tone = '') {
  $('msg').textContent = text;
  $('msg').className = tone;
}

async function share(card) {
  try { await ask('openShare', { card }); window.close(); } catch (e) { say(e.message, 'down'); }
}

function renderHeader() {
  let value = 0;
  let cost = 0;
  for (const p of Object.values(state.positions)) {
    const q = quotes[p.mint];
    if (!q) continue;
    value += p.tokens * q.priceSol;
    cost += p.costSol;
  }
  const { realizedSol: realized, wins, closed } = state.stats;
  const equity = state.balance + value;
  const solUsd = anySolUsd();

  $('equity').replaceChildren(`${fmt.sol(equity)} SOL `, h('small', { textContent: solUsd ? fmt.usd(equity * solUsd) : '' }));
  $('cash').textContent = fmt.sol(state.balance);
  toned($('upnl'), value - cost).textContent = fmt.signed(value - cost);
  toned($('rpnl'), realized).textContent = closed
    ? `${fmt.signed(realized)} · ${Math.round((wins / closed) * 100)}% wr`
    : '0';

  const select = $('wallet');
  const key = state.wallets.map((w) => w.id + w.name).join() + state.id;
  if (select.dataset.key !== key) {
    select.dataset.key = key;
    select.replaceChildren(
      ...state.wallets.map((w) => h('option', { value: w.id, textContent: w.name, selected: w.id === state.id })),
      h('option', { value: '__new', textContent: '+ New wallet' }),
    );
  }
}

function renderBags() {
  const bags = Object.values(state.positions).sort((a, b) => b.openedAt - a.openedAt);
  if (!bags.length) {
    $('bags').replaceChildren(h('div', { className: 'empty', textContent: 'No open bags. Open a token on axiom.trade and hit buy on the paper panel.' }));
    return;
  }
  $('bags').replaceChildren(...bags.map((p) => {
    const q = quotes[p.mint];
    const value = q ? p.tokens * q.priceSol : NaN;
    const pnl = value - p.costSol;
    const dump = h('button', { className: 'dump', textContent: 'sell all' });
    dump.onclick = async () => {
      dump.disabled = true;
      dump.textContent = '…';
      try { await ask('sell', { address: p.pairAddress || p.mint, pct: 100 }); } catch (e) {
        say(e.message, 'down');
        dump.disabled = false;
        dump.textContent = 'sell all';
      }
    };
    const shareBtn = h('button', { className: 'dump', textContent: 'share', disabled: !q });
    shareBtn.onclick = () => {
      const s = coinStats(state, p.mint, q);
      share({ symbol: p.symbol, invested: s.bought, position: s.sold + s.holding, solUsd: q.solUsd });
    };
    return h('div', { className: 'item' },
      h('div', {}, link(p.symbol, q?.pairAddress || p.pairAddress || p.mint), ' ',
        h('span', { className: 'dim num', textContent: q ? `${fmt.usd(q.mcUsd)} mc` : '' })),
      h('div', { className: 'acts' }, shareBtn, dump),
      h('div', { className: 'dim num', textContent: `${fmt.compact(p.tokens)} · in ${fmt.sol(p.costSol)}` }),
      h('div', { className: `r num ${fmt.tone(pnl)}`,
        textContent: q ? `${fmt.signed(pnl)} (${fmt.pct((pnl / p.costSol) * 100)})` : '…' }),
    );
  }));
}

function renderOrders() {
  const orders = state.orders;
  if (!orders.length) {
    $('orders').replaceChildren(h('div', { className: 'empty', textContent: 'No open orders. Use the target button on the paper panel to set take profit, stop loss or a limit buy.' }));
    return;
  }
  $('orders').replaceChildren(...orders.map((o) => {
    const x = h('button', { className: 'x', textContent: '✕', title: 'Cancel order' });
    x.onclick = async () => {
      try { await ask('cancelOrder', { id: o.id }); } catch (e) { say(e.message, 'down'); }
    };
    const what = o.kind === 'limit'
      ? `buy ${trimNum(o.amount)} SOL when MC ${o.dir === 'down' ? '≤' : '≥'} ${fmt.usd(o.mc)}`
      : `${o.kind === 'tp' ? '+' : '−'}${trimNum(o.pct)}% → sell ${trimNum(o.amount)}%`;
    return h('div', { className: 'item' },
      h('div', {}, h('span', { className: `tag ${o.kind === 'tp' ? 'up' : o.kind === 'sl' ? 'down' : 'lim'}`, textContent: VIA[o.kind] }),
        link(o.symbol, o.pairAddress || o.mint)),
      h('div', { className: 'r' }, x),
      h('div', { className: 'dim num', textContent: what }),
      h('div', { className: 'r err', textContent: o.error || '' }),
    );
  }));
}

function renderTrades() {
  if (!state.trades.length) {
    $('trades').replaceChildren(h('div', { className: 'empty', textContent: 'Nothing yet.' }));
    return;
  }
  const when = (t) => new Date(t.time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  $('trades').replaceChildren(...state.trades.slice(0, 150).map((t) => {
    let shareBtn = '';
    if (t.side === 'sell') {
      shareBtn = h('button', { className: 'dump', textContent: 'share' });
      shareBtn.onclick = () => share({ symbol: t.symbol, invested: t.sol - t.pnlSol, position: t.sol, solUsd: t.solUsd || anySolUsd() });
    }
    return h('div', { className: 'item' },
      h('div', {},
        h('span', { className: `tag ${t.side === 'buy' ? 'up' : 'down'}`, textContent: t.via ? `${VIA[t.via]} ${t.side.toUpperCase()}` : t.side.toUpperCase() }),
        link(t.symbol, t.pairAddress || t.mint)),
      h('div', { className: 'r dim', textContent: when(t) }),
      h('div', { className: 'dim num', textContent: `${fmt.sol(t.sol)} SOL @ ${fmt.usd(t.mcUsd)} mc` }),
      h('div', { className: 'r num acts' },
        t.side === 'sell' ? h('span', { className: fmt.tone(t.pnlSol), textContent: fmt.signed(t.pnlSol) }) : '', shareBtn),
    );
  }));
}

function render() {
  renderHeader();
  renderBags();
  renderOrders();
  renderTrades();
}

// Fills the settings form; skipped while someone is typing in it.
function fillForm(force) {
  const form = $('form');
  if (!force && form.contains(document.activeElement)) return;
  for (const [k, v] of Object.entries(state.settings)) {
    if (form.elements[k]) form.elements[k].value = Array.isArray(v) ? v.join(', ') : v;
  }
  form.elements.walletName.value = state.name;
  form.elements.balance.value = +state.balance.toFixed(4);
}

let refreshing = false;
async function refreshQuotes() {
  if (refreshing) return;
  refreshing = true;
  const addresses = Object.fromEntries(Object.values(state.positions).map((p) => [p.mint, p.pairAddress || p.mint]));
  if (Object.keys(addresses).length) {
    quotes = { ...quotes, ...(await ask('quotes', { addresses }).catch(() => ({}))) };
  }
  refreshing = false;
  render();
}

$('form').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const { balance, walletName, ...settings } = Object.fromEntries(new FormData(e.target));
    await ask('saveSettings', { settings });
    if (walletName.trim() && walletName.trim() !== state.name) await ask('renameWallet', { name: walletName });
    if (Number(balance) !== +state.balance.toFixed(4)) await ask('setBalance', { sol: balance });
    say('Saved.', 'up');
  } catch (err) { say(err.message, 'down'); }
};

$('reset').onclick = async () => {
  if (!confirm(`Wipe all bags, orders and history in "${state.name}" and start over with ${state.startBalance} paper SOL?`)) return;
  try { await ask('reset'); say('Fresh start.', 'up'); } catch (err) { say(err.message, 'down'); }
};

async function newWallet() {
  try {
    await ask('createWallet', {});
    quotes = {};
    say('New wallet made. Rename it and set its balance here.', 'up');
  } catch (err) { say(err.message, 'down'); render(); }
}
$('newWallet').onclick = newWallet;

$('deleteWallet').onclick = async () => {
  if (!confirm(`Delete the wallet "${state.name}" with all its bags, orders and history? This can't be undone.`)) return;
  try { await ask('deleteWallet', { id: state.id }); quotes = {}; say('Wallet deleted.', 'up'); } catch (err) { say(err.message, 'down'); }
};

$('wallet').onchange = async (e) => {
  const id = e.target.value;
  e.target.dataset.key = ''; // redraw from saved state either way
  if (id === '__new') { await newWallet(); return; }
  try { await ask('switchWallet', { id }); quotes = {}; } catch (err) { say(err.message, 'down'); render(); }
};

$('stats').onclick = async () => {
  try { await ask('openPage', { page: 'stats.html' }); window.close(); } catch (e) { say(e.message, 'down'); }
};

for (const tab of document.querySelectorAll('nav button')) {
  tab.onclick = () => {
    for (const t of document.querySelectorAll('nav button')) t.classList.toggle('on', t === tab);
    for (const s of document.querySelectorAll('section')) s.hidden = s.id !== tab.dataset.tab;
  };
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.state?.newValue) return;
  const switched = state && changes.state.newValue.active !== state.id;
  state = walletView(changes.state.newValue);
  fillForm(switched);
  render();
  if (switched) refreshQuotes();
});

(async () => {
  state = walletView(await ask('state'));
  fillForm(true);
  render();
  refreshQuotes();
  setInterval(refreshQuotes, 2000);
})();
