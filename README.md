# Alderline

Reliability desk for a sample steel mill, River Works. It tracks tagged assets, break-fix and planned work, the preventive schedule, and a replace / watch / run call from age and condition.

The sample plant loads in the browser. Work orders, the storeroom, purchase orders, and condition updates stay in that browser (`localStorage`). **Restore sample plant** reloads the original mill. Two people opening the app do not share one ledger.

## Run

```bash
npm install
npm run dev
```

The desk is served at `http://127.0.0.1:8080`.

## Screens

| Path              | What it is                                                          |
| ----------------- | ------------------------------------------------------------------- |
| `/`               | Shift board: down assets, open break-fixes, overdue plans, downtime |
| `/assets`         | Asset register                                                      |
| `/assets/$id`     | One asset: identity, condition, runtime, plans, work history        |
| `/work`           | Work orders. Issue storeroom parts onto an open order               |
| `/parts`          | Spare parts crib: bins, reorder points, stock history               |
| `/parts/$id`      | One part: quantity, assets it fits, adjustments                     |
| `/purchasing`     | Purchase orders                                                     |
| `/purchasing/$id` | One order: issue, print, receive onto the shelf                     |
| `/schedule`       | Preventive plans. Release turns a plan into an order                |
| `/lifecycle`      | Capital watchlist                                                   |

## Stack

TanStack Start, React, Zustand, Tailwind CSS, Radix UI, Recharts.
