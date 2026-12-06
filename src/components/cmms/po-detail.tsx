import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { controlClass, EmptyNote } from "@/components/cmms/bits";
import { PoBadge } from "@/components/cmms/stock-bits";
import { Button } from "@/components/ui/button";
import { money, prettyDate } from "@/lib/cmms/format";
import { poTotal, qtyStillOpen } from "@/lib/cmms/inventory";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";
export function PoDetail({ poId }: { poId: string }) {
  const po = useCmms((s) => s.purchaseOrders.find((item) => item.id === poId));
  const parts = useCmms((s) => s.parts);
  const addDraftLine = useCmms((s) => s.addDraftLine);
  const removeDraftLine = useCmms((s) => s.removeDraftLine);
  const issuePurchaseOrder = useCmms((s) => s.issuePurchaseOrder);
  const receivePurchaseOrder = useCmms((s) => s.receivePurchaseOrder);
  const closePurchaseOrder = useCmms((s) => s.closePurchaseOrder);
  const cancelPurchaseOrder = useCmms((s) => s.cancelPurchaseOrder);
  const [partId, setPartId] = useState("");
  const [qty, setQty] = useState("1");
  const [receipts, setReceipts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const role = useCmms((s) => s.user?.role);
  const mayPlan = role ? can(role, "po.plan") : false;
  const mayReceive = role ? can(role, "po.receive") : false;

  useEffect(() => {
    document.title = po ? `${po.number} · Alderline` : "Purchase order · Alderline";
  }, [po]);

  useEffect(() => {
    if (!po) return;
    const next: Record<string, string> = {};
    for (const line of po.lines) {
      const open = qtyStillOpen(line);
      if (open > 0) next[line.id] = String(open);
    }
    setReceipts(next);
    const vendorParts = parts.filter((part) => part.vendor === po.vendor);
    setPartId((current) => current || vendorParts[0]?.id || parts[0]?.id || "");
  }, [po, parts]);

  if (!po) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-dashed border-border bg-surface px-6 py-10 text-center">
        <h1 className="text-2xl font-semibold">No such order</h1>
        <p className="mt-2 text-sm text-muted">
          That purchase order is not in the River Works ledger.
        </p>
        <Link
          to="/purchasing"
          className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary"
        >
          Back to purchasing
        </Link>
      </div>
    );
  }

  const vendorParts = parts.filter((part) => part.vendor === po.vendor);
  const catalog = vendorParts.length > 0 ? vendorParts : parts;
  const canReceive = po.status === "issued" || po.status === "partial";
  const canClose = po.status === "received" || po.status === "partial";
  const canCancel =
    po.status === "draft" ||
    (po.status === "issued" && po.lines.every((line) => line.qtyReceived === 0));

  async function run(action: () => Promise<string | null>, ok: string) {
    const message = await action();
    if (message) {
      setError(message);
      return;
    }
    setError("");
    toast(ok);
  }

  return (
    <div>
      <div className="print:hidden">
        <Link
          to="/purchasing"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Purchase orders
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-muted uppercase">
              {po.number}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">{po.vendor}</h1>
          </div>
          <PoBadge status={po.status} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => window.print()}>
            Print order
          </Button>
          {mayPlan && po.status === "draft" ? (
            <Button
              onClick={() => {
                void run(() => issuePurchaseOrder(po.id), `Issued ${po.number}`);
              }}
            >
              Issue to vendor
            </Button>
          ) : null}
          {mayPlan && canClose && po.status !== "draft" ? (
            <Button
              variant="secondary"
              onClick={() => {
                void run(() => closePurchaseOrder(po.id), `Closed ${po.number}`);
              }}
            >
              {po.status === "received" ? "Close" : "Close short"}
            </Button>
          ) : null}
          {mayPlan && canCancel ? (
            <Button
              variant="ghost"
              onClick={() => {
                void run(() => cancelPurchaseOrder(po.id), `Cancelled ${po.number}`);
              }}
            >
              Cancel
            </Button>
          ) : null}
        </div>
        {error ? (
          <p className="mt-3 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <article className="mt-4 rounded-lg border border-border bg-surface p-5 shadow-panel print:mt-0 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-muted uppercase">
              River Works
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">
              Purchase order {po.number}
            </h2>
            <p className="mt-1 text-sm text-muted">Alderline reliability desk</p>
          </div>
          <dl className="grid gap-1 text-sm sm:text-right">
            <div>
              <dt className="text-muted">Vendor</dt>
              <dd className="font-medium">{po.vendor}</dd>
            </div>
            <div>
              <dt className="text-muted">Created</dt>
              <dd>{prettyDate(po.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-muted">Issued</dt>
              <dd>{po.issuedAt ? prettyDate(po.issuedAt) : "Not issued"}</dd>
            </div>
          </dl>
        </header>
        {po.notes ? <p className="mt-4 text-sm">{po.notes}</p> : null}
        {po.lines.length === 0 ? (
          <div className="mt-4">
            <EmptyNote>No lines on this draft yet.</EmptyNote>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Purchase order lines</caption>
              <thead>
                <tr className="border-b border-border text-[11px] font-semibold tracking-wide text-muted uppercase">
                  <th className="py-2 pr-3 font-semibold">Part</th>
                  <th className="px-3 py-2 text-right font-semibold">Ordered</th>
                  <th className="px-3 py-2 text-right font-semibold">Received</th>
                  <th className="px-3 py-2 text-right font-semibold">Unit</th>
                  <th className="py-2 pl-3 text-right font-semibold">Extended</th>
                </tr>
              </thead>
              <tbody>
                {po.lines.map((line) => {
                  const part = parts.find((item) => item.id === line.partId);
                  return (
                    <tr key={line.id} className="border-b border-border last:border-0">
                      <td className="py-3 pr-3">
                        <p className="font-mono text-sm font-medium">
                          {part?.number ?? line.partId}
                        </p>
                        <p className="text-muted">{part?.description}</p>
                        {po.status === "draft" ? (
                          <button
                            type="button"
                            className="mt-1 text-sm font-medium text-primary print:hidden"
                            onClick={() => {
                              void removeDraftLine(po.id, line.id);
                            }}
                          >
                            Remove
                          </button>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {line.qtyOrdered}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {line.qtyReceived}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {money(line.unitCost)}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums">
                        {money(line.qtyOrdered * line.unitCost)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th className="pt-3 pr-3 text-left text-sm font-semibold" colSpan={4}>
                    Total
                  </th>
                  <td className="pt-3 pl-3 text-right font-mono text-sm font-semibold tabular-nums">
                    {money(poTotal(po.lines))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {po.history && po.history.length > 0 ? (
          <ul className="mt-4 grid gap-1 text-sm text-muted">
            {po.history.map((event, index) => (
              <li key={`${event.at}-${event.action}-${index}`}>
                {event.at} · {event.action} · {event.by}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-4 text-xs text-muted">
          Deliver to River Works storeroom. Mark the delivery with {po.number}.
        </p>
      </article>

      {mayPlan && po.status === "draft" ? (
        <form
          className="mt-4 grid gap-3 rounded-lg border border-border bg-surface p-4 shadow-panel print:hidden sm:grid-cols-[1fr_8rem_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => addDraftLine(po.id, partId, Number(qty)), "Line added");
          }}
        >
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Add a part</span>
            <select
              className={controlClass}
              value={partId}
              onChange={(e) => setPartId(e.target.value)}
            >
              {catalog.map((part) => (
                <option key={part.id} value={part.id}>
                  {part.number} · {part.description}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Quantity</span>
            <input
              className={controlClass}
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </label>
          <Button className="self-end" type="submit">
            Add line
          </Button>
        </form>
      ) : null}

      {mayReceive && canReceive ? (
        <form
          className="mt-4 rounded-lg border border-border bg-surface p-4 shadow-panel print:hidden"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () =>
                receivePurchaseOrder(
                  po.id,
                  po.lines.map((line) => ({
                    lineId: line.id,
                    qty: Number(receipts[line.id] || 0),
                  })),
                ),
              `Received against ${po.number}`,
            );
          }}
        >
          <h2 className="text-base font-semibold">Receive</h2>
          <p className="mt-1 text-sm text-muted">
            Quantity received now. Blank or zero skips the line. Stock goes up by what you accept.
          </p>
          <div className="mt-3 grid gap-3">
            {po.lines.map((line) => {
              const part = parts.find((item) => item.id === line.partId);
              const openQty = qtyStillOpen(line);
              if (openQty === 0) return null;
              return (
                <label
                  key={line.id}
                  className="grid gap-1.5 text-sm sm:grid-cols-[1fr_8rem] sm:items-center"
                >
                  <span>
                    <span className="font-mono">{part?.number}</span>
                    <span className="text-muted"> · {openQty} still open</span>
                  </span>
                  <input
                    className={controlClass}
                    inputMode="numeric"
                    aria-label={`Receive ${part?.number ?? "part"}`}
                    value={receipts[line.id] ?? ""}
                    onChange={(e) =>
                      setReceipts((current) => ({ ...current, [line.id]: e.target.value }))
                    }
                  />
                </label>
              );
            })}
          </div>
          <Button className="mt-3" type="submit">
            Receive onto the shelf
          </Button>
        </form>
      ) : null}
    </div>
  );
}
