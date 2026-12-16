// Paper Ape: on-page UI for axiom.trade.
//   trade widget (token pages): a copy of Axiom's Instant Trade popup that trades paper SOL
//   coin bar (every page): coins you hold, with logo + live PnL. Click one to open it
// It never touches Axiom's real buttons or your wallet. It only reads the URL.

(() => {
  const ADDRESS_IN_PATH = /\/([1-9A-HJ-NP-Za-km-z]{32,44})(?=[/?#]|$)/;

  let address = null;   // token page we're on, or null
  let quote = null;     // live quote for that token
  let quoteError = '';
  let state = null;     // account: balance, positions, trades, settings
  let bagQuotes = {};   // mint -> live quote for the bags bar
  let busy = false;
  let editing = false;  // pencil mode: presets become inputs

  // ------------------------------------------------------------------ shell
  const host = document.createElement('div');
  host.id = 'paper-ape-root';
  const root = host.attachShadow({ mode: 'open' });
  // Axiom has trading hotkeys. Typing in our inputs must never reach them.
  for (const t of ['keydown', 'keyup', 'keypress']) host.addEventListener(t, (e) => e.stopPropagation());

  const h = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  // Static, trusted SVG only. Nothing from the network ever goes through here.
  const icon = (svg) => document.importNode(
    new DOMParser().parseFromString(svg.trim().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml').documentElement, true);
  const ICONS = {
    // Official Solana logomark, from solana.com/src/img/branding/solanaLogoMark.svg
    sol: `<svg class="sol" viewBox="0 0 101 88" width="13" height="11.3"><defs><linearGradient id="ga-sol" x1="8.52558" y1="90.0973" x2="88.9933" y2="-3.01622" gradientUnits="userSpaceOnUse"><stop offset="0.08" stop-color="#9945FF"/><stop offset="0.3" stop-color="#8752F3"/><stop offset="0.5" stop-color="#5497D5"/><stop offset="0.6" stop-color="#43B4CA"/><stop offset="0.72" stop-color="#28E0B9"/><stop offset="0.97" stop-color="#19FB9B"/></linearGradient></defs><path fill="url(#ga-sol)" d="M100.48 69.3817L83.8068 86.8015C83.4444 87.1799 83.0058 87.4816 82.5185 87.6878C82.0312 87.894 81.5055 88.0003 80.9743 88H1.93563C1.55849 88 1.18957 87.8926 0.874202 87.6912C0.558829 87.4897 0.31074 87.2029 0.160416 86.8659C0.0100923 86.529 -0.0359181 86.1566 0.0280382 85.7945C0.0919944 85.4324 0.263131 85.0964 0.520422 84.8278L17.2061 67.408C17.5676 67.0306 18.0047 66.7295 18.4904 66.5234C18.9762 66.3172 19.5002 66.2104 20.0301 66.2095H99.0644C99.4415 66.2095 99.8104 66.3169 100.126 66.5183C100.441 66.7198 100.689 67.0067 100.84 67.3436C100.99 67.6806 101.036 68.0529 100.972 68.415C100.908 68.7771 100.737 69.1131 100.48 69.3817ZM83.8068 34.3032C83.4444 33.9248 83.0058 33.6231 82.5185 33.4169C82.0312 33.2108 81.5055 33.1045 80.9743 33.1048H1.93563C1.55849 33.1048 1.18957 33.2121 0.874202 33.4136C0.558829 33.6151 0.31074 33.9019 0.160416 34.2388C0.0100923 34.5758 -0.0359181 34.9482 0.0280382 35.3103C0.0919944 35.6723 0.263131 36.0083 0.520422 36.277L17.2061 53.6968C17.5676 54.0742 18.0047 54.3752 18.4904 54.5814C18.9762 54.7875 19.5002 54.8944 20.0301 54.8952H99.0644C99.4415 54.8952 99.8104 54.7879 100.126 54.5864C100.441 54.3849 100.689 54.0981 100.84 53.7612C100.99 53.4242 101.036 53.0518 100.972 52.6897C100.908 52.3277 100.737 51.9917 100.48 51.723L83.8068 34.3032ZM1.93563 21.7905H80.9743C81.5055 21.7907 82.0312 21.6845 82.5185 21.4783C83.0058 21.2721 83.4444 20.9704 83.8068 20.592L100.48 3.17219C100.737 2.90357 100.908 2.56758 100.972 2.2055C101.036 1.84342 100.99 1.47103 100.84 1.13408C100.689 0.79713 100.441 0.510296 100.126 0.308823C99.8104 0.107349 99.4415 1.24074e-05 99.0644 0L20.0301 0C19.5002 0.000878397 18.9762 0.107699 18.4904 0.313848C18.0047 0.519998 17.5676 0.821087 17.2061 1.19848L0.524723 18.6183C0.267681 18.8866 0.0966198 19.2223 0.0325185 19.5839C-0.0315829 19.9456 0.0140624 20.3177 0.163856 20.6545C0.31365 20.9913 0.561081 21.2781 0.875804 21.4799C1.19053 21.6817 1.55886 21.7896 1.93563 21.7905Z"/></svg>`,
    pencil: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/><path d="M3 23h18" stroke-width="1.4"/></svg>`,
    wallet: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M7 6V4h10v2"/></svg>`,
    close: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
    open: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 15l6-6 6 6"/></svg>`,
    slip: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6l7 7 3-3 6 6"/><path d="M4 20h16"/></svg>`,
    gas: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 21V5a2 2 0 012-2h7a2 2 0 012 2v16M3 21h13M7 7h5v4H7z"/><path d="M15 9h2l2 2v6a1.5 1.5 0 003 0V9l-3-3"/></svg>`,
    coin: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8"><ellipse cx="12" cy="9" rx="8" ry="3.5"/><path d="M4 9v5c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V9"/></svg>`,
    mev: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/></svg>`,
    target: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/></svg>`,
    share: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"/></svg>`,
    swap: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>`,
  };

  root.append(h('style', { textContent: `
    :host { all: initial; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    .w, .bar {
      --bg: #1e1e20; --bg2: #2c2d35; --btn: #26262b; --line: #353844; --line2: #2a2b32; --text: #fcfcfc; --soft: #c7c8d0; --muted: #818497;
      --green: #33e2ab; --green-dim: #288065; --pink: #eb3c79; --pink-dim: #852d4d; --blue: #536fff; --yellow: #d6bc3d; --init: #f86499;
      position: fixed; z-index: 2147483646; color: var(--text); font-size: 13px; line-height: 1.3;
      font-family: var(--font, "Geist Variable", ui-sans-serif, system-ui, sans-serif);
      -webkit-font-smoothing: antialiased; font-variant-numeric: tabular-nums;
    }
    button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
    button:disabled { cursor: default; opacity: .4; }
    input { font: inherit; color: inherit; background: none; border: 0; outline: 0; min-width: 0; }
    input::-webkit-outer-spin-button, input::-webkit-inner-spin-button { -webkit-appearance: none; }
    input[type=number] { -moz-appearance: textfield; }
    svg { display: block; flex: none; }
    .up { color: var(--green); } .down { color: var(--pink); } .muted { color: var(--muted); }

    /* --- instant trade widget --- */
    .w { width: 352px; background: var(--bg); border: 1px solid var(--line); border-radius: 8px;
      box-shadow: 0 16px 48px rgba(0,0,0,.55); }
    .grab { position: relative; display: flex; align-items: center; gap: 2px; height: 42px; padding: 0 8px 0 10px;
      border-bottom: 1px solid var(--line); cursor: grab; touch-action: none; user-select: none; }
    .grab:active { cursor: grabbing; }
    .grab::before { content: ''; position: absolute; top: 4px; left: 50%; width: 18px; height: 6px; margin-left: -9px;
      background: radial-gradient(circle, #4a4c58 1.2px, transparent 1.6px) 0 0 / 6px 3px; }
    .p { padding: 4px 5px; border-radius: 6px; font-size: 15px; font-weight: 500; color: var(--soft); }
    .p:hover { background: var(--btn); }
    .p.on { color: var(--blue); }
    .ib { display: flex; padding: 5px; border-radius: 6px; color: var(--soft); }
    .ib:hover { background: var(--btn); color: var(--text); }
    .ib.on { color: var(--blue); background: rgba(83,111,255,.12); }
    .sp { flex: 1; }
    .wallet { display: flex; align-items: center; gap: 5px; height: 28px; padding: 0 8px; margin: 0 2px; min-width: 0;
      border: 1px solid var(--line); border-radius: 999px; color: var(--soft); font-size: 13px; }
    .wallet b { color: var(--text); font-weight: 500; font-size: 13px; max-width: 64px; flex: none;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .wallet input { width: 72px; font-size: 13px; border-bottom: 1px solid var(--blue); }
    .wallet .pp { font-size: 9.5px; line-height: 13px; padding: 0 4px; border: 1px solid var(--line); border-radius: 4px;
      color: var(--muted); flex: none; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); }
    .dot.live { background: var(--green); } .dot.slow { background: var(--yellow); } .dot.dead { background: var(--pink); }
    .min .body, .min .p, .min .pen, .min .share, .min .ord { display: none; }
    .ib.has { color: var(--blue); }
    .wallet { cursor: pointer; }
    .wallet:hover { border-color: #4a4c58; }

    /* --- wallet menu --- */
    .wmenu { position: absolute; top: 44px; right: 8px; z-index: 3; width: 210px; padding: 4px; display: grid; gap: 1px;
      background: var(--bg); border: 1px solid var(--line); border-radius: 8px; box-shadow: 0 12px 32px rgba(0,0,0,.6); }
    .wmenu .it { display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 9px; border-radius: 6px;
      color: var(--soft); text-align: left; white-space: nowrap; }
    .wmenu .it:hover { background: var(--btn); color: var(--text); }
    .wmenu .it .n { overflow: hidden; text-overflow: ellipsis; }
    .wmenu .it .b { margin-left: auto; display: flex; align-items: center; gap: 4px; color: var(--muted); font-size: 12px; }
    .wmenu .it.on { color: var(--text); }
    .wmenu .it.on .n::before { content: '● '; color: var(--blue); font-size: 9px; }
    .wmenu hr { border: 0; border-top: 1px solid var(--line2); margin: 3px 0; }
    .wmenu input { height: 30px; padding: 0 9px; border: 1px solid var(--blue); border-radius: 6px; }

    /* --- orders: take profit / stop loss / limit buy --- */
    .od { display: grid; gap: 7px; padding-bottom: 13px; }
    .od .ln { display: grid; grid-template-columns: 70px 1fr 1fr 46px; gap: 6px; align-items: center; }
    .od .k { font-size: 12.5px; font-weight: 500; }
    .od input { height: 26px; padding: 0 8px; border: 1px solid var(--line); border-radius: 6px; color: var(--text); width: 100%; font-size: 12.5px; }
    .od input:focus { border-color: var(--blue); }
    .od .add { height: 26px; border-radius: 6px; border: 1px solid var(--line); background: var(--btn); font-size: 12px; font-weight: 600; }
    .od .add:hover:not(:disabled) { border-color: var(--blue); }
    .od .hint { color: var(--muted); font-size: 11.5px; }
    .od .o { display: flex; align-items: center; gap: 7px; min-height: 22px; font-size: 12.5px; color: var(--soft); }
    .od .o b { font-size: 10.5px; font-weight: 700; letter-spacing: .04em; }
    .od .o .err { color: var(--pink); font-size: 11.5px; }
    .od .o .x { margin-left: auto; color: var(--muted); padding: 2px; }
    .od .o .x:hover { color: var(--pink); }
    .tp { color: var(--green); } .sl { color: var(--pink); } .lim { color: var(--blue); }
    .mini { display: none; align-items: center; gap: 6px; font-weight: 600; }
    .min .mini { display: flex; }
    .min .grab { border-bottom: 0; }

    .body { padding: 10px 10px 0; display: grid; grid-template-columns: minmax(0, 1fr); }
    .sec { display: grid; gap: 9px; padding-bottom: 15px; }
    .row { display: flex; align-items: center; gap: 6px; height: 26px; }
    .row .t { font-size: 15px; color: var(--soft); }
    .seg { display: flex; padding: 2px; border: 1px solid var(--line); border-radius: 999px; }
    .seg span { display: flex; align-items: center; gap: 5px; padding: 2px 9px; border-radius: 999px;
      background: var(--bg2); font-size: 13px; font-weight: 600; }
    .row .r { margin-left: auto; display: flex; align-items: center; gap: 5px; color: var(--soft); font-size: 14px;
      white-space: nowrap; overflow: hidden; }
    .bal { display: flex; align-items: center; gap: 5px; padding: 2px 4px; border-radius: 5px; color: var(--soft); font-size: 15px; }
    .bal:hover { background: var(--btn); }
    .bal input { width: 80px; text-align: right; border-bottom: 1px solid var(--blue); }
    .pills { display: grid; grid-template-columns: repeat(4, 1fr); gap: 9px; }
    .pill { height: 28px; border-radius: 999px; border: 1px solid; font-size: 14.5px; font-weight: 500;
      display: flex; align-items: center; justify-content: center; transition: background .12s, border-color .12s; }
    .b .pill { color: var(--green); border-color: var(--green-dim); }
    .b .pill:hover:not(:disabled) { border-color: var(--green); background: rgba(51,226,171,.08); }
    .s .pill { color: var(--pink); border-color: var(--pink-dim); }
    .s .pill:hover:not(:disabled) { border-color: var(--pink); background: rgba(235,60,121,.08); }
    .pill input { width: 100%; height: 100%; text-align: center; color: inherit; }
    .editing .pill { border-style: dashed; }
    .cfg { display: flex; align-items: center; gap: 6px; color: var(--soft); font-size: 13.5px; }
    .cfg span { display: flex; align-items: center; gap: 4px; }
    .cfg .y { color: var(--yellow); }
    .cfg .ed { cursor: pointer; border-radius: 4px; padding: 1px 3px; margin: -1px -3px; }
    .cfg .ed:hover { background: var(--btn); color: var(--text); }
    .cfg input { width: 54px; border-bottom: 1px solid var(--blue); color: var(--text); }
    .cfg .ed.end { margin-left: auto; margin-right: -3px; }
    .cfg i { width: 1px; height: 13px; background: var(--line); }
    .cfg .end { margin-left: auto; color: var(--muted); font-size: 13px; }
    .cfg .init { margin-left: auto; color: var(--init); font-size: 13.5px; font-weight: 500; }
    .cfg .init:hover:not(:disabled) { filter: brightness(1.15); }
    .stats { display: grid; grid-template-columns: 1fr 1fr 1fr 1.6fr; align-items: center; height: 32px; margin: 0 -10px;
      border-top: 1px solid var(--line2); }
    .stats b { display: flex; align-items: center; justify-content: center; gap: 5px; height: 18px;
      font-weight: 500; font-size: 13px; white-space: nowrap; }
    .stats b + b { border-left: 1px solid var(--line2); }
    .foot { display: flex; justify-content: space-between; gap: 8px; margin: 0 -10px; padding: 6px 10px;
      border-top: 1px solid var(--line2); color: var(--muted); font-size: 11.5px; }
    .foot .msg { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .foot .msg.err { color: var(--pink); }
    .foot .entry { white-space: nowrap; }

    /* --- coin strip: sits in Axiom's thin row under the main menu --- */
    .bar { display: flex; align-items: center; max-width: min(960px, 92vw); height: 28px; padding: 0 6px;
      background: #0e1013; border: 1px solid transparent; border-radius: 6px; cursor: grab; touch-action: none; user-select: none; }
    .bar:hover { border-color: #272931; }
    .chips { display: flex; gap: 14px; overflow-x: auto; scrollbar-width: none; }
    .chips::-webkit-scrollbar { display: none; }
    .chip { display: flex; align-items: center; gap: 5px; height: 22px; white-space: nowrap; font-size: 13px; }
    .chip b { color: #c7c8d0; font-weight: 500; }
    .chip:hover b { color: #fcfcfc; }
    .chip .v { color: #818497; }
    .logo { width: 16px; height: 16px; border-radius: 4px; object-fit: cover; background: #2a2b32; flex: none;
      display: flex; align-items: center; justify-content: center; font-size: 8px; font-weight: 700; color: var(--soft); }
    .mini .logo { width: 18px; height: 18px; }
  ` }));

  // ------------------------------------------------------------------ widget
  const pBtns = [0, 1, 2].map((i) => h('button', { className: 'p', textContent: `P${i + 1}`, onclick: () => pickPreset(i) }));
  const pen = h('button', { className: 'ib pen', title: 'Edit presets' }, icon(ICONS.pencil));
  const dot = h('span', { className: 'dot' });
  const walletName = h('b');
  const wallet = h('div', { className: 'wallet', title: 'Paper wallet: not real SOL. Click to switch or rename' },
    icon(ICONS.wallet), walletName, h('span', { className: 'pp', textContent: 'paper' }), dot);
  const shareBtn = h('button', { className: 'ib share', title: 'Share PnL card' }, icon(ICONS.share));
  const ordersBtn = h('button', { className: 'ib ord', title: 'Take profit / stop loss / limit buy' }, icon(ICONS.target));
  const wmenu = h('div', { className: 'wmenu' });
  wmenu.style.display = 'none';
  const ordersBox = h('div', { className: 'od' });
  const mini = h('div', { className: 'mini' });
  const miniPct = h('span');
  const xBtn = h('button', { className: 'ib x', title: 'Minimize' });
  const grab = h('div', { className: 'grab' }, ...pBtns, pen, mini, h('span', { className: 'sp' }), ordersBtn, shareBtn, wallet, xBtn);

  const balance = h('button', { className: 'bal', title: 'Click to set your paper balance' });
  const buyPills = h('div', { className: 'pills' });
  const buyCfg = h('div', { className: 'cfg' });
  const holdInfo = h('span', { className: 'r' });
  const sellPills = h('div', { className: 'pills' });
  const sellCfg = h('div', { className: 'cfg' });
  const initBtn = h('button', { className: 'init', textContent: 'Sell Init.', title: 'Sell just enough to get back what you put in' });

  // Bottom row: Bought | Sold | Holding | PnL, values only (hover for the label).
  const boughtVal = h('b', { title: 'Bought' });
  const soldVal = h('b', { title: 'Sold' });
  const holdVal = h('b', { title: 'Holding' });
  const pnlVal = h('b', { title: 'PnL = SOL sold + current value of what you hold − SOL spent (fees included)' });
  const msg = h('span', { className: 'msg' });
  const entry = h('span', { className: 'entry' });
  const foot = h('div', { className: 'foot' }, msg, entry);

  const buySec = h('div', { className: 'sec b' },
    h('div', { className: 'row' }, h('span', { className: 't', textContent: 'Buy' }),
      h('span', { className: 'seg' }, h('span', {}, icon(ICONS.sol), 'SOL')), h('span', { className: 'r' }, balance)),
    buyPills, buyCfg);
  const sellSec = h('div', { className: 'sec s' },
    h('div', { className: 'row' }, h('span', { className: 't', textContent: 'Sell' }),
      h('span', { className: 't', textContent: '%' }), h('span', { className: 'muted' }, icon(ICONS.swap)), holdInfo),
    sellPills, sellCfg);

  const body = h('div', { className: 'body' }, ordersBox, buySec, sellSec,
    h('div', { className: 'stats' }, boughtVal, soldVal, holdVal, pnlVal), foot);
  const widget = h('div', { className: 'w' }, grab, wmenu, body);

  // ------------------------------------------------------------------ bags bar
  const chips = h('div', { className: 'chips' });
  const bar = h('div', { className: 'bar', title: 'Drag to move' }, chips);

  root.append(widget, bar);

  // ------------------------------------------------------------------ dragging
  // Drags start only after the pointer moves 5px, so plain clicks still work.
  function draggable(el, handle, key, defaultPos, dragFromButtons = false) {
    let pos = null;
    const place = () => {
      const p = pos || defaultPos();
      const w = el.offsetWidth || 300;
      el.style.left = `${Math.round(Math.min(Math.max(0, p.x), window.innerWidth - Math.min(w, 140)))}px`;
      el.style.top = `${Math.round(Math.min(Math.max(0, p.y), window.innerHeight - 40))}px`;
    };
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('input') || (!dragFromButtons && e.target.closest('button'))) return;
      const r = el.getBoundingClientRect();
      const sx = e.clientX;
      const sy = e.clientY;
      let dragging = false;
      const move = (m) => {
        if (!dragging) {
          if (Math.hypot(m.clientX - sx, m.clientY - sy) < 5) return;
          dragging = true;
          handle.setPointerCapture(e.pointerId); // keeps the drag alive over Axiom's chart iframe
        }
        pos = { x: m.clientX - (sx - r.left), y: m.clientY - (sy - r.top) };
        place();
      };
      const end = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        handle.removeEventListener('lostpointercapture', end);
        if (!dragging) return;
        chrome.storage.local.set({ [key]: pos });
        // A drag that ends on a coin shouldn't also count as clicking it.
        const swallow = (c) => { c.stopPropagation(); c.preventDefault(); };
        el.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => el.removeEventListener('click', swallow, { capture: true }), 0);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      handle.addEventListener('lostpointercapture', end);
    });
    window.addEventListener('resize', place);
    chrome.storage.local.get(key).then((saved) => { pos = saved[key] || null; place(); });
    return place;
  }
  // Defaults: next to the chart on the right, like Instant Trade; coin strip in the row under Axiom's menu.
  const placeWidget = draggable(widget, grab, 'ui.box', () => ({ x: window.innerWidth - 372, y: 110 }));
  const placeBar = draggable(bar, bar, 'ui.bar', () => ({ x: 200, y: 60 }), true);

  let minimized = false;
  chrome.storage.local.get('ui.min').then((s) => { minimized = !!s['ui.min']; render(); });
  xBtn.onclick = () => {
    minimized = !minimized;
    chrome.storage.local.set({ 'ui.min': minimized });
    render();
  };

  // ------------------------------------------------------------------ helpers
  const say = (text, kind = '') => {
    msg.textContent = text;
    msg.title = text;
    msg.className = `msg ${kind}`;
    foot.style.display = text || entry.textContent ? '' : 'none';
  };
  const preset = () => state?.settings.presets?.[state.settings.presetIndex || 0] || { buy: [0.1, 0.5, 1, 2], sell: [10, 25, 50, 100] };
  const trimNum = (n) => (n >= 1 ? String(+n.toFixed(3)) : String(+n.toPrecision(3)));

  function logo(image, symbol) {
    const letters = () => h('span', { className: 'logo', textContent: (symbol || '?').slice(0, 2).toUpperCase() });
    if (!image) return letters();
    const img = h('img', { className: 'logo', src: image, alt: '', referrerPolicy: 'no-referrer' });
    img.onerror = () => img.replaceWith(letters());
    return img;
  }

  const tokenStats = (mint, q) => coinStats(state, mint, q);

  // ------------------------------------------------------------------ render
  let pillKey = '';
  function renderPills() {
    const p = preset();
    const key = `${editing}|${p.buy}|${p.sell}`;
    if (key === pillKey) return;
    pillKey = key;
    const make = (side, values) => values.map((n, i) => {
      if (editing) {
        const input = h('input', { type: 'number', step: 'any', min: '0', value: n });
        input.dataset.side = side;
        input.dataset.i = i;
        input.onkeydown = (e) => { if (e.key === 'Enter') toggleEdit(); };
        return h('div', { className: 'pill' }, input);
      }
      return h('button', {
        className: 'pill',
        textContent: side === 'buy' ? trimNum(n) : `${n}%`,
        onclick: () => trade(side, n),
      });
    });
    buyPills.replaceChildren(...make('buy', p.buy));
    sellPills.replaceChildren(...make('sell', p.sell));
    body.classList.toggle('editing', editing);
  }

  let editingBalance = false;
  let balanceKey = '';
  function renderBalance() {
    const key = state ? fmt.sol(state.balance) : '';
    if (editingBalance || key === balanceKey) return;
    balanceKey = key;
    balance.replaceChildren(icon(ICONS.sol), key || '—');
  }
  balance.onclick = () => {
    if (editingBalance || !state) return;
    editingBalance = true;
    const input = h('input', { type: 'number', min: '0', step: 'any', value: +state.balance.toFixed(4) });
    const done = async (saveIt) => {
      if (!editingBalance) return;
      editingBalance = false;
      balanceKey = '';
      if (saveIt) {
        try { await ask('setBalance', { sol: Number(input.value) }); say('Balance saved'); } catch (e) { say(e.message, 'err'); }
      }
      render();
    };
    input.onkeydown = (e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
    input.onblur = () => done(true);
    balance.replaceChildren(icon(ICONS.sol), input);
    input.focus();
    input.select();
  };

  // Wallet tag opens a small menu: switch wallets, rename this one, or make a new one.
  let menuOpen = false;
  function closeMenu() {
    menuOpen = false;
    wmenu.style.display = 'none';
  }
  function nameInput(value, onSave) {
    const input = h('input', { value, maxLength: 16, placeholder: 'Wallet name' });
    input.onkeydown = async (e) => {
      if (e.key === 'Escape') { closeMenu(); return; }
      if (e.key !== 'Enter') return;
      try { await onSave(input.value); } catch (err) { say(err.message, 'err'); }
      closeMenu();
    };
    return input;
  }
  function openMenu() {
    if (!state) return;
    menuOpen = true;
    const items = state.wallets.map((w) => {
      const it = h('button', { className: `it${w.id === state.id ? ' on' : ''}` },
        h('span', { className: 'n', textContent: w.name }), h('span', { className: 'b' }, icon(ICONS.sol), fmt.sol(w.balance)));
      it.onclick = async () => {
        closeMenu();
        if (w.id === state.id) return;
        try { await ask('switchWallet', { id: w.id }); say(`Switched to ${w.name}`); } catch (e) { say(e.message, 'err'); }
      };
      return it;
    });
    const rename = h('button', { className: 'it', textContent: 'Rename this wallet' });
    rename.onclick = () => {
      const input = nameInput(state.name, (name) => ask('renameWallet', { name }));
      rename.replaceWith(input);
      input.focus();
      input.select();
    };
    const add = h('button', { className: 'it', textContent: '+ New wallet' });
    add.onclick = () => {
      const input = nameInput('', async (name) => {
        await ask('createWallet', { name });
        say('New wallet ready. Click the balance to set its SOL');
      });
      add.replaceWith(input);
      input.focus();
    };
    wmenu.replaceChildren(...items, h('hr'), rename, add);
    wmenu.style.display = '';
  }
  wallet.onclick = (e) => {
    e.stopPropagation();
    if (menuOpen) closeMenu(); else openMenu();
  };
  // Click anywhere else closes it. Clicks inside our shadow root show up as the host.
  document.addEventListener('pointerdown', (e) => {
    if (menuOpen && !e.composedPath().includes(wmenu) && !e.composedPath().includes(wallet)) closeMenu();
  }, true);

  // ------------------------------------------------------------------ orders
  let ordersOpen = false;
  const parseMc = (v) => {
    const m = String(v).trim().toLowerCase().replace(/[$,\s]/g, '').match(/^(\d*\.?\d+)([kmb]?)$/);
    return m ? Number(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2]] || 1) : NaN;
  };
  const field = (placeholder, value = '') => h('input', { placeholder, value, inputMode: 'decimal' });
  const tpIn = [field('+% gain', '100'), field('sell %', '100')];
  const slIn = [field('−% loss', '30'), field('sell %', '100')];
  const limIn = [field('MC e.g. 50k'), field('SOL', '0.5')];
  const addBtn = (kind, inputs, read) => {
    const b = h('button', { className: 'add', textContent: 'Add' });
    const go = async () => {
      if (!address) return;
      b.disabled = true;
      try {
        const [trigger, amount] = read(inputs.map((i) => i.value));
        await ask('addOrder', { kind, address, trigger, amount });
        say(kind === 'limit' ? 'Limit buy set' : kind === 'tp' ? 'Take profit set' : 'Stop loss set');
      } catch (e) {
        say(e.message, 'err');
      } finally {
        b.disabled = false;
        render();
      }
    };
    b.onclick = go;
    for (const i of inputs) i.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    return b;
  };
  const tpAdd = addBtn('tp', tpIn, ([a, b]) => [Number(a), Number(b)]);
  const slAdd = addBtn('sl', slIn, ([a, b]) => [Math.abs(Number(a)), Number(b)]);
  const limAdd = addBtn('limit', limIn, ([a, b]) => [parseMc(a), Number(b)]);
  const ordersHint = h('div', { className: 'hint' });
  const ordersList = h('div', { className: 'list' });
  ordersBox.append(
    h('div', { className: 'ln' }, h('span', { className: 'k tp', textContent: 'Take profit' }), ...tpIn, tpAdd),
    h('div', { className: 'ln' }, h('span', { className: 'k sl', textContent: 'Stop loss' }), ...slIn, slAdd),
    h('div', { className: 'ln' }, h('span', { className: 'k lim', textContent: 'Limit buy' }), ...limIn, limAdd),
    ordersHint, ordersList,
  );
  ordersBtn.onclick = () => { ordersOpen = !ordersOpen; render(); };

  const orderText = (o) => (o.kind === 'limit'
    ? `buy ${trimNum(o.amount)} SOL when MC ${o.dir === 'down' ? '≤' : '≥'} ${fmt.usd(o.mc)}`
    : `${o.kind === 'tp' ? '+' : '−'}${trimNum(o.pct)}% → sell ${trimNum(o.amount)}%`);

  let ordersKey = '';
  function renderOrders() {
    const mine = (state?.orders || []).filter((o) => o.mint === quote?.mint);
    ordersBtn.classList.toggle('on', ordersOpen);
    ordersBtn.classList.toggle('has', !ordersOpen && mine.length > 0);
    ordersBtn.title = mine.length ? `${mine.length} open order${mine.length > 1 ? 's' : ''} on this coin` : 'Take profit / stop loss / limit buy';
    ordersBox.style.display = ordersOpen ? '' : 'none';
    if (!ordersOpen) return;
    const holding = !!state?.positions[quote?.mint];
    tpAdd.disabled = slAdd.disabled = !holding || !quote;
    limAdd.disabled = !quote;
    ordersHint.textContent = !quote ? 'Waiting for price…'
      : holding ? 'Fires once on its own, even with this tab closed (checked every 30s then).'
        : 'Buy first to set take profit / stop loss. Limit buys work any time.';
    if (quote && !limIn[0].value) limIn[0].placeholder = `now ${fmt.usd(quote.mcUsd)}`;
    const key = JSON.stringify(mine);
    if (key === ordersKey) return;
    ordersKey = key;
    ordersList.replaceChildren(...mine.map((o) => {
      const x = h('button', { className: 'x', title: 'Cancel order' }, icon(ICONS.close));
      x.onclick = async () => {
        try { await ask('cancelOrder', { id: o.id }); } catch (e) { say(e.message, 'err'); }
      };
      return h('div', { className: 'o' },
        h('b', { className: o.kind === 'limit' ? 'lim' : o.kind, textContent: VIA[o.kind] }),
        h('span', { textContent: orderText(o) }),
        o.error ? h('span', { className: 'err', textContent: `· ${o.error}` }) : '',
        x);
    }));
  }

  // Say so when an order fills, whichever coin it was on.
  function announceFills(before, after) {
    if (!before || !after || before.id !== after.id) return;
    const known = new Set(before.trades.slice(0, 20).map((t) => t.id));
    const fresh = after.trades.slice(0, 20).filter((t) => t.via && !known.has(t.id));
    const t = fresh[0];
    if (!t) return;
    const more = fresh.length > 1 ? ` · +${fresh.length - 1} more` : '';
    say(`${t.side === 'buy'
      ? `${VIA[t.via]} filled: bought ${t.symbol} for ${fmt.sol(t.sol)} SOL`
      : `${VIA[t.via]} hit on ${t.symbol}: sold for ${fmt.sol(t.sol)} SOL (${fmt.signed(t.pnlSol)})`}${more}`);
  }

  shareBtn.onclick = async () => {
    const s = quote && tokenStats(quote.mint, quote);
    if (!s?.bought) return;
    try {
      await ask('openShare', { card: { symbol: quote.symbol, invested: s.bought, position: s.sold + s.holding, solUsd: quote.solUsd } });
    } catch (e) {
      say(e.message, 'err');
    }
  };

  // Tiny fees the Axiom way: 0.0005 -> 0.0₃5
  const tiny = (n) => {
    if (!(n > 0)) return '0';
    const zeros = Math.ceil(-Math.log10(n)) - 1;
    if (zeros < 3) return String(+n.toFixed(6));
    const digits = String(Math.round(n * 10 ** (zeros + 3))).replace(/0+$/, '');
    return `0.0${[...String(zeros)].map((d) => '₀₁₂₃₄₅₆₇₈₉'[d]).join('')}${digits}`;
  };

  // Slippage, priority fee and fee: click the value to change it right there.
  // Enter or clicking away saves, Escape cancels. Both rows share the same settings.
  let cfgKey = '';
  let cfgEditing = false;
  function editable(key, text, title, iconSvg, className = '') {
    const value = state.settings[key];
    const el = h('span', { className: `ed ${className}`.trim(), title: `${title} · click to change` });
    el.append(...(iconSvg ? [icon(iconSvg)] : []), text);
    el.onclick = () => {
      if (cfgEditing) return;
      cfgEditing = true;
      const input = h('input', { type: 'number', step: 'any', min: '0', value });
      let finished = false;
      const done = async (saveIt) => {
        if (finished) return;
        finished = true;
        if (saveIt && input.value !== '' && Number(input.value) !== value) {
          try { await ask('saveSettings', { settings: { [key]: Number(input.value) } }); say(`${title} saved`); } catch (e) { say(e.message, 'err'); }
        }
        cfgEditing = false;
        cfgKey = '';
        render();
      };
      input.onkeydown = (e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
      input.onblur = () => done(true);
      el.replaceChildren(...(iconSvg ? [icon(iconSvg)] : []), input);
      input.focus();
      input.select();
    };
    return el;
  }
  function renderCfg() {
    const set = state?.settings;
    const key = set ? `${set.slippagePct}|${set.priorityFee}|${set.feePct}` : '';
    if (cfgEditing || key === cfgKey) return;
    cfgKey = key;
    const parts = () => (set ? [
      editable('slippagePct', `${set.slippagePct}%`, 'Extra slippage %', ICONS.slip), h('i'),
      editable('priorityFee', tiny(set.priorityFee), 'Priority fee (SOL)', ICONS.gas), h('i'),
      h('span', { className: 'y', title: 'Bribe: none on paper trades' }, icon(ICONS.coin), '0'), h('i'),
      h('span', { title: 'MEV protection: not needed on paper' }, icon(ICONS.mev), 'Off'),
    ] : []);
    buyCfg.replaceChildren(...parts(), set ? editable('feePct', `fee ${set.feePct}%`, 'Trading fee %', null, 'end') : '');
    sellCfg.replaceChildren(...parts(), initBtn);
  }

  function renderWidget() {
    widget.style.display = address ? '' : 'none';
    if (!address) return;
    widget.classList.toggle('min', minimized);
    xBtn.replaceChildren(icon(minimized ? ICONS.open : ICONS.close));
    xBtn.title = minimized ? 'Expand' : 'Minimize';
    pBtns.forEach((b, i) => b.classList.toggle('on', i === (state?.settings.presetIndex || 0)));
    pen.classList.toggle('on', editing);

    const age = quote ? Date.now() - quote.at : Infinity;
    dot.className = `dot ${quoteError && age > 5000 ? 'dead' : !quote ? '' : quote.live && age < 4000 ? 'live' : 'slow'}`;
    wallet.title = `${quoteError || (quote?.live ? 'Paper wallet · live on-chain price' : 'Paper wallet · delayed price')}\nClick to switch, rename or add wallets`;

    walletName.textContent = state?.name || 'Main';
    renderOrders();
    renderPills();
    renderBalance();
    renderCfg();
    const s = quote ? tokenStats(quote.mint, quote) : null;

    if (quote) {
      holdInfo.replaceChildren(
        `${fmt.compact(s.pos?.tokens || 0)} ${quote.symbol} • ${fmt.usd(s.holding * quote.solUsd)} • `,
        icon(ICONS.sol), fmt.sol(s.holding),
      );
      if (mini.dataset.key !== quote.mint) {
        mini.dataset.key = quote.mint;
        mini.replaceChildren(logo(quote.image, quote.symbol), h('span', { textContent: quote.symbol }), miniPct);
      }
      miniPct.textContent = s.bought ? fmt.pct(s.pct) : '';
      miniPct.className = fmt.tone(s.pnl);
    } else {
      holdInfo.replaceChildren(quoteError ? h('span', { className: 'down', textContent: quoteError }) : 'Loading…');
      mini.dataset.key = '';
      mini.replaceChildren(h('span', { textContent: 'Loading…' }));
    }

    const tone = s ? fmt.tone(s.pnl) : '';
    boughtVal.replaceChildren(icon(ICONS.sol), h('span', { className: 'up', textContent: s ? fmt.sol(s.bought) : '0' }));
    soldVal.replaceChildren(icon(ICONS.sol), h('span', { className: 'down', textContent: s ? fmt.sol(s.sold) : '0' }));
    holdVal.replaceChildren(icon(ICONS.sol), h('span', { textContent: s ? fmt.sol(s.holding) : '0' }));
    pnlVal.replaceChildren(icon(ICONS.sol), h('span', {
      className: tone || 'up',
      textContent: s && s.bought ? `${fmt.signed(s.pnl)}(${fmt.pct(s.pct)})` : '+0(+0%)',
    }));
    entry.textContent = s?.avgEntryMc ? `entry ${fmt.usd(s.avgEntryMc)} → now ${fmt.usd(quote.mcUsd)}` : '';
    foot.style.display = msg.textContent || entry.textContent ? '' : 'none';

    const off = busy || !quote || editing;
    for (const b of buyPills.querySelectorAll('button')) b.disabled = off;
    for (const b of sellPills.querySelectorAll('button')) b.disabled = off || !s?.pos;
    initBtn.disabled = off || !s?.pos || s.holding <= s.pos.costSol;
    shareBtn.style.display = s?.bought ? '' : 'none';
  }

  // Chips are rebuilt only when the set of bags changes, so a click never lands on a stale node.
  let chipKey = '';
  const chipParts = new Map();
  function renderBar() {
    const bags = Object.values(state?.positions || {}).sort((a, b) => a.openedAt - b.openedAt);
    bar.style.display = bags.length ? '' : 'none';
    // Older positions may have no saved logo; fall back to the live quote's.
    const img = (p) => p.image || (quote?.mint === p.mint ? quote.image : bagQuotes[p.mint]?.image) || null;
    const key = bags.map((p) => p.mint + (img(p) || '')).join() + '|' + (quote?.mint || '');
    if (key !== chipKey) {
      chipKey = key;
      chipParts.clear();
      chips.replaceChildren(...bags.map((p) => {
        const here = quote?.mint === p.mint;
        const val = h('span', { className: 'v' });
        const pct = h('span', { className: 'muted' });
        chipParts.set(p.mint, { val, pct });
        const chip = h('button', { className: 'chip', title: here ? p.name : `Open ${p.name}` },
          logo(img(p), p.symbol), h('b', { textContent: p.symbol }), val, pct);
        chip.onclick = () => {
          if (here) return;
          const q = bagQuotes[p.mint];
          location.href = `https://axiom.trade/meme/${q?.pairAddress || p.pairAddress || p.mint}?chain=sol`;
        };
        return chip;
      }));
    }
    for (const p of bags) {
      const q = quote?.mint === p.mint ? quote : bagQuotes[p.mint];
      const parts = chipParts.get(p.mint);
      if (!parts || !q) continue;
      const s = tokenStats(p.mint, q);
      const usd = s.holding * q.solUsd;
      parts.val.textContent = usd < 1 ? `$${usd.toFixed(3)}` : fmt.usd(usd); // Axiom shows $0.161 style for small bags
      parts.pct.textContent = fmt.pct(s.pct);
      parts.pct.className = fmt.tone(s.pnl) || 'muted';
    }
    placeBar();
  }

  function render() {
    renderWidget();
    renderBar();
  }

  // ------------------------------------------------------------------ actions (paper only)
  async function pickPreset(i) {
    if (editing) return;
    try { await ask('saveSettings', { settings: { presetIndex: i } }); } catch (e) { say(e.message, 'err'); }
  }

  async function toggleEdit() {
    if (!editing) {
      editing = true;
      render();
      buyPills.querySelector('input')?.focus();
      return;
    }
    const p = preset();
    const next = { buy: [...p.buy], sell: [...p.sell] };
    for (const input of root.querySelectorAll('.pills input')) next[input.dataset.side][input.dataset.i] = Number(input.value);
    const presets = state.settings.presets.map((g, i) => (i === (state.settings.presetIndex || 0) ? next : g));
    try {
      await ask('saveSettings', { settings: { presets } });
      editing = false;
      say('Presets saved');
    } catch (e) {
      say(e.message, 'err');
    }
    render();
  }
  pen.onclick = toggleEdit;

  initBtn.onclick = () => {
    const s = quote && tokenStats(quote.mint, quote);
    if (!s?.pos || s.holding <= 0) return;
    trade('init');
  };

  async function trade(side, amount) {
    if (busy || !address) return;
    busy = true;
    render();
    say(side === 'buy' ? `Buying ${trimNum(amount)} SOL…` : side === 'init' ? 'Selling your initial…' : `Selling ${+amount.toFixed(1)}%…`);
    const forAddress = address;
    try {
      const r = side === 'buy'
        ? await ask('buy', { address: forAddress, sol: amount })
        : await ask('sell', side === 'init' ? { address: forAddress, init: true } : { address: forAddress, pct: amount });
      if (forAddress === address) quote = r.quote;
      say(side === 'buy'
        ? `Bought ${fmt.compact(r.tokens)} ${r.quote.symbol} at ${fmt.usd(r.quote.mcUsd)} MC`
        : `Sold for ${fmt.sol(r.sol)} SOL (${fmt.signed(r.pnl)})`);
    } catch (e) {
      say(e.message, 'err');
    } finally {
      busy = false;
      render();
    }
  }

  // ------------------------------------------------------------------ data loops
  let quoting = false;
  async function tickQuote() {
    if (!address || quoting || document.hidden) return;
    quoting = true;
    // The background can be asleep when the page first loads; keep asking until it answers.
    if (!state) state = walletView(await ask('state').catch(() => null));
    const forAddress = address;
    try {
      const q = await ask('quote', { address: forAddress });
      if (forAddress === address) { quote = q; quoteError = ''; }
    } catch (e) {
      if (forAddress === address) quoteError = e.message;
    } finally {
      quoting = false;
    }
    render();
  }

  let bagging = false;
  async function tickBags() {
    const bags = Object.values(state?.positions || {}).filter((p) => p.mint !== quote?.mint);
    if (!bags.length || bagging || document.hidden) return;
    bagging = true;
    try {
      const addresses = Object.fromEntries(bags.map((p) => [p.mint, p.pairAddress || p.mint]));
      bagQuotes = { ...bagQuotes, ...(await ask('quotes', { addresses })) };
    } catch { /* keep last known */ }
    bagging = false;
    renderBar();
  }

  // Axiom is a single-page app, so watch the URL rather than page loads.
  function watchUrl() {
    const next = location.pathname.match(ADDRESS_IN_PATH)?.[1] || null;
    if (next === address) return;
    address = next;
    quote = null;
    quoteError = '';
    editing = false;
    say('');
    render();
    placeWidget();
    tickQuote();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.state?.newValue) return;
    const before = state;
    state = walletView(changes.state.newValue);
    announceFills(before, state);
    render();
  });

  (async () => {
    const font = getComputedStyle(document.body).fontFamily; // Axiom uses Geist; borrow it so we match
    widget.style.setProperty('--font', font);
    bar.style.setProperty('--font', font);
    document.documentElement.append(host);
    state = walletView(await ask('state').catch(() => null));
    watchUrl();
    render();
    setInterval(watchUrl, 400);
    setInterval(tickQuote, 1000);
    setInterval(tickBags, 2500);
    tickBags();
  })();
})();
