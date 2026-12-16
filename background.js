// 📡 free trading signals — daily picks: https://194-242-56-10.sslip.io/m/gh
// Paper Ape: background worker.
// Holds the fake account and prices tokens straight from Solana. Nothing here can
// sign a transaction or see a wallet: every "trade" is just numbers in storage.local.

// The official api.mainnet-beta endpoint rejects browser/extension origins, so use PublicNode.
const DEFAULT_RPC = 'https://solana-rpc.publicnode.com';
const DEX = 'https://api.dexscreener.com';
const WSOL = 'So11111111111111111111111111111111111111112';
const PUMP_CURVE = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const PUMP_AMM = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_TRADES = 1000;   // per wallet; lifetime totals live in wallet.stats. Keeps 10 wallets well under Chrome's 10 MB storage limit
const MAX_WALLETS = 10;
const MAX_ORDERS = 50;    // open orders per wallet

// Shared by every wallet. Balances, bags, history and orders live in each wallet.
const DEFAULT_SETTINGS = {
  feePct: 1,          // Axiom-ish platform fee
  slippagePct: 0.5,   // on top of real price impact
  priorityFee: 0.001,
  // Three preset sets, like Axiom's P1/P2/P3. Edited from the trade widget's pencil.
  presets: [
    { buy: [0.1, 0.5, 1, 2], sell: [10, 25, 50, 100] },
    { buy: [0.05, 0.25, 0.5, 1], sell: [10, 25, 50, 100] },
    { buy: [1, 2, 5, 10], sell: [25, 50, 75, 100] },
  ],
  presetIndex: 0,
  rpcUrl: '',         // empty = public Solana RPC
};

// ---------------------------------------------------------------- network

// Every request gets a deadline. A hung request used to freeze the trade box for good.
async function getJson(url, init) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  } catch (e) {
    throw new Error(e.name === 'TimeoutError' ? 'Price server timed out, try again' : 'Network error, check your connection');
  }
  if (res.status === 429) throw new Error('Rate limited. Add your own RPC in settings.');
  if (!res.ok) throw new Error(`Network error (${res.status})`);
  return res.json();
}

let rpcUrl = null;
async function rpc(method, params) {
  rpcUrl ??= (await load()).settings.rpcUrl || DEFAULT_RPC;
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });
  const json = await getJson(rpcUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  if (json.error) throw new Error(`RPC: ${json.error.message}`);
  return json.result;
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes) {
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let out = '';
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) { if (b) break; out = '1' + out; }
  return out;
}

const decode = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const u64 = (bytes, offset) => Number(new DataView(bytes.buffer).getBigUint64(offset, true));
const pubkey = (bytes, offset) => base58(bytes.subarray(offset, offset + 32));

async function getAccounts(addresses) {
  const { value } = await rpc('getMultipleAccounts', [addresses, { encoding: 'base64' }]);
  return value.map((v) => v && { owner: v.owner, data: decode(v.data[0]) });
}

const mostLiquid = (pairs, skip) =>
  (pairs || [])
    .filter((p) => p.chainId === 'solana' && Number(p.priceUsd) > 0 && p.pairAddress !== skip)
    .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];

const dexPair = async (address) => {
  const json = await getJson(`${DEX}/latest/dex/pairs/solana/${address}`);
  return json.pairs?.[0] || json.pair || null;
};

let sol = { usd: 0, at: 0 };
async function solUsd() {
  if (Date.now() - sol.at > 30000) {
    const pair = mostLiquid(await getJson(`${DEX}/tokens/v1/solana/${WSOL}`));
    if (pair) sol = { usd: Number(pair.priceUsd), at: Date.now() };
  }
  if (!sol.usd) throw new Error('Could not get the SOL price');
  return sol.usd;
}

// ---------------------------------------------------------------- markets
// A market knows how to read its own live reserves. pump.fun curves and PumpSwap
// pools are read on-chain every tick; anything else falls back to DexScreener,
// which lags by up to a minute and is flagged as "delayed" in the UI.

const markets = new Map();
const shortMint = (mint) => `${mint.slice(0, 4)}…${mint.slice(-4)}`;

// Only needed for tokens DexScreener hasn't indexed yet (usually just the first few seconds).
// Free PublicNode refuses this call, so it only helps people with their own RPC.
async function curveMint(curve) {
  try {
    for (const programId of TOKEN_PROGRAMS) {
      const { value } = await rpc('getTokenAccountsByOwner', [curve, { programId }, { encoding: 'jsonParsed' }]);
      if (value.length) return value[0].account.data.parsed.info.mint;
    }
  } catch { /* fall through */ }
  throw new Error('Token is brand new. Give it a few seconds…');
}

