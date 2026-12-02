# Ledger

A monthly budget in Canadian dollars. The large number is what is left this month: income minus expenses. It updates as soon as you add, edit, or delete an entry.

This repository is a standalone web app. You can run it in Docker, with entries kept in a `data` folder you can open, or serve it from a Rocky Linux host. There is no account.

## Using Ledger

Open the site in a browser. The first visit fills the current month with sample entries so you can see the balance move. Those samples are not your real money.

### Remaining balance

- The hero figure is this month's income minus this month's expenses, in CAD.
- Dark ink means money is left. Clay red means the month is overspent.
- **Income**, **Spent**, and **To goal** sit under the balance. If you are past the savings target, that third figure reads **Past goal**. If the month is overspent, it reads **Over**.

### Months

Use the arrows beside the month name. Only the month you are looking at is counted. Adding an entry on a date in another month switches the view to that month.

### Add, edit, and delete

- **Add income** and **Add expense** are at the top on a wide screen, and in the bar at the bottom on a phone.
- Enter an amount in dollars (for example `12.50`), pick a category, add an optional note, and set the date. The form shows what the remaining balance would become before you save.
- In **Entries**, the pencil edits a row and the trash icon deletes it. A short notice lets you undo a delete. **Clear this month** removes every entry in the month you are viewing and cannot be undone. Other months stay.
- Filter the list with **All**, **Income**, or **Expenses**. Rows are grouped by date.
- **Export** downloads every entry, in every month, as a CSV file. **Import** adds rows from a CSV file. A row that matches an entry already here is skipped. The first row must be `date,type,amount,category,note`. `type` is `income` or `expense`. `amount` is dollars, such as `12.50`. `category` is the name, such as `Groceries`. A spending category that is not already in the list is added.

### Spending chart

Expenses for the month are shown as a ring and as bars by category, with the dollar amount and the share of spending.

### Savings goal

The goal starts as **Emergency fund** with a target of $2,800.00. **Edit goal** changes the name and the target.

The bar compares this month's remaining balance with that target. It is not a running total across months. An empty month has not moved the goal. An overspent month puts the goal on hold.

### Categories

Expense categories start as Housing, Groceries, Transport, Dining, Utilities, Health, and Other. **Categories**, on the Spending card, adds a name or removes one that has no entries. Other cannot be removed. Income stays Salary, Freelance, and Other.

Internet belongs under Utilities. It is not its own category.

### Where entries are saved

Entries and the goal are saved in the browser that opens the site, under the storage name `ledger-budget-v1`.

When Ledger is running in Docker, that browser copy is also written to `data/ledger.json` in the folder where you started it. The container sees that folder as `/data`. Another browser on the same site reads the same file. Rocky Linux hosting without Docker has no such folder: entries stay in the browser only, and nothing is sent to that host.

The Docker file is still plain text, but it does not repeat a name for every field. A current file looks like this:

```json
{"v":1,"goal":["Emergency fund",280000],"items":[["seed-pay","i",384000,"salary","2026-12-01","Paycheque"]]}
```

`goal` is the name, then the target in cents. Each item is id, `i` for income or `e` for expense, amount in cents, category, then `YYYY-MM-DD`. A note is added at the end only when there is one. If you add or remove a spending category, the file also stores `cats`, a list of `[id, name]`. The original seven categories are left out. An older file that still says `transactions` is read and rewritten in this form the next time the site loads it. The file holds up to 50,000 entries, which is decades at 100 a month.

They remain after a refresh or after you close the tab. Clearing that browser's site data on a Rocky host, or opening Ledger in another browser there, starts from an empty ledger. In Docker, another browser on the same site sees `data/ledger.json`. Removing the container does not remove that folder. Deleting `data/ledger.json` does.

Amounts are stored in cents so totals stay exact. Anyone who can open the Docker site can read and change the saved ledger. There is still no account.

## Run with Docker

These commands work with Docker Desktop and with Docker Engine. The container serves the pages and writes the ledger to `data/ledger.json` next to the clone. Your computer uses port 8080. The process inside the container uses port 80. The first build downloads the Node.js image, so the machine needs internet.

On Docker Desktop, start the app first and wait until the whale icon is steady. On Windows, use PowerShell. On Mac or Linux, use a terminal.

### Build and run

```bash
git clone https://github.com/pyuriy/ledger.git
cd ledger
mkdir -p data
docker build -t ledger .
docker run -d --name ledger -p 8080:80 -v "$(pwd)/data:/data" ledger
```

