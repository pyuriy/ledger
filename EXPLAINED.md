# How the Ledger code works

This describes the source in this repository. It is about the program, not about installing it. Install steps are in [README.md](README.md).

Ledger is one React page. In Docker, a small Node process serves that page and stores the ledger as one JSON file. There is no database, no account, and no separate API service.

## Two ways it runs

| How you start it | What keeps the entries |
| --- | --- |
| Docker, or `node server/index.mjs` after a build | The browser, and `/data/ledger.json` |
| `npm run dev`, or nginx serving `dist/` | The browser only |

The browser always keeps a copy. The file exists only when something answers `GET /api/ledger` and `PUT /api/ledger`. The nginx install in `install/rocky-install.sh` serves static files and does not run that API, so each visitor's browser is its own ledger.

## What starts the page

[src/main.tsx](src/main.tsx) finds `<div id="root">` in [index.html](index.html) and renders `LedgerApp` inside React strict mode. [vite.config.ts](vite.config.ts) lets imports that start with `@/` resolve to `src/`. Tailwind is applied from [src/styles.css](src/styles.css) by the Vite plugin. There is no router. Every screen is this one component.

`npm run build` typechecks with `tsc`, then Vite writes the static site to `dist/`.

## What the screen is made of

[src/components/budget/ledger-app.tsx](src/components/budget/ledger-app.tsx) is the page.

- The large number is this month's income minus this month's expenses.
- The arrows change `month`, a `YYYY-MM` string held in React state. Only entries whose date starts with that month are counted. The full list stays in memory.
- **Add income** and **Add expense** open [transaction-dialog.tsx](src/components/budget/transaction-dialog.tsx). The pencil on a row opens the same form with that row filled in. The trash icon deletes the row and a toast can put it back. **Clear this month** deletes every entry in the month being viewed and cannot be undone.
- The spending ring is [spending-chart.tsx](src/components/budget/spending-chart.tsx). It draws whatever slices `breakdown()` gives it. It does not read the store itself.
- **Categories** opens [category-dialog.tsx](src/components/budget/category-dialog.tsx).
- **Export** and **Import** sit on the Entries card.

Until the store has finished loading, the component renders a skeleton and does not show the sample month. That avoids a flash of seed data that is about to be replaced by the file.

## Where the entries live in the browser

[src/lib/budget/store.ts](src/lib/budget/store.ts) is a Zustand store. The persisted slice is `transactions`, `goal`, and `expenseCategories`, under the localStorage key `ledger-budget-v1`. `hydrated` is not persisted.

`skipHydration: true` means Zustand does not read localStorage during the first render. `LedgerApp` calls `useBudget.persist.rehydrate()` itself, then asks the server for the file. The order matters: the browser copy is loaded first, and the file replaces it when the file exists.

The first visit, with an empty store, starts from `buildSeed()`. That function builds eleven entries for the current calendar month, with ids that start with `seed-`. The page treats a month as sample data when every visible entry has that prefix, and offers **Clear sample**. A real entry in that month hides the offer. Clearing the sample does not remove other months.

Each change goes through a store action. The actions do not trust the form blindly:

- An amount must be a positive integer of cents, at most `999999999` (`$9,999,999.99`).
- A date must be a real `YYYY-MM-DD`. `2026-02-31` is rejected by `isISODate()`.
- An expense category must be one of the current spending categories. An income category must be `salary`, `freelance`, or `other`.
- A note is trimmed and cut at 80 characters. A goal name is cut at 40.

`addTransaction` assigns `crypto.randomUUID()` and `Date.now()`. `updateTransaction` keeps the id and the original `createdAt`.

## Money and dates

Amounts inside the program are integer cents. `$12.50` is `1250`. Nothing uses floating-point dollars for a total.

[src/lib/budget/format.ts](src/lib/budget/format.ts):

- `parseMoney()` accepts `12.50`, `12`, `$12.50`, and `1,250.00`. It allows at most two decimal places and at most seven digits before the decimal. Zero and a minus sign are rejected. The form asks for an expense or an income, so the sign is the type, not the number.
- `formatMoney()` prints CAD with `en-CA`, so a negative remaining balance uses the minus sign the rest of the page uses (`−`), not the hyphen from the formatter.
- `todayISO()`, `currentMonth()`, and `shiftMonth()` use the browser's local calendar. They do not use `toISOString()`, which is UTC and can land on the previous day in the evening in Canada.
- `formatMonth()` and `formatDay()` also build a local `Date` from the year, month, and day parts, for the same reason.