async function curveMarket(address, data, ds) {
  const mint = ds?.baseToken.address || (await curveMint(address));
  return {
    address, mint, live: true,
    symbol: ds?.baseToken.symbol || shortMint(mint),
    name: ds?.baseToken.name || 'pump.fun token',
    image: ds?.info?.imageUrl || null,
    supply: u64(data, 40) / 1e6,
    async read() {
      const [acc] = await getAccounts([address]);
      if (!acc) throw new Error('Pool not found on Solana');
      const d = acc.data;
      if (d[48]) return { migrated: true };
      return { tok: u64(d, 8) / 1e6, sol: u64(d, 16) / 1e9, maxOut: u64(d, 24) / 1e6 };
    },
  };
}

async function poolMarket(address, data, ds) {
  const base = pubkey(data, 43);
  const quote = pubkey(data, 75);
  let tokVault = pubkey(data, 139);
  let solVault = pubkey(data, 171);
  let mint = base;
  if (base === WSOL) [mint, tokVault, solVault] = [quote, solVault, tokVault];
  else if (quote !== WSOL) return null; // not a SOL pair; let the feed handle it

  // Read supply/decimals off the mint account itself (getTokenSupply needs a paid key on PublicNode).
  const [mintAcc] = await getAccounts([mint]);
  const scale = 10 ** mintAcc.data[44];
  return {
    address, mint, live: true,
    symbol: ds?.baseToken.symbol || shortMint(mint),
    name: ds?.baseToken.name || 'PumpSwap token',
    image: ds?.info?.imageUrl || null,
    supply: u64(mintAcc.data, 36) / scale,
    async read() {
      const [p, t, s] = await getAccounts([address, tokVault, solVault]);
      if (!p || !t || !s) throw new Error('Pool not found on Solana');
      // Newer PumpSwap pools add a virtual reserve on the quote side (u64 at byte 245).
      // Without it prices come out ~10% low. Verified against real swaps on-chain.
      const virtualQuote = p.data.length >= 253 ? u64(p.data, 245) : 0;
      const quoteIsSol = base !== WSOL;
      return {
        tok: (u64(t.data, 64) + (quoteIsSol ? 0 : virtualQuote)) / scale,
        sol: (u64(s.data, 64) + (quoteIsSol ? virtualQuote : 0)) / 1e9,
      };
    },
  };
}

function feedMarket(address, ds) {
  return {
    address, mint: ds.baseToken.address, live: false,
    symbol: ds.baseToken.symbol, name: ds.baseToken.name, image: ds.info?.imageUrl || null,
    supply: ds.marketCap && ds.priceUsd ? ds.marketCap / ds.priceUsd : 0,
    async read() {
      const p = await dexPair(address);
      if (!p) throw new Error('Price feed lost this pair');
      const priceSol = p.quoteToken.address === WSOL ? Number(p.priceNative) : Number(p.priceUsd) / (await solUsd());
      return { priceSol };
    },
  };
}

// DexScreener only has logos for tokens with a paid profile; Jupiter's token list covers most of the rest.
async function jupiterIcon(mint) {
  const list = await getJson(`https://lite-api.jup.ag/tokens/v2/search?query=${mint}`);
  return list.find((t) => t.id === mint)?.icon || null;
}

// Accepts whatever Axiom puts in the URL: a pump.fun curve, a pool, or a token mint.
async function resolveMarket(address, skip) {
  if (markets.has(address)) return markets.get(address);
  const [acc] = await getAccounts([address]);
  if (!acc) throw new Error('Address not found on Solana');

  let market;
  if (TOKEN_PROGRAMS.includes(acc.owner)) {
    const pair = mostLiquid(await getJson(`${DEX}/tokens/v1/solana/${address}`), skip);
    if (!pair) throw new Error('No pool found for this token yet');
    market = await resolveMarket(pair.pairAddress);
  } else {
    const ds = await dexPair(address).catch(() => null);
    if (acc.owner === PUMP_CURVE) market = await curveMarket(address, acc.data, ds);
    else if (acc.owner === PUMP_AMM) market = await poolMarket(address, acc.data, ds);
    if (!market && ds) market = feedMarket(address, ds);
    if (!market) throw new Error('This pool type isn\'t supported yet');
  }
  if (!market.image) market.image = await jupiterIcon(market.mint).catch(() => null);
  markets.set(address, market);
  return market;
}

