# vault.

Track a Pokémon card collection by where it's physically stored. Raw cards,
graded slabs and sealed product live in **portfolios** (a bin, binder or
shelf), and portfolios can hold other portfolios, like `Sealed → Bin 1, 2, 3`.
Every portfolio has a QR code: stick it on the bin, scan it with your phone,
and tap − or + to update what's inside.

Built with Next.js 16 and [ui-sdk](https://ui-sdk.dev) components, styled to
match the cards page on joshtlee.com.

## Getting started

```bash
npm install
npm run seed   # optional: demo data (placeholder prices) with Sealed → Bin 1–3, slabs and a binder
npm run dev
```

Open http://localhost:3000.

## Using it

- **Portfolios**: create one with "New portfolio" on the Collection page (or the folder icon in the top bar). Choose "Inside" to nest it
  under another. A parent's page totals everything in its sub-portfolios, and
  can list their items too.
- **Purchases**: each product shows once in a spot, and every time you bought
  it is a purchase with its own date, quantity and price, like Collectr. The
  list and grid show the average paid ("Avg cost $90.00" for one ETB at $85
  and one at $95); open the item to see, add, edit or remove each purchase.
  Adding a product that's already in that spot adds a purchase to it. The
  quantity stepper adds at the last price paid (dated today) and takes from
  the newest purchase first. Slabs are each their own item. Older data with a
  product listed more than once gets a "Combine duplicates" button on `/import`.
- **Images**: paste a card, slab or product image URL (or a path under
  `public/`, like `/images/slabs/…`) into an item. Raw cards show in a
  toploader, slabs and sealed product show as their photo. Click any card to
  open it with a holo tilt and its market data.
- **Graded slabs**: a PSA or TAG card given a plain card image is shown in a
  real photographed slab (`public/images/slab-templates/`, made from the
  photos on joshtlee.com/cards by `scripts/make-slab-templates.py`) with its
  label printed on: set, name, number, grade and cert, plus a barcode (PSA) or
  QR code (TAG). Other graders get a drawn slab; a slab photo is shown as is.
- **3D slabs**: the card viewer shows a replica of the real holder in WebGL
  (three.js, loaded only when a slab is opened). PSA is 81.5 × 137.6 × 6.3 mm
  and TAG is 79.4 × 133.4 × 7.25 mm. Every part sits where it does on a
  straight-on photo of a real slab, measured in that photo's pixels. The case
  is solid acrylic that refracts and reflects a studio's lights.
  - **PSA**: the moulding (stippled frame, stepped grooves, card sleeve) comes
    from the PSA photo's alpha channel, which records how much light the
    plastic scatters. A glossy layer with a height map makes it glint as it
    turns.
  - **TAG**: the clear rim comes from the TAG photo. The black insert is drawn
    as vector artwork: label, plate, white-on-black QR code, grade, slots and
    the embossed mark.
  - **Labels**: printed in Open Sans (PSA) and Jost / Roboto Slab (TAG); the
    fonts are in `public/fonts` with their licences. The surface maps are
    built by `scripts/make-slab-models.py`.
  - **Card**: sits in the middle of the case with holographic foil that shifts
    and glints toward the light. A PSA or TAG slab photo has its card cut out
    and put in the replica.
  - **Backs**: modelled from photos of real slab backs. PSA's label back has
    the black band with the PSA mark pressed into it, the silver foil shield
    tab, a QR code for the cert and a white strip with a barcode and the cert
    number. TAG's label reads mirrored through the clear film it's printed on,
    with the grey back of the QR sticker where the code is. The card back is
    the real Pokémon card back.
  - **Controls**: drag, flick or use the arrow keys to turn it; Enter flips
    it, Home sets it straight. Browsers without WebGL get a flat CSS slab.
- **Live prices**: in "Add item", search "Find card" (like `mew ex 205`) to
  link a raw card to the [Pokémon TCG API](https://pokemontcg.io). It fills in
  the details and image, and its market value follows the TCGplayer market
  price for the variant you pick. Prices refresh when you open the app and
  they're over 6 hours old, or with "Refresh prices". Each refresh keeps one
  price per day, so the card viewer can chart history and the panel can show
  the change over the past 7 days.
- **Sealed product**: choose Sealed in "Add item" and search "Find product"
  (like `151 etb` or `evolving skies booster box`). It searches TCGplayer's
  whole sealed Pokémon catalog, fills in the name, set, product type and photo,
  and the market value follows TCGplayer's market price.
- **MSRP + tax**: for sealed product, buttons under the prices fill "Paid
  (each)" with the MSRP plus your sales tax, the MSRP alone, or tax on what you
  typed. MSRP goes by product type (Pokémon Center ETBs have their own). Set your
  tax rate and adjust MSRPs under "Set your sales tax · edit MSRPs"; they're
  saved with your collection. The starting MSRPs are typical US prices.
- **What isn't live**: there are no prices for graded slabs, so you set those
  values yourself. A linked slab still shows its raw card's price as a
  reference. TCGplayer's market price is for near mint
  copies, whatever condition you record.
- **Performance**: the Collection page charts your whole collection's market
  value over time, with what you paid as a dashed line; each portfolio's page
  charts just that portfolio (and what's inside it). Pick 1W, 1M, 3M, 1Y or
  All; hover, tap or use the arrow keys to read any day. Items count from the
  day you added them at their current quantity: live-priced items follow their
  recorded daily prices, others keep their current value. The change shown is
  market gain, so adding an item at what you paid doesn't count as growth.
  Removed items aren't in the history.
- **Items**: "Add item" on a portfolio page. Pick Raw card, Graded or Sealed;
  the form shows the fields for that type (condition, grading company and
  grade, or product type). Use "Edit or move" in an item's ⋯ menu to change it
  or move it to another bin. Tap a row in the list to open the card.
- **Deleting several**: press "Select" above a list, tick items (tap a row,
  or "Select all" for everything shown), then Delete. You confirm once, and
  the toast that follows has Undo.
- **Quick changes**: the − and + steppers save after a short pause. Taking the
  last one out removes the item, with Undo in the toast that appears.
- **QR labels**: "QR code" on a portfolio shows the code, lets you copy the
  link or download an SVG, and "Print label" opens a 3.5 × 2 in label.

## Scanning from your phone

The QR code holds the address you opened the app at. For a phone to reach it,
run the app somewhere your phone can see (your computer's LAN address, or a
deployment) and set the public address before printing labels:

```bash
NEXT_PUBLIC_APP_URL=http://192.168.1.20:3000 npm run dev
```

## Pricing API

The app calls `api.pokemontcg.io` from the server. It works without a key at
lower rate limits; for more, get a free key at https://dev.pokemontcg.io and
set it:

```bash
POKEMONTCG_API_KEY=your-key npm run dev
```

The API sometimes answers with server errors; requests are retried, and if
prices can't be fetched, the last known values are kept.

Sealed product comes from [TCGCSV](https://tcgcsv.com), which publishes
TCGplayer's catalog and prices once a day. Following its usage guidelines, the
app doesn't call it for each search: it searches `lib/data/sealed-catalog.json`,
a snapshot of every sealed product and its market price. Linked items' prices
are fetched only when TCGCSV has published a newer build, one request per set.
Rebuild the snapshot now and then to pick up new products (it takes about a
minute, and does nothing if it's already current):

```bash
npm run catalog:sealed
```

## Deploying to Vercel

1. In Vercel, **Add New → Project**, import `joshlee247/collection` and deploy. The
   first deploy shows the login page and won't let anyone in yet; that's expected.
2. **Storage → Create Database → Neon (Postgres)**, and connect it to this project.
   That sets `DATABASE_URL`. The app creates its tables on first use.
3. **Settings → Environment Variables**: add `APP_PASSCODE` (your passcode) and
   `SESSION_SECRET` (any long random string), then redeploy.
4. Open the site, sign in, and print fresh QR labels from it, since labels
   carry the address they were printed from.

To copy an existing local collection into the database, pull the connection
string (Vercel → Storage → your database → `.env.local`) and run:

```bash
DATABASE_URL="postgres://…" npm run db:import -- data/collection.json
```

**The passcode lock is switched off for now** (`PASSCODE_REQUIRED` in
`lib/session.ts`): anyone with the site's address can open, change and delete
the collection, and `/login` just goes home. Set it back to `true` and
redeploy to require `APP_PASSCODE` again. With the lock on, a deployment
without a passcode stays locked, and locally the app runs without a login
unless you set `APP_PASSCODE`.

## Adding a purchase from an order email

On `/import`, **Add from an order email** has the iPhone Shortcut recipe and a copy button for
the model prompt. Share the order text, or copy it. The Shortcut uses **Use Model** with
**On-Device**. That needs Apple Intelligence on iOS 26 or later, on an iPhone 15 Pro, iPhone
15 Pro Max, iPhone 16 or later, iPhone Air, or iPhone Duo. Do not choose Cloud, Cloud Pro, or
Extension Model (ChatGPT).

The raw email, subject, sender, addresses, payment details, and order number stay on the phone.
The Shortcut posts only `text` and `orderHash` to `POST /api/import/email`. A later confirm
POST may also send `confirm`. `text` is the model output after the order-number line is
removed: retailer, date, tax rate, and one item line per product with the pre-tax unit price.
The server adds that tax rate to each unit price and leaves shipping out. `orderHash` is a
SHA-256 hash of IMPORT_WRITE_KEY plus the order number, made on the phone. That route needs
`IMPORT_WRITE_KEY` (at least 32 random characters). If the key is unset, the route refuses
every request. The Shortcut sends `Authorization: Bearer …`. Do not put the key in the query
string, the repo, or the `/import` page.

Use Model Output stays on Text. On-Device Dictionary output is not reliable. A very long email
can exceed the on-device model's input limit; one macOS test stopped near 40,000 characters.

Sealed products only, including poster, binder, tech sticker, and super-premium collections
and ex boxes, plus anything that matches the sealed catalog. A second run of the same hash
adds nothing. New products go to top-level Sealed; products already in the collection stay
where they are. Purchase notes keep the retailer name and do not store the order number.

Shortcut recipe, one action per step:

1. Create a shortcut and name it **Add order to vault**.
2. Open Details and turn on **Show in Share Sheet**.
3. Tap Receive and leave Text on.
4. Tap the no-input control and choose **Get Clipboard**.
5. **Use Model**. Model: On-Device. Output: Text. Follow Up: off. Paste the prompt, then insert Shortcut Input.
6. **Split Text**. Input: the Use Model response. Split by: New Lines.
7. **Get Item from List**. List: Split Text. Get: First Item. That item is the order number.
8. **Replace Text**. Input: the Use Model response. Turn Regular Expression on. Find: `^[^\n]*\n?`. Replace With: leave empty.
9. **Text**. First line: IMPORT_WRITE_KEY. Second line: the First Item from step 7.
10. **Generate Hash**. Input: that Text. Type: SHA256.
11. **Dictionary**. Key `text`: the Updated Text from step 8. Key `orderHash`: the Hash.
12. **Get Contents of URL**. URL: `https://collection-omega-two.vercel.app/api/import/email`. Method: POST. Header Authorization: Bearer, a space, then IMPORT_WRITE_KEY. Request Body: JSON, set to the Dictionary.
13. **Get Dictionary from Input**. Input: Contents of URL.
14. **Get Dictionary Value**. Key: `message`.
15. **Show Alert**. Text: that Dictionary Value.
16. **Get Dictionary Value**. Key: `status`.
17. **If**. Input: that status. Condition: is. Value: `needsReview`.
18. **Choose from Menu**. Options: Add, and Don't add.
19. Under Add, **Dictionary** with the same `text` and `orderHash`, plus `confirm` true.
20. Under Add, **Get Contents of URL** with the same URL, method, header, and this Dictionary.
21. Under Add, **Get Dictionary from Input**. Input: Contents of URL.
22. Under Add, **Get Dictionary Value**. Key: `message`.
23. Under Add, **Show Alert**. Text: that Dictionary Value.
24. Under Don't add, add no actions.

Prompt:

```
Read this order email. Reply with only these lines and nothing else. No blank lines.
First line: the order number only.
retailer: the store name
date: YYYY-MM-DD, or none if the email has no date
taxRate: sales tax as a percent, like 8.25. If the email shows tax dollars and a merchandise subtotal, taxRate is tax divided by subtotal times 100. If there is no tax, write 0. Do not write the dollar tax or the subtotal.
item: product name | quantity | unit price | sealed or other
Write one item line for every product. unit price is the price before tax, with no dollar sign. Do not add shipping. sealed means a sealed Pokemon TCG product, including elite trainer box, booster box, booster bundle, booster pack, tin, blister, poster collection, binder collection, tech sticker collection, super-premium collection, ex box, or collection box. other means a single, slab, plush, or anything else.
Do not include addresses, payment details, email, shipping, or the order number after the first line.

Order text:
```

```bash
# Local only. Use a throwaway key; never commit it.
IMPORT_WRITE_KEY="replace-with-32-or-more-random-characters" npm run dev
```

## Importing what you paid

On the deployed site, sign in, open `/import` and upload a CSV of your sealed
purchases: one row per purchase, with **Product**, **Date acquired**, **Qty**
and **Paid (each)** columns (Set and Notes are optional, and summary lines
above the header row are skipped). "Check file" shows what will change; nothing
is saved until you press Import.

- Each product becomes one item with every purchase listed on it at its own
  price and date; the row shows the average paid, and the performance chart
  counts each purchase from the day it was bought. Same-day purchases at the
  same price are one purchase.
- Products are found by name: Collectr's products first, then TCGplayer's
  sealed catalog. Found products are linked for live prices.
- A product already on the site (from the Collectr import, an earlier import
  that made one row per purchase, or linked to the same TCGplayer product)
  takes the file's purchases and stays in the bin it was in.
- Importing the file again replaces the file's purchases instead of adding them
  twice, and keeps purchases you've added on the site since. A purchase you've
  since given a price or date in the file replaces the one without.
- After this, the Collectr import leaves those products alone.

Keep the CSV out of this repository (it's public). From the command line:

```bash
npm run import:purchases -- purchases.csv --dry-run   # see what would change
DATABASE_URL="postgres://…" npm run import:purchases -- purchases.csv
```

## Importing from Collectr

`imports/collectr-sealed.json` holds the sealed products from the Collectr
showcase (the 30 highest-value products). On the deployed site, sign in and
open `/import`, then press Import. From the command line:

```bash
# Locally (data/collection.json):
npm run import:collectr -- imports/collectr-sealed.json
# Into the deployed database:
DATABASE_URL="postgres://…" npm run import:collectr -- imports/collectr-sealed.json
```

Running it again updates quantities and prices instead of adding duplicates,
and leaves items where you've moved them. Collectr's product ids are
TCGplayer's, so imported products are linked and follow live prices. Purchase prices aren't in Collectr's
showcase, so they're left blank.

## Asking an AI about it

The collection has plain-text exports made for LLMs such as Claude or Grok:

| URL               | What it is                                                                 |
| ----------------- | -------------------------------------------------------------------------- |
| `/llms.txt`       | What the site is and where its data is ([llmstxt.org](https://llmstxt.org)) |
| `/collection.md`  | Every holding as Markdown: totals, signals, and a table per section        |
| `/api/collection` | The same data as JSON                                                      |

Add `?section=singles`, `graded` or `sealed` to the last two for one section.
Each holding has its copies, what was paid, the market price, value, gain,
multiple, share of the collection, 7, 30 and 90 day price change, days held,
TCGplayer low and mid prices, and for sealed product its market price against
MSRP.

Give an AI tool the link and ask, for example: "Read
https://your-site/collection.md. Which holdings would you sell, and why?"

These exports show what you paid, and they follow the app's lock: with the
passcode off, anyone with the link can read them. With the passcode on, set
`LLM_READ_KEY` to a long random string (16 characters or more) and add
`?key=…` to the link you give the AI tool. The key opens these exports and
nothing else. Search engines are asked not to index them.

## Data

Deployed, everything is stored in Postgres (`DATABASE_URL`). Locally, without
a database, it's stored in `data/collection.json` (ignored by git). Set
`COLLECTION_DATA_FILE` to keep it elsewhere, and back that file up. Signing in
with `APP_PASSCODE` keeps a device signed in for 180 days.

## Scripts

| Command             | What it does                         |
| ------------------- | ------------------------------------ |
| `npm run dev`       | Development server                   |
| `npm run build`     | Production build                     |
| `npm start`         | Serve the production build           |
| `npm test`          | Unit and interface tests (Vitest)    |
| `npm run typecheck` | TypeScript                           |
| `npm run seed`      | Write demo data (`--force` replaces) |
| `npm run catalog:sealed` | Rebuild the sealed product catalog |