## How a month is added up

[src/lib/budget/calc.ts](src/lib/budget/calc.ts) is pure. It does not read the store.

- `inMonth()` keeps entries whose `date` starts with `YYYY-MM`.
- `totals()` sums income and expenses. Remaining is income minus expenses. There is no carry from last month.
- `breakdown()` groups one kind by category id, then looks up the label and colour. Slices are sorted by amount, then by label.
- `previewRemaining()` is what the add form shows before you save. It totals the month of the date you picked, ignores the row being edited, and adds the draft amount.

The savings bar is not a balance carried across months. `goalPct` is this month's remaining divided by the goal target, clamped from 0 to 100. If remaining is negative, the label reads **Over**. If remaining is past the target, it reads **Past goal**.

## Categories

The shapes are in [src/lib/budget/types.ts](src/lib/budget/types.ts).

A stored category is only `{ id, label }`. Colour and icon are added when the screen draws it. The seven built-in expense ids have fixed icons. Any other id uses a tag icon. Colours rotate through seven CSS variables, `var(--color-cat-1)` through `var(--color-cat-7)`.

Income categories are fixed: Salary, Freelance, Other. They are not stored in the file.

Spending categories start as Housing, Groceries, Transport, Dining, Utilities, Health, and Other.

- `addExpenseCategory()` trims the name to 40 characters, rejects a duplicate name ignoring case, and stops at 24 categories. The id is a slug of the name. A second category that would slug to the same id gets `-2`, `-3`, and so on. The new row is inserted before Other.
- `removeExpenseCategory()` refuses `other`. It also refuses a category that any expense, in any month, still uses. Change or delete those entries first.

`findCategory()` returns a display object. If an old entry names an id that is no longer in the list, the id itself is shown, so the row does not silently become Other.

## CSV

[src/lib/budget/csv.ts](src/lib/budget/csv.ts) turns the in-memory list into text and text back into rows. It does not write the ledger.

Export uses every entry, not only the month on screen. The file is sorted by date, then by `createdAt`. The category column is the label, so a spreadsheet shows `Groceries` rather than `groceries`. Fields that contain a comma, a quote, or a newline are quoted. The file starts with a UTF-8 BOM so Excel reads the accents correctly. The download name is `ledger-YYYY-MM-DD.csv`.

Import expects a header `date,type,amount,category,note`. `type` may be `income`, `expense`, `i`, or `e`. At most 5000 data rows are read. A bad line is reported and skipped. The rest can still be imported.

`importRows()` in the store does the write:

- It matches the category cell to an id or a label, ignoring case.
- An unknown spending name is added, with the same rules as the Categories dialog. If the list is already at 24, that row uses Other.
- An unknown income name is not added. Income categories cannot be created. That row counts as not added.
- A row is a duplicate when kind, amount, category id, note, and date all match an entry already present. The note match ignores case. Duplicates are not added, so importing the same file twice does not double the ledger.
- New rows get new ids. After a successful import the page switches to the month of the latest date in the file.

## The JSON file

On disk the ledger is one JSON object, not one file per entry. The browser shape and the file shape are different on purpose. The browser uses named fields. The file uses short arrays so a year of entries stays small.

A current file looks like this:

```json
{
  "v": 1,
  "goal": ["Emergency fund", 280000],
  "items": [
    ["seed-pay", "i", 384000, "salary", "2026-12-01", "Paycheque"]
  ]
}
```

`goal` is the name, then the target in cents. Each item is id, `i` or `e`, cents, category id, then `YYYY-MM-DD`. The note is the sixth field and is omitted when it is empty. `createdAt` is not stored. When the file is read, each row is given a falling stamp from its position so the original order can still be reconstructed.

If the spending list is not the original seven, the file also has `cats`, a list of `[id, name]`. The original list is left out.