async function getQuote(address) {
  if (!ADDRESS_RE.test(address || '')) throw new Error('Not a Solana address');
  let market = await resolveMarket(address);
  let r = await market.read();
  if (r.migrated) {
    // Curve finished: the token now trades on its new pool.
    markets.delete(address);
    market = await resolveMarket(market.mint, address);
    markets.set(address, market);
    r = await market.read();
  }
  const priceSol = r.priceSol ?? r.sol / r.tok;
  if (!(priceSol > 0)) throw new Error('No liquidity');
  const usd = await solUsd();
  const quote = {
    mint: market.mint,
    symbol: market.symbol,
    image: market.image,
    name: market.name,
    pairAddress: market.address,
    live: market.live,
    priceSol,
    priceUsd: priceSol * usd,
    mcUsd: priceSol * market.supply * usd,
    solUsd: usd,
    reserves: r.tok ? { tok: r.tok, sol: r.sol, maxOut: r.maxOut } : null,
    at: Date.now(),
  };
  await checkOrders(quote).catch(() => {});
  return quote;
}

async function getQuotes(addresses) {
  const entries = await Promise.all(Object.entries(addresses).map(async ([mint, address]) => {
    try { return [mint, await getQuote(address)]; } catch { return null; }
  }));
  return Object.fromEntries(entries.filter(Boolean));
}

// ---------------------------------------------------------------- account
// Saved as { v: 2, settings, active, wallets: { id: wallet } }. Each wallet has its own
// balance, bags, history, running totals and open orders.

const emptyStats = () => ({ realizedSol: 0, wins: 0, closed: 0 });
const newId = (prefix) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const cleanName = (v, fallback) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16) || fallback;

function freshWallet(name, balance, id = newId('w')) {
  return { id, name, balance, startBalance: balance, positions: {}, trades: [], stats: emptyStats(), orders: [] };
}

function statsFrom(trades) {
  return trades.filter((t) => t.side === 'sell').reduce((s, t) => ({
    realizedSol: s.realizedSol + t.pnlSol, wins: s.wins + (t.pnlSol > 0 ? 1 : 0), closed: s.closed + 1,
  }), emptyStats());
}

// Brings any saved shape up to v2. Older versions kept one account at the top level.
function upgrade(raw) {
  if (raw?.v === 2 && raw.wallets && Object.keys(raw.wallets).length) {
    raw.settings = { ...DEFAULT_SETTINGS, ...raw.settings };
    for (const w of Object.values(raw.wallets)) {
      w.orders ||= [];
      w.positions ||= {};
      w.trades ||= [];
      w.stats ||= statsFrom(w.trades);
      if (w.trades.length > MAX_TRADES) w.trades.length = MAX_TRADES;
    }
    if (!raw.wallets[raw.active]) raw.active = Object.keys(raw.wallets)[0];
    return raw;
  }
  const { startBalance = 10, walletName, ...settings } = raw?.settings || {};
  const w = freshWallet(cleanName(walletName, 'Main'), startBalance, 'w1');
  if (raw) {
    w.balance = Number.isFinite(raw.balance) ? raw.balance : startBalance;
    w.positions = raw.positions || {};
    w.trades = raw.trades || [];
    w.stats = raw.stats || statsFrom(w.trades);
  }
  return { v: 2, settings: { ...DEFAULT_SETTINGS, ...settings }, active: w.id, wallets: { [w.id]: w } };
}

async function load() {
  const { state } = await chrome.storage.local.get('state');
  return upgrade(state);
}

