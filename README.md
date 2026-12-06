# Alderline

Reliability desk for a sample steel mill, River Works. It tracks tagged assets, break-fix and planned work, the preventive schedule, spare parts, purchase orders, and a replace / watch / run call from age and condition.

Everyone who opens the app against the same server sees the same plant. **Restore sample plant** puts the original mill back for everyone.

There is no sign-in yet. Do not put real plant data on a public address until login is added. The shared ledger is open to anyone who can reach the server.

## Run on your computer

No account and no database install.

```bash
npm install
npm run dev
```

The desk is at `http://127.0.0.1:8080`. The ledger is a file at `data/alderline` (Postgres, embedded). It stays when you stop the dev server. Two browser windows on that address share it. A change in one window shows in the other within a few seconds.

Leave `DATABASE_URL` unset for this mode.

If this browser used an older Alderline that saved only on this computer, the desk offers to copy that private ledger onto the shared one. The old copy stays in the browser until you clear site data.

## Deploy on Vercel and Neon

This is the setup to use when the desk should stay up on the internet. Vercel runs the app. Neon hosts the Postgres database. Both have a free tier. You need three things you already can create yourself:

1. The GitHub account that holds this repository.
2. A [Neon](https://neon.tech) account.
3. A [Vercel](https://vercel.com) account. Sign in with GitHub.

You do not create those here. The values you must copy yourself:

| What           | Where it comes from                                                                                             | Where it goes                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL` | Neon → your project → **Connect** → connection string. Choose the **pooled** string and keep `sslmode=require`. | Vercel → Project → Settings → Environment Variables. Enable it for Production, Preview, and the build. |

No other secret is required for the ledger.

### Neon

1. Create a project. The default database name is fine.
2. Open **Connect**.
3. Copy the **pooled** connection string. It looks like `postgresql://USER:PASSWORD@ep-….aws.neon.tech/neondb?sslmode=require`.
4. Keep that string private. Do not commit it and do not paste it into the README.

### Vercel

1. **Add New Project** and import this GitHub repository.
2. Before the first deploy, add the environment variable `DATABASE_URL` with the Neon string. It must be available **during the build**. The build command runs the database migrations.
3. Framework preset can stay as the detected one. Install command: `npm install`. Build command: `npm run build`. The repository's `vercel.json` already sets both.
4. Deploy.
5. Open the URL Vercel gives you. You should see the River Works sample: assets, work orders, parts, and purchase orders.
6. Open that URL in a second browser. Create or change an order in the first. It should appear in the second within a few seconds without a manual reload.

`npm run build` compiles the app and then runs `npm run db:migrate`, which applies `migrations/*.sql` to `DATABASE_URL`. On your computer, with no `DATABASE_URL`, that migrate step prints that it is skipping. On Vercel it applies the ledger table.

### Before real plant data

The site will be reachable by anyone who has the URL. There is no password. Treat the deployed sample as a demo until sign-in is added. The place to add it is `src/lib/cmms/ledger-access.server.ts`. Every read and write of the ledger already calls `assertLedgerAccess()`.

## Screens

| Path              | What it is                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `/`               | Shift board: down assets, open break-fixes, overdue plans, downtime, low stock, open purchase orders |
| `/assets`         | Asset register                                                                                       |
| `/assets/$id`     | One asset: identity, condition, runtime, parts that fit, plans, work history                         |
| `/work`           | Work orders. Issue storeroom parts onto an open order                                                |
| `/parts`          | Spare parts crib: bins, reorder points, stock history                                                |
| `/parts/$id`      | One part: quantity, assets it fits, adjustments                                                      |
| `/purchasing`     | Purchase orders                                                                                      |
| `/purchasing/$id` | One order: issue, print, receive onto the shelf                                                      |
| `/schedule`       | Preventive plans. Release turns a plan into an order                                                 |
| `/lifecycle`      | Capital watchlist                                                                                    |

## Stack

TanStack Start, React, Zustand, Tailwind CSS, Radix UI, Recharts. Production data is Postgres (`DATABASE_URL`). Local development uses a file-backed embedded Postgres when that variable is unset.