[src/lib/budget/file.ts](src/lib/budget/file.ts) and [server/format.mjs](server/format.mjs) implement the same rules. The TypeScript module is what the page uses. The `.mjs` module is what Node uses, because the server is not compiled by Vite. If you change one, change the other.

`fromAny()` accepts two shapes:

- `v: 1` with `items` and optional `cats`.
- An older object with `transactions` and `goal: { name, targetCents }`.

A file that fails a check is rejected as a whole. One bad row does not load the rest. The checks are the same limits as the form, plus at most 50,000 entries. A missing `other` category is appended. More than 24 categories is rejected.

`toFile()` always writes `v: 1`. The server does that on the way to disk, so an older file is rewritten in the compact form the next time it is loaded.

## How a change reaches the file

[src/lib/budget/remote.ts](src/lib/budget/remote.ts) is the only module that calls the network.

`fetchLedger()`:

- `200` and a readable body become the store.
- `404` means there is no file yet. The function returns `null`. The page then uploads whatever the browser currently has, which on a first visit is the sample month.
- Anything else, including the server being absent, returns `undefined`. The page keeps the browser copy and does not subscribe to later saves. That is why `npm run dev` and the nginx install do not create `ledger.json`.

When the fetch did get an answer, `LedgerApp` subscribes to the store. Any new `transactions`, `goal`, or `expenseCategories` calls `queueSave()`. The UI state, such as which month is open, is not saved.

`queueSave()` keeps only the latest snapshot. If a save is already in flight, the next change replaces `pending` instead of starting a second request. When the request finishes, a newer snapshot is sent if one arrived. A failed request puts that snapshot back into `pending` and stops. The browser copy is still there, so the next successful change sends the current list, not a patch.

The cleanup on the effect unsubscribes. A remount does not leave two writers.

## The Node server

[server/index.mjs](server/index.mjs) is one `http` server. It does not use Express.

| Request | Result |
| --- | --- |
| `GET /api/ledger` | The file, or `404` if it is missing or not valid |
| `PUT /api/ledger` | Parse, check, write, answer `{ "ok": true }` |
| `GET /` and other pages | A file from `dist/`, or `index.html` if the path is not a file |
| `GET /assets/...` | The built file only. A missing asset is `404`, not the HTML page |

`PORT` defaults to `80`. `STATIC_ROOT` defaults to `/app/dist`. `DATA_FILE` defaults to `/data/ledger.json`.

`saveLedger()` writes `ledger.json.tmp` in the same directory and then renames it over `ledger.json`. The rename replaces the old file in one step, so a reader does not see a half-written file. The body is limited to 16 MB.

Static paths reject `..` and a null byte. The resolved path must stay under `STATIC_ROOT`.

The API has no password. Anyone who can open the site can read and replace the file.

## Docker

[Dockerfile](Dockerfile) builds the page in one stage and keeps only `dist/` and `server/` in the final image. The process is `node server/index.mjs`.

[compose.yaml](compose.yaml) publishes host port `8080` to container port `80` and bind-mounts `./data` on `/data`. The file you can open is `data/ledger.json` next to the clone. Removing the container does not remove that folder. Removing the folder, or deleting the JSON file, does.

`VOLUME /data` in the Dockerfile is a fallback. The compose file and the documented `docker run -v` command are what attach the host folder.

## A request, end to end

You add a $12.50 grocery entry dated today.

1. The form calls `parseMoney("12.50")`, which returns `1250`, and checks that a category and a real date are set.
2. `addTransaction()` appends the entry to the Zustand array.
3. Zustand writes the new array to `localStorage` under `ledger-budget-v1`.
4. The subscription sees a new `transactions` array and calls `queueSave()`.
5. `toFile()` turns the whole ledger into the compact JSON object.
6. `PUT /api/ledger` sends that object.
7. The server runs `fromAny()`, then `toFile()` again, then renames the temp file onto `/data/ledger.json`.
8. React renders again. `inMonth()` keeps today's month, `totals()` subtracts `1250` from the remaining balance, and `breakdown()` adds `1250` to Groceries.

Editing, deleting, changing the goal, changing categories, and importing CSV all follow the same path once the store has changed. The server never edits a single row. It replaces the whole file.