// One write at a time, so two tabs (or an order firing) can't double-spend.
// fn gets (state, wallet): the active wallet unless walletId names another one.
let queue = Promise.resolve();
function mutate(fn, walletId) {
  const run = queue.then(async () => {
    const state = await load();
    const wallet = state.wallets[walletId || state.active];
    if (!wallet) throw new Error('Wallet not found');
    const result = await fn(state, wallet);
    try {
      await chrome.storage.local.set({ state });
    } catch (e) {
      throw new Error(/quota/i.test(e.message) ? 'Browser storage is full. Delete a wallet or reset one to free space' : e.message);
    }
    orderMints = mintsWithOrders(state);
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

const positive = (v, what, max = Infinity) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > max) throw new Error(`Enter a valid ${what}`);
  return n;
};

function record(wallet, trade) {
  wallet.trades.unshift({ id: crypto.randomUUID(), time: Date.now(), ...trade });
  wallet.trades.length = Math.min(wallet.trades.length, MAX_TRADES);
}

// Constant-product fills when we know the reserves, so size actually moves the price.
function tokensForSol(q, solIn) {
  const r = q.reserves;
  return r ? (r.tok * solIn) / (r.sol + solIn) : solIn / q.priceSol;
}
function solForTokens(q, tokIn) {
  const r = q.reserves;
  return r ? (r.sol * tokIn) / (r.tok + tokIn) : tokIn * q.priceSol;
}

// via: how the trade happened (undefined = by hand, or 'tp' / 'sl' / 'limit').
function fillBuy(state, wallet, q, size, via) {
  const { feePct, slippagePct, priorityFee } = state.settings;
  const spent = size + priorityFee;
  if (spent > wallet.balance + 1e-9) throw new Error(`Not enough paper SOL (${wallet.balance.toFixed(3)} left)`);
  const tokens = tokensForSol(q, size * (1 - feePct / 100)) * (1 - slippagePct / 100);
  if (!(tokens > 0)) throw new Error('No liquidity');
  if (q.reserves?.maxOut && tokens > q.reserves.maxOut) throw new Error('That\'s more than is left on the curve');

  wallet.balance -= spent;
  const pos = (wallet.positions[q.mint] ||= {
    mint: q.mint, symbol: q.symbol, name: q.name, tokens: 0, costSol: 0, openedAt: Date.now(),
  });
  pos.tokens += tokens;
  pos.costSol += spent;
  pos.bagTokens = pos.tokens; // sell % buttons work on the bag as it is after your latest buy
  pos.pairAddress = q.pairAddress;
  pos.image = q.image || pos.image || null;
  record(wallet, {
    side: 'buy', via, mint: q.mint, pairAddress: q.pairAddress, symbol: q.symbol,
    sol: spent, tokens, priceSol: spent / tokens, mcUsd: q.mcUsd, solUsd: q.solUsd,
  });
  return { tokens, sol: spent, quote: q };
}

// pct is a % of the bag (what you held right after your latest buy), so 50% twice sells it all.
// mode 'init' instead sells just enough to get back what the bag cost, after fees.
function fillSell(state, wallet, q, pct, via, mode) {
  const pos = wallet.positions[q.mint];
  if (!pos) throw new Error('Nothing to sell');
  const { feePct, slippagePct, priorityFee } = state.settings;
  const keep = (1 - slippagePct / 100) * (1 - feePct / 100);
  let tokens;
  if (mode === 'init') {
    const want = (pos.costSol + priorityFee) / keep; // pool SOL out needed before fees
    const r = q.reserves;
    tokens = r ? (want < r.sol ? (want * r.tok) / (r.sol - want) : Infinity) : want / q.priceSol;
  } else {
    tokens = (pos.bagTokens || pos.tokens) * (pct / 100);
  }
  tokens = Math.min(pos.tokens, tokens);
  // Don't leave dust behind: a leftover worth under 0.00001 SOL or under 0.1% of the bag goes too.
  const rest = pos.tokens - tokens;
  if (rest * q.priceSol < 1e-5 || rest < (pos.bagTokens || pos.tokens) * 1e-3) tokens = pos.tokens;
  if (!(tokens > 0)) throw new Error('Nothing to sell');
  const all = tokens >= pos.tokens;
  const share = tokens / pos.tokens;
  const out = Math.max(0, solForTokens(q, tokens) * keep - priorityFee);
  const cost = pos.costSol * share;
  const pnl = out - cost;

  wallet.balance += out;
  wallet.stats.realizedSol += pnl;
  wallet.stats.wins += pnl > 0 ? 1 : 0;
  wallet.stats.closed += 1;
  if (all) {
    delete wallet.positions[q.mint];
    // Nothing left for take-profit / stop-loss to sell.
    wallet.orders = wallet.orders.filter((o) => o.kind === 'limit' || o.mint !== q.mint);
  } else {
    pos.tokens -= tokens;
    pos.costSol -= cost;
    pos.pairAddress = q.pairAddress;
  }
  record(wallet, {
    side: 'sell', via, mint: q.mint, pairAddress: q.pairAddress, symbol: q.symbol,
    sol: out, tokens, priceSol: out / tokens, mcUsd: q.mcUsd, solUsd: q.solUsd, pnlSol: pnl, holdMs: Date.now() - pos.openedAt,
  });
  return { tokens, sol: out, pnl, quote: q };
}

async function buy({ address, sol: amount }) {
  const size = positive(amount, 'SOL amount');
  const q = await getQuote(address);
  return mutate((state, wallet) => fillBuy(state, wallet, q, size));
}

async function sell({ address, pct, init }) {
  const amount = init ? 0 : positive(pct, 'percent', 100);
  const q = await getQuote(address);
  return mutate((state, wallet) => fillSell(state, wallet, q, amount, undefined, init ? 'init' : undefined));
}

// ---------------------------------------------------------------- orders
// Take profit / stop loss sell part of a bag when its PnL crosses a %. Limit buys fire
// when the market cap crosses a target. They're checked on every price read (about once
// a second while a token page is open) and every 30s by an alarm otherwise.

let orderMints = null; // mints with open orders, so price reads can skip storage
const mintsWithOrders = (state) =>
  new Set(Object.values(state.wallets).flatMap((w) => w.orders.filter((o) => !o.error).map((o) => o.mint)));

function triggered(order, wallet, q) {
  if (order.kind === 'limit') return order.dir === 'down' ? q.mcUsd <= order.mc : q.mcUsd >= order.mc;
  const pos = wallet.positions[order.mint];
  if (!pos || !(pos.costSol > 0)) return false;
  const pnlPct = ((pos.tokens * q.priceSol) / pos.costSol - 1) * 100;
  return order.kind === 'tp' ? pnlPct >= order.pct : pnlPct <= -order.pct;
}

async function checkOrders(q) {
  orderMints ??= mintsWithOrders(await load());
  if (!orderMints.has(q.mint)) return;
  const state = await load();
  for (const w of Object.values(state.wallets)) {
    for (const o of w.orders) {
      if (o.error || o.mint !== q.mint || !triggered(o, w, q)) continue;
      // Re-checked inside the write queue, so an order can only ever fire once.
      await mutate((s, wallet) => {
        const order = wallet.orders.find((x) => x.id === o.id);
        if (!order || order.error || !triggered(order, wallet, q)) return;
        try {
          if (order.kind === 'limit') fillBuy(s, wallet, q, order.amount, 'limit');
          else fillSell(s, wallet, q, order.amount, order.kind);
          wallet.orders = wallet.orders.filter((x) => x.id !== order.id);
        } catch (e) {
          order.error = e.message; // kept so the user sees why; no retries
        }
      }, w.id).catch(() => {});
    }
  }
}

async function addOrder({ kind, address, trigger, amount }) {
  if (!['tp', 'sl', 'limit'].includes(kind)) throw new Error('Unknown order type');
  const q = await getQuote(address);
  return mutate((state, wallet) => {
    if (wallet.orders.length >= MAX_ORDERS) throw new Error(`Up to ${MAX_ORDERS} open orders per wallet`);
    const base = { id: newId('o'), kind, mint: q.mint, pairAddress: q.pairAddress, symbol: q.symbol, image: q.image || null, createdAt: Date.now() };
    let order;
    if (kind === 'limit') {
      const mc = positive(trigger, 'market cap', 1e13);
      order = { ...base, mc, dir: mc <= q.mcUsd ? 'down' : 'up', amount: positive(amount, 'SOL amount', 1e6) };
    } else {
      if (!wallet.positions[q.mint]) throw new Error('Buy first, then set take profit or stop loss');
      order = {
        ...base,
        pct: kind === 'tp' ? positive(trigger, 'take-profit %', 1e6) : positive(trigger, 'stop-loss % (1–99)', 99.9),
        amount: positive(amount, 'sell %', 100),
      };
    }
    wallet.orders.push(order);
    return order;
  });
}

async function sweepOrders() {
  const state = await load();
  const pairs = {};
  for (const w of Object.values(state.wallets)) {
    for (const o of w.orders) if (!o.error) pairs[o.mint] = o.pairAddress || o.mint;
  }
  orderMints = new Set(Object.keys(pairs));
  if (orderMints.size) await getQuotes(pairs);
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'orders') sweepOrders().catch(() => {});
});
chrome.alarms.get('orders').then((a) => a || chrome.alarms.create('orders', { periodInMinutes: 0.5 }));

