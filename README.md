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

| What                       | Where it comes from                                                                                             | Where it goes                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`             | Neon → your project → **Connect** → connection string. Choose the **pooled** string and keep `sslmode=require`. | Vercel → Project → Settings → Environment Variables. Enable it for Production, Preview, and the build. |
| `ALDERLINE_SESSION_SECRET` | A long random string. On your computer: `openssl rand -hex 32`.                                                 | The same Vercel environment variables, for Production and Preview.                                     |
| `ALDERLINE_ADMIN_EMAIL`    | The first admin's email. You choose it.                                                                         | Vercel, Production and Preview. Used only while the user list is empty.                                |
| `ALDERLINE_ADMIN_PASSWORD` | A password of at least 10 characters.                                                                           | Vercel, Production and Preview. Used only while the user list is empty.                                |
| `ALDERLINE_ADMIN_NAME`     | Optional. Defaults to "Plant admin". Use the name that should show on work they create.                         | Vercel, optional.                                                                                      |

After the first admin exists, those three admin variables do nothing. You can delete them. Change the admin password from People inside the app.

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

### First admin

Set `ALDERLINE_ADMIN_EMAIL` and `ALDERLINE_ADMIN_PASSWORD` before the first deploy so the public site never shows the setup form. On first startup, if the user list is empty, those variables create the admin. Then sign in with that email and password and add everyone else from **People**. There is no public sign-up.

If you forget the variables, the first visitor sees a one-time "Create the admin" screen. It stops working as soon as one admin exists. Prefer the environment variables so a stranger cannot claim that screen.

### Who can do what

Sign-in is required for every ledger read and write. The server checks the session cookie in `assertLedgerAccess()` before it touches the database.

| Role       | What they can do                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| Admin      | Everything, including people, passwords, and Restore sample plant                                                       |
| Planner    | Work orders, preventive releases, the asset tree, asset edits, and purchase orders (not receiving, not the crib counts) |
| Technician | Create work, and update or issue parts only on orders assigned to them                                                  |
| Storeroom  | Parts, stock counts, and receiving purchase orders                                                                      |
| Read-only  | Look, not change                                                                                                        |

A technician's name on their account must match the assignee name on the work order.

### Asset tree

Assets nest to any depth. The levels you can assign are site, area, line, machine, and component. Each asset has an optional parent. The server rejects a move that would put an asset inside its own branch, and it will not retire or remove a parent that still has children.

The sample plant is arranged as River Works, then area, then line, then the machines that were already on the register. A ledger that was saved before the tree existed is left alone: those assets stay at the top level and are treated as machines. Restoring the sample plant loads the nested River Works tree.

Open work, overdue work, PM compliance, and parts and labor cost on an asset page add up everything underneath that node. Choose "This node only" to ignore the children. Work orders, the preventive schedule, and the parts list can filter to a node and its children. Admin and Planner can add assets, edit them, and move a branch. Everyone else can look.

### Capital watchlist

The lifecycle page flags an asset from age against design life, repair cost against replacement value, completed break-fix count, and availability over the last 90 days. Planners add a note and a target year. The list exports to CSV and prints. Notes are stored beside the asset. An existing plant with no notes stays that way until someone writes one. The sample note on the roughing stand is only in a fresh or restored sample.

### PM calendar

Plans already carry a trade. The calendar shows the next due date, using the meter forecast when the plan is set to a meter or to whichever comes first. Filter by trade and by a place in the asset tree. The line under the calendar is estimated hours per trade for the week in view. Assets may also store a trade; older assets without one are left as they are.

### Dispatch

The dispatch board shows one shift: who is on it, how many open orders each person has, and the unassigned backlog by priority. Planners assign from that list. A technician opens the same page and sees only their own open work. Assigning is checked on the server.

### Checklists

A planner can attach a checklist to a preventive plan: pass or fail, a number with limits, or a note. The technician fills it in on the work order. A failed item opens a follow-up break-fix order in one tap. Saved lists stay on that order. An existing plant starts with no checklists. The sample lube route is only on a fresh or restored sample.

### Downtime

Log planned or unplanned downtime on an asset, with a start, an end, a reason, and an optional work order. Availability for an asset is the share of the window that is not inside a downtime event. Overlapping events on the same asset count once. A tree node averages that figure across the machines and components under it. Reports add a work order's downtime hours only when no event points at that order. An existing plant starts with an empty event list. Sample events are only on a fresh or restored sample.

### Meters

Assets can carry meters (hours, cycles, tons, or counts). Technicians and planners record readings. A reading that goes backwards, or jumps ahead of a later reading, is refused. Preventive plans stay on a calendar interval unless a planner sets them to a meter interval or to whichever comes first. The forecast date is today plus the units still to go, divided by the average daily gain between the first and latest readings. An existing plant with no meters is unchanged: the lists start empty, and the sample meter is only on a fresh or restored sample plant.

### Reports

Closing a break-fix order asks for a problem, a cause, and a remedy, plus the labor hours, downtime hours, and parts cost that were already on the form. Admin and Planner edit those three code lists. Technician, storeroom, and read-only can open Reports but cannot change the lists. The server rejects a code change from anyone else.

A closed break-fix order that has no codes, including orders closed before this change, shows up as Uncoded. MTBF is the hours in the date range minus recorded downtime, divided by the number of closed break-fix orders. MTTR is the average of those downtime hours. Cost by location uses the asset tree: a node includes the orders on its children. Received purchase orders are summed by vendor.

### Before real plant data

The URL is on the internet, but the ledger itself now requires a password. Still treat the first deploy carefully: set the admin variables first, then add the real crew, and do not share the admin password. Session cookies are httpOnly. Set `ALDERLINE_SESSION_SECRET` or the server will refuse to start on Vercel.

## Screens

| Path              | What it is                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `/`               | Shift board: down assets, open break-fixes, overdue plans, downtime, low stock, open purchase orders |
| `/assets`         | Asset tree (site, area, line, machine, component) and the machine register                           |
| `/assets/$id`     | One asset: breadcrumbs, roll-ups for the branch, condition, plans, work history                      |
| `/work`           | Work orders. Issue storeroom parts onto an open order                                                |
| `/dispatch`       | Shift board: who is on, their open load, and unassigned work                                         |
| `/parts`          | Spare parts crib: bins, reorder points, stock history                                                |
| `/parts/$id`      | One part: quantity, assets it fits, adjustments                                                      |
| `/purchasing`     | Purchase orders                                                                                      |
| `/purchasing/$id` | One order: issue, print, receive onto the shelf                                                      |
| `/schedule`       | Preventive plans. Release turns a plan into an order                                                 |
| `/calendar`       | Month and week of upcoming PMs by trade, including meter forecasts                                   |
| `/reports`        | Failure codes, MTBF and MTTR, cost by location, and PM compliance                                    |
| `/lifecycle`      | Capital watchlist                                                                                    |

## Stack

TanStack Start, React, Zustand, Tailwind CSS, Radix UI, Recharts. Production data is Postgres (`DATABASE_URL`). Local development uses a file-backed embedded Postgres when that variable is unset.
