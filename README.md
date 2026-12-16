> 📈 **free trading signals — daily picks** — [subscribe here](https://194-242-56-10.sslip.io/m/gh)

# Paper Ape

![Paper Ape](docs/promo-marquee-1400x560.png)

Ape in. Risk nothing.

Paper trading for [axiom.trade](https://axiom.trade). You get a fake SOL balance and a small panel on every token page. Buy, sell, and watch your PnL update in real time—without risking a single lamport.

![Paper Ape panel and popup](docs/store-screenshot-1280x800.png)

## Features

- Live on-chain prices: reads pump.fun and PumpSwap straight from Solana about once a second
- Fills use pool math and include fees, slippage, and priority fee, so trade size moves the price the way it would on-chain
- Take-profit, stop-loss, and limit-buy orders that trigger automatically
- Multiple wallets, each with its own balance, bags, and history
- Stats page: profit over time, win rate, hold time, best and worst trades
- PnL share cards with built-in backgrounds or your own png, jpg, gif, or mp4
- Never touches your wallet: all fake SOL is saved in your browser

## Why another one

Most paper-trading tools get prices from an aggregator API that updates every 30–60 seconds. That doesn't work for memecoins: your PnL sits still while the chart moves 15%.

Paper Ape reads the pump.fun bonding curve or PumpSwap pool directly from Solana about once a second, so the numbers match what you see on Axiom. Fills use the pool's live reserves, so a 5 SOL buy into a $10K token hurts the way it would on-chain.

## It can't touch your wallet

- It doesn't ask for any wallet permissions and never signs anything.
- It never clicks or reads Axiom's buy/sell buttons. The only thing it reads from the page is the token address in the URL.
- Every trade is just a number saved in your browser (`storage.local`). Uninstall it and all of that is gone.
- The panel's wallet tag always carries a small `paper` marker, and share cards say "Paper trade", so nothing it makes can pass for a real Axiom trade.

## Install

Download `paper-ape-<version>.zip` from the [latest release](../../releases/latest) and unzip it, or clone this repo.

Chrome / Brave / Edge / Arc:
1. Go to `chrome://extensions` and turn on Developer mode.
2. Click `Load unpacked` and choose the unzipped folder.

Firefox 121+:
1. Go to `about:debugging#/runtime/this-firefox`.
2. Click `Load Temporary Add-on` and choose `manifest.json` in that folder.

Firefox forgets temporary add-ons when it restarts. The store version (once it's up) doesn't have that problem.

## Using it

Open any token on Axiom. A copy of Axiom's Instant Trade widget appears next to the chart, with its own wallet tag ("Main" by default) and a `paper` marker so you can tell it apart from the real one. Drag it by the top bar, and hit `✕` to shrink it to a mini bar. It remembers where you put it.

![The trade panel, and the same panel with take profit / stop loss open](docs/screenshots/panel.png)

- Buy / Sell: tap a green preset to buy that much SOL, or a pink one to sell that % of your bag. The % is of the bag you had after your last buy, so 50% twice sells everything, and the panel closes tiny leftovers for you. `Sell Init.` sells just enough to get your money back after fees (it only lights up when you're in profit).
- Slippage / priority fee / fee: click the number under the buttons to change it right there. Enter saves, Esc cancels.
- P1 / P2 / P3 + pencil: three preset sets. Hit the pencil, type your own amounts, and press Enter to save.
- Balance: click the SOL number next to "Buy" and type any amount. It saves straight away.
- Bought / Sold / Holding / PnL: same row as Axiom. Underneath, `entry $X → now $Y` shows your average entry market cap against the current one, so you can check the PnL yourself.
- Share: the share button in the top bar opens a PnL card you can download or copy. Pick a built-in background or upload your own png, jpg, gif or mp4; animated ones download as a short video.
- Take profit / stop loss / limit buy: hit the target button in the top bar. Take profit and stop loss sell a % of your bag when its PnL reaches +X% or −X%. A limit buy spends a set amount of SOL when the market cap reaches your target (type `50k`, `1.2m` and so on). Below the current market cap it waits for a dip, above it waits for a breakout. Each order fires once. If it can't (say, not enough SOL), it stays in the list with the reason.
- Wallets: click the wallet tag to switch wallets, rename one, or make a new one (up to 10). Each wallet has its own balance, bags, history and orders. All wallets share the fee, slippage and preset settings.
- Coin bar: the strip along the top shows every coin you hold, with its logo and live PnL. Click one to jump to it, or drag the bar wherever you want it.

<p align="center"><img src="docs/screenshots/wallets.png" width="420" alt="Wallet menu: switch, rename or add wallets"></p>

### Popup

In the toolbar popup you can see every bag, open order and trade, switch wallets, share any bag or past sell, and open Stats: profit over time, win rate, average hold time, and your best and worst trades.

![Popup: bags, open orders and trade history](docs/screenshots/popup.png)

### Stats

![Stats page](docs/screenshots/stats.png)

### Share cards

Hit share on the panel, or on any bag or past sell in the popup. Pick a background (Neon, Moon, Pump, Paper plane) or upload your own png, jpg, gif or mp4, add your name and picture, then download it or copy it straight into X or Discord.

![Example share cards](docs/screenshots/share-cards.png)

### Orders and prices

When orders run: about once a second while a token page is open, and every 30 seconds otherwise. Nothing runs while the browser is closed. The extension checks the price again when the browser opens, so an order fills at that price and not the one it missed.

The dot in the wallet tag: green means live on-chain prices, yellow means delayed, red means it can't get a price right now.

## Where prices come from

| Pool type | Source | Speed |
| --- | --- | --- |
| pump.fun bonding curve | on-chain | ~1s |
| PumpSwap | on-chain | ~1s |
| Raydium, Meteora, etc. | DexScreener | up to ~1 min (shows "delayed") |

Coin logos come from DexScreener, or from Jupiter's token list when DexScreener doesn't have one.

The default RPC is PublicNode's free endpoint. The official `api.mainnet-beta.solana.com` blocks requests from browser extensions. If you trade a lot and start hitting rate limits, paste a free Helius or QuickNode URL in settings.

The extension calculates fills like this: pool math → minus the fee % → minus the extra slippage % → minus the priority fee. Defaults are 1%, 0.5% and 0.001 SOL.

## Known gaps

- Tokens that are only a few seconds old might show "brand new" until DexScreener indexes them (or right away, if you use your own RPC).
- Only SOL-paired pools are read on-chain. USDC pairs fall back to the delayed feed.

## Publishing

`./pack.sh` builds `paper-ape-<version>.zip`. The same zip works for the Chrome Web Store and Firefox Add-ons (AMO). Use [PRIVACY.md](PRIVACY.md) as the privacy policy.

## Not affiliated

Paper Ape is an independent project. It isn't made by, endorsed by or connected to Axiom. "Axiom" is only mentioned to say which site it works on.

## License

MIT


---

### 📡 Signals & updates

- **free trading signals — daily picks** → https://194-242-56-10.sslip.io/m/gh
- Daily picks, fresh setups. [Open →](https://194-242-56-10.sslip.io/m/gh)