// ---------------------------------------------------------------- settings + wallets

function cleanSettings(s) {
  const num = (v, label, min, max) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${label} must be ${min}–${max}`);
    return n;
  };
  const list = (arr, max, label) => {
    if (!Array.isArray(arr) || arr.length !== 4) throw new Error(`${label} needs 4 values`);
    return arr.map((v) => num(v, label, 0.000001, max));
  };
  const groups = Array.isArray(s.presets) && s.presets.length === 3 ? s.presets : DEFAULT_SETTINGS.presets;
  const presets = groups.map((g) => ({ buy: list(g.buy, 1e6, 'Buy preset'), sell: list(g.sell, 100, 'Sell preset') }));
  const presetIndex = [0, 1, 2].includes(Number(s.presetIndex)) ? Number(s.presetIndex) : 0;
  const url = String(s.rpcUrl || '').trim();
  if (url && !/^https:\/\/\S+$/.test(url)) throw new Error('RPC URL must start with https://');
  return {
    feePct: num(s.feePct, 'Fee', 0, 50),
    slippagePct: num(s.slippagePct, 'Slippage', 0, 50),
    priorityFee: num(s.priorityFee, 'Priority fee', 0, 1),
    presets,
    presetIndex,
    rpcUrl: url,
  };
}

const handlers = {
  state: () => load(),
  quote: ({ address }) => getQuote(address),
  quotes: ({ addresses }) => getQuotes(addresses || {}),
  buy,
  sell,
  addOrder,
  cancelOrder: ({ id }) => mutate((state, wallet) => {
    wallet.orders = wallet.orders.filter((o) => o.id !== id);
    return true;
  }),
  saveSettings: ({ settings }) => mutate((state) => {
    state.settings = cleanSettings({ ...state.settings, ...settings });
    rpcUrl = state.settings.rpcUrl || DEFAULT_RPC;
    return state.settings;
  }),
  // Sets this wallet's cash, and makes it the amount "reset" goes back to.
  setBalance: ({ sol }) => {
    const amount = positive(sol, 'balance', 1e6);
    return mutate((state, wallet) => {
      wallet.balance = amount;
      wallet.startBalance = amount;
      return amount;
    });
  },
  reset: () => mutate((state, wallet) => {
    Object.assign(wallet, freshWallet(wallet.name, wallet.startBalance, wallet.id));
    return true;
  }),
  createWallet: ({ name, balance }) => {
    const start = balance === undefined || balance === '' ? 10 : positive(balance, 'balance', 1e6);
    return mutate((state) => {
      const count = Object.keys(state.wallets).length;
      if (count >= MAX_WALLETS) throw new Error(`Up to ${MAX_WALLETS} wallets`);
      const wallet = freshWallet(cleanName(name, `Wallet ${count + 1}`), start);
      state.wallets[wallet.id] = wallet;
      state.active = wallet.id;
      return wallet.id;
    });
  },
  switchWallet: ({ id }) => mutate((state) => {
    if (!state.wallets[id]) throw new Error('Wallet not found');
    state.active = id;
    return id;
  }),
  renameWallet: ({ id, name }) => mutate((state, wallet) => {
    const target = id ? state.wallets[id] : wallet;
    if (!target) throw new Error('Wallet not found');
    target.name = cleanName(name, target.name);
    return target.name;
  }),
  deleteWallet: ({ id }) => mutate((state) => {
    if (!state.wallets[id]) throw new Error('Wallet not found');
    if (Object.keys(state.wallets).length <= 1) throw new Error('Keep at least one wallet');
    delete state.wallets[id];
    if (state.active === id) state.active = Object.keys(state.wallets)[0];
    return state.active;
  }),
  // Opens the share-card maker in its own tab with this trade's numbers.
  openShare: async ({ card }) => {
    const c = card || {};
    const data = {
      symbol: String(c.symbol || '').slice(0, 14),
      invested: Number(c.invested) || 0,
      position: Number(c.position) || 0,
      solUsd: Number(c.solUsd) || 0,
    };
    await chrome.tabs.create({ url: `${chrome.runtime.getURL('share.html')}#${encodeURIComponent(JSON.stringify(data))}` });
    return true;
  },
  openPage: async ({ page }) => {
    if (!['stats.html'].includes(page)) throw new Error('Unknown page');
    await chrome.tabs.create({ url: chrome.runtime.getURL(page) });
    return true;
  },
};

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const handler = Object.hasOwn(handlers, msg?.type) ? handlers[msg.type] : null;
  if (!handler) return false;
  Promise.resolve()
    .then(() => handler(msg))
    .then((data) => reply({ ok: true, data }), (err) => reply({ ok: false, error: err.message }));
  return true;
});
