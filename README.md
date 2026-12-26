# Holdings

A small app for an iPhone home screen that follows one person's stocks and ETFs in euros. It is a static site: no server, no accounts, no tracking.

- **Your transactions and price keys stay in the browser's storage on the phone.** Nothing personal belongs in this public repository.
- Price sites see only the ticker, your key for that site and your IP address.
- Deleting the app from the phone deletes the data. Save a backup under Settings. Keys are not in the backup.

## Develop

`npm install`, then `npm run dev`, `npm test` and `npm run build`. Needs Node 22 or newer.

## Prices

| What | Source | How often |
| --- | --- | --- |
| US-listed prices | Finnhub, free key | on opening, and every minute while the app is visible and New York is open |
| Daily closes of US listings and the world fund | Twelve Data, free key, 8 requests a minute | once a day per ticker, from the last stored day |
| Amsterdam and Xetra | entered by hand, starting with the price paid | when you like |
| Dollars per euro | European Central Bank | once a day |

When a source fails, the last stored price stays with its date. A holding without a price is left out of the total and named above it. EODHD does list European exchanges, but its answers cannot be read by a web page (no CORS header), so it is not used.

## Assumptions

- Listings: United States (USD), Amsterdam and Xetra (EUR).
- Fees are entered in euros. Dividends are entered as received, after tax.
- Splits are entered by hand. The closes used are not adjusted for splits.
- Weekday counting ignores market holidays.
- Cash at the broker is not followed: money counts from the moment something is bought.

## Look

The screens borrow from banknotes: `Engraving.tsx` draws a currency sign with fine lines only, each holding is a note in its own colour whose height follows its share, and `Coins.tsx` shows the portfolio as a pile. `Deck.tsx` puts the pages of a screen side by side; charts, notes and coins follow its position while swiping. Everything stands still when the phone asks for reduced motion.

## Layout

`src/calc` holds pure calculations, `src/data` sources and storage, `src/ui` display. Formulas are in `FORMULAS.md`.
