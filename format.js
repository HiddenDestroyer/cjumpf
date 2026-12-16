// Number formatting + messaging, shared by the panel and the popup.

const SUBSCRIPT = '₀₁₂₃₄₅₆₇₈₉';
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

const fmt = {
  // 0.00000123 -> 0.0₅123, the way Axiom shows tiny prices
  price(n) {
    if (!Number.isFinite(n)) return '—';
    if (n >= 1) return n.toLocaleString('en', { maximumFractionDigits: 4 });
    if (n <= 0) return '0';
    const zeros = Math.floor(-Math.log10(n));
    if (zeros < 4) return n.toPrecision(4);
    const digits = Math.round(n * 10 ** (zeros + 3)).toString();
    return `0.0${[...String(zeros)].map((d) => SUBSCRIPT[d]).join('')}${digits}`;
  },
  sol: (n) => (Number.isFinite(n) ? n.toLocaleString('en', { maximumFractionDigits: Math.abs(n) < 1 ? 4 : 3 }) : '—'),
  usd(n, signed = false) {
    if (!Number.isFinite(n)) return '—';
    const sign = n < 0 ? '-' : signed ? '+' : '';
    const a = Math.abs(n);
    return `${sign}$${a >= 1000 ? compact.format(a) : a.toFixed(2)}`;
  },
  compact: (n) => (Number.isFinite(n) ? compact.format(n) : '—'),
  pct: (n) => (Number.isFinite(n) ? `${n >= 0 ? '+' : ''}${n.toFixed(1)}%` : '—'),
  signed: (n) => (Number.isFinite(n) ? `${n >= 0 ? '+' : ''}${fmt.sol(n)}` : '—'),
  tone: (n) => (n > 0 ? 'up' : n < 0 ? 'down' : ''),
};

// Never wait forever on the background worker, or the UI stays locked.
async function ask(type, payload = {}) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('No response, try again')), 20000);
  });
  const res = await Promise.race([chrome.runtime.sendMessage({ type, ...payload }), timeout])
    .finally(() => clearTimeout(timer));
  if (!res?.ok) throw new Error(res?.error || 'Extension not responding. Try reloading the page');
  return res.data;
}

// The saved state is { settings, active, wallets }. The panel and popup work on the active
// wallet, flattened together with the shared settings and a short list of all wallets.
function walletView(state) {
  const wallets = Object.values(state?.wallets || {});
  if (!wallets.length) return null;
  const w = state.wallets[state.active] || wallets[0];
  return {
    ...w,
    settings: state.settings,
    wallets: wallets.map(({ id, name, balance }) => ({ id, name, balance })),
  };
}

// Lifetime numbers for one coin in a wallet, the way Axiom shows them.
// Position = SOL already taken out + what's still held, so PnL = position − bought.
function coinStats(view, mint, q) {
  const pos = view?.positions[mint];
  let bought = 0;
  let sold = 0;
  let entrySol = 0;
  let entryMc = 0;
  for (const t of view?.trades || []) {
    if (t.mint !== mint) continue;
    if (t.side === 'buy') {
      bought += t.sol;
      if (pos && t.time >= pos.openedAt) { entrySol += t.sol; entryMc += t.sol * t.mcUsd; }
    } else sold += t.sol;
  }
  const holding = pos && q ? pos.tokens * q.priceSol : 0;
  const pnl = sold + holding - bought;
  return {
    bought, sold, holding, pnl, pos,
    pct: bought ? (pnl / bought) * 100 : 0,
    avgEntryMc: entrySol ? entryMc / entrySol : 0,
  };
}

// Human labels for automatic trades.
const VIA = { tp: 'TP', sl: 'SL', limit: 'LIMIT' };
