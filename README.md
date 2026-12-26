# Holdings

A small app for an iPhone home screen that follows one person's stocks and ETFs in euros. It is a static site: no server, no accounts, no tracking.

- **Your transactions and price keys stay in the browser's storage on the phone.** Nothing personal belongs in this public repository.
- Price sites see only the ticker, your key for that site and your IP address.
- Deleting the app from the phone deletes the data. Save a backup under Settings. Keys are not in the backup.
- The phone keeps the app itself too, so it opens without a connection and shows the last known prices. `offline.js` does this. A new version is used as soon as there is a connection.

## Develop

`npm install`, then `npm run dev`, `npm test` and `npm run build`. Needs Node 22 or newer.

## Prices

One free Twelve Data key is enough for US listings. A Finnhub key makes them faster.

| What | Source | How often |
| --- | --- | --- |
| Current US prices | Finnhub, free key, if there is one | on opening, and every minute while the app is visible and New York is open |
| US prices by the minute, for the past week | Twelve Data, free key | on opening, and every ten minutes while New York is open |
| Daily closes of US listings and the world fund | Twelve Data, free key | once a day per ticker, from the last stored day |
| Five years of closes, splits worked in | Twelve Data, free key | when a share is opened. Kept in memory only |
| Amsterdam and Xetra | entered by hand, starting with the price paid | when you like |
| Dollars per euro | European Central Bank | on opening, and once more after the rate of the day appears |

Twelve Data allows 8 free requests a minute and 800 a day. `Budget` in `refresh.ts` counts them, and the rest follows a minute later.

When a source fails, the last stored price stays with its date. A holding without a price is left out of the total and named above it. EODHD does list European exchanges, but its answers cannot be read by a web page (no CORS header), so it is not used.

## Assumptions

- Listings: United States (USD), Amsterdam and Xetra (EUR).
- Fees are entered in euros. Dividends are entered as received, after tax.
- Splits are entered by hand. The closes used for your money are not adjusted for splits.
- Market holidays count as weekdays, in charts too.
- Cash at the broker is not followed: money counts from the moment something is bought.

## Look

Black for the ground, blue for the surfaces and copper, from the euro cents, for about a tenth: the sign, the coin, the main button and the open tab. Sizes follow the tokens at the top of `styles.css`. `Engraving.tsx` draws a currency sign with fine lines only. Each holding is a note whose height follows its share, with a light of its own, in tints of copper and blue, that its coins share. Green and red are kept for gain and loss.

`Deck.tsx` puts the pages of a screen side by side; charts, notes and coins follow its position while swiping. `Chart.tsx` holds the words and buttons of a chart, `plot.ts` draws it. `Coins.tsx` shows the portfolio as a pile. Everything stands still when the phone asks for reduced motion.

## Layout

`src/calc` holds pure calculations, `src/data` sources and storage, `src/ui` display. Formulas are in `FORMULAS.md`.