Open [http://localhost:8080](http://localhost:8080). The first visit writes the sample month into `data/ledger.json`. Open that file in any text editor. Later visits, including from another browser on this computer, read the same file.

On Windows PowerShell, use `-v "${PWD}/data:/data"`. On a host with SELinux, add `:Z`, as in `-v "$(pwd)/data:/data:Z"`.

The same folder, using Compose. `compose.yaml` mounts `./data` on `/data`:

```bash
mkdir -p data
docker compose up --build -d
```

### Stop, start, and remove

Stop the container. The `data` folder stays.

```bash
docker stop ledger
```

Start that same container again:

```bash
docker start ledger
```

Stop it and delete the container. `data/ledger.json` stays.

```bash
docker rm -f ledger
```

Run a new container on the same folder:

```bash
docker run -d --name ledger -p 8080:80 -v "$(pwd)/data:/data" ledger
```

With Compose, stop and remove the container. The `data` folder stays:

```bash
docker compose down
```

### Run it again after a change

```bash
git pull
docker rm -f ledger
docker build -t ledger .
docker run -d --name ledger -p 8080:80 -v "$(pwd)/data:/data" ledger
```

Or, with Compose:

```bash
git pull
docker compose up --build -d
```

### If you already used the named volume

Older instructions stored the file in a Docker volume named `ledger_ledger-data`, which does not appear as a normal folder. Copy it into `data` once:

```bash
mkdir -p data
docker run --rm -v ledger_ledger-data:/from -v "$(pwd)/data:/to" alpine cp -a /from/. /to/
```

Then start Ledger with the `data` folder, as above. If `docker volume ls` does not list `ledger_ledger-data`, there is nothing to copy.

### If the page does not open

```bash
docker ps
docker logs ledger
```

`ledger` should be listed, with `0.0.0.0:8080->80/tcp`. If another program already uses 8080, map a free port on the left and keep the same folder. This example uses 8090:

```bash
docker rm -f ledger
docker run -d --name ledger -p 8090:80 -v "$(pwd)/data:/data" ledger
```

Then open [http://localhost:8090](http://localhost:8090). With Compose, change the left side of `"8080:80"` in `compose.yaml` and run `docker compose up -d` again.

## Install on a standalone Rocky Linux host

For a Rocky Linux 8, 9, or 10 host, x86_64 or aarch64, with sudo. The host only serves the pages. Each visitor's entries stay in that visitor's browser.

You need Node.js 22 or newer to build. Rocky Linux 10 has it in AppStream. Rocky Linux 8 and 9 have it as the `nodejs:22` module stream. nginx serves the built files on port 80.

### 1. Install git, nginx, and Node.js 22

```bash
sudo dnf install -y git nginx
```

Rocky Linux 10:

```bash
sudo dnf install -y nodejs npm
```

Rocky Linux 9 or 8:

```bash
sudo dnf module enable -y nodejs:22
sudo dnf install -y nodejs npm
```

If `dnf module list nodejs` does not show stream 22, use NodeSource instead:

```bash
curl -fsSL https://rpm.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh
sudo bash /tmp/nodesource_setup.sh
sudo dnf install -y nodejs
```

Check the version. It must be 22 or newer:

```bash
node --version
npm --version
```

### 2. Clone and build

```bash
git clone https://github.com/pyuriy/ledger.git
cd ledger
npm install
npm run build
```

`npm run build` writes a static site into `dist/`.

### 3. Publish the site and turn on nginx

```bash
sudo mkdir -p /var/www/ledger
sudo find /var/www/ledger -mindepth 1 -delete
sudo cp -r dist/. /var/www/ledger/
sudo restorecon -RF /var/www/ledger
sudo cp install/ledger.conf /etc/nginx/conf.d/ledger.conf
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
```

`install/ledger.conf` listens on port 80 as the default site, so `http://<host>/` is Ledger rather than the nginx welcome page.

If `nginx -t` reports a duplicate default server, comment out the stock `server { listen 80; ... }` block in `/etc/nginx/nginx.conf`, then run `sudo nginx -t` and `sudo systemctl reload nginx` again.

Do not copy with `cp -a`. That keeps the home-directory SELinux label, and nginx is then denied. `restorecon` puts `/var/www/ledger` back to `httpd_sys_content_t`.

### 4. Open the firewall

Skip this if firewalld is not running.

```bash
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --reload
```

Open `http://<host>/` from a browser on the same network. Entries you add are stored in that browser, not on the server.

### One-step installer

From a clone, as a normal user with sudo (not as root):

```bash
chmod +x install/rocky-install.sh
./install/rocky-install.sh
```

The script does the steps above. Run it again after `git pull` to rebuild and replace `/var/www/ledger`.

### Update

```bash
cd ledger
git pull
npm install
npm run build
sudo find /var/www/ledger -mindepth 1 -delete
sudo cp -r dist/. /var/www/ledger/
sudo restorecon -RF /var/www/ledger
```

### Work on it without nginx

```bash
npm run dev
```

Then open `http://<host>:8080/`. This is a development server. It is not the install used by nginx.

## What is in this repository

How the source fits together is in [EXPLAINED.md](EXPLAINED.md).

| Path | What it does |
| --- | --- |
| `EXPLAINED.md` | How the code works |
| `src/main.tsx` | Starts the page |
| `src/components/budget/ledger-app.tsx` | Balance, month switcher, goal, chart, entry list |
| `src/components/budget/transaction-dialog.tsx` | Add and edit form |
| `src/components/budget/spending-chart.tsx` | Spending chart |
| `src/lib/budget/store.ts` | Entries, goal, and browser save |
| `src/lib/budget/remote.ts` | Loads and saves the Docker ledger file |
| `src/lib/budget/types.ts` | Categories and data shapes |
| `src/lib/budget/format.ts` | Money and dates, in CAD |
| `src/lib/budget/calc.ts` | Month totals and category breakdown |
| `src/lib/budget/csv.ts` | Export and import of entries as CSV |
| `src/styles.css` | Layout and colours |
| `public/favicon.svg` | Tab icon |
| `Dockerfile` | Builds the image; the ledger file is `/data/ledger.json` |
| `compose.yaml` | Docker Compose service on port 8080, bind-mounted folder `data` |
| `server/index.mjs` | Serves the site and writes `/data/ledger.json` |
| `server/format.mjs` | Compact JSON for the ledger file |
| `src/lib/budget/file.ts` | Reads that file back into the page |
| `install/ledger.conf` | nginx site for Rocky Linux |
| `install/rocky-install.sh` | Rocky Linux installer |

Packages: React, Zustand (with persist), Recharts, Radix Dialog and Alert Dialog, Sonner, and Lucide icons. Display type is Fraunces. Body type is Source Sans 3. Both are loaded from Google Fonts when the browser can reach the internet.
