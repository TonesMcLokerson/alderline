import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { controlClass, EmptyNote, Panel } from "@/components/cmms/bits";
import { PartForm } from "@/components/cmms/parts-view";
import { PoBadge, StockFlag } from "@/components/cmms/stock-bits";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { money, prettyDate } from "@/lib/cmms/format";
import { qtyOnOrder } from "@/lib/cmms/inventory";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";
import type { StockReason } from "@/lib/cmms/types";

const REASON: Record<StockReason, string> = {
  receive: "Received",
  issue: "Issued",
  return: "Returned",
  adjust: "Adjustment",
};

export function PartDetail({ partId }: { partId: string }) {
  const part = useCmms((s) => s.parts.find((item) => item.id === partId));
  const assets = useCmms((s) => s.assets);
  const stockMoves = useCmms((s) => s.stockMoves);
  const moves = useMemo(
    () => stockMoves.filter((move) => move.partId === partId),
    [stockMoves, partId],
  );
  const orders = useCmms((s) => s.purchaseOrders);
  const workOrders = useCmms((s) => s.workOrders);
  const adjustStock = useCmms((s) => s.adjustStock);
  const role = useCmms((s) => s.user?.role);
  const mayEdit = role ? can(role, "parts.edit") : false;
  const [editing, setEditing] = useState(false);
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = part ? `${part.number} · Alderline` : "Part · Alderline";
  }, [part]);

  if (!part) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-dashed border-border bg-surface px-6 py-10 text-center">
        <h1 className="text-2xl font-semibold">Not in the crib</h1>
        <p className="mt-2 text-sm text-muted">
          That part number is not in the River Works storeroom.
        </p>
        <Link
          to="/parts"
          className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary"
        >
          Back to parts
        </Link>
      </div>
    );
  }

  const fits = assets.filter((asset) => part.assetIds.includes(asset.id));
  const onOrder = qtyOnOrder(part.id, orders);
  const relatedOrders = orders.filter(
    (po) =>
      (po.status === "draft" || po.status === "issued" || po.status === "partial") &&
      po.lines.some((line) => line.partId === part.id),
  );

  return (
    <div>
      <Link
        to="/parts"
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Spare parts
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-muted uppercase">
            {part.number}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-[1.75rem]">
            {part.description}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {part.manufacturer} · {part.vendor} · {part.bin}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StockFlag part={part} />
          {mayEdit ? (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit part
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel className="p-4">
          <h2 className="text-base font-semibold">On the shelf</h2>
          <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border text-sm">
            <Fact label="On hand" value={String(part.onHand)} mono />
            <Fact label="Reorder point" value={String(part.minQty)} mono />
            <Fact label="Reorder qty" value={String(part.reorderQty)} mono />
            <Fact label="On order" value={String(onOrder)} mono />
            <Fact label="Unit cost" value={money(part.unitCost)} mono />
            <Fact label="Bin value" value={money(part.onHand * part.unitCost)} mono />
          </dl>
          {mayEdit ? (
            <form
              className="mt-4 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void (async () => {
                  const message = await adjustStock(part.id, Number(delta), note);
                  if (message) {
                    setError(message);
                    return;
                  }
                  setDelta("");
                  setNote("");
                  setError("");
                })();
              }}
            >
              <h3 className="text-sm font-semibold">Adjust the count</h3>
              <div className="grid gap-2 sm:grid-cols-[8rem_1fr_auto]">
                <label className="grid gap-1.5 text-sm">
                  <span className="font-medium">Quantity</span>
                  <input
                    className={controlClass}
                    inputMode="numeric"
                    value={delta}
                    onChange={(e) => setDelta(e.target.value)}
                    placeholder="+2 or -1"
                  />
                </label>
                <label className="grid gap-1.5 text-sm">
                  <span className="font-medium">Why</span>
                  <input
                    className={controlClass}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Cycle count, damage, found in the crib"
                  />
                </label>
                <Button className="self-end" type="submit">
                  Post
                </Button>
              </div>
              {error ? (
                <p className="text-sm text-danger" role="alert">
                  {error}
                </p>
              ) : null}
            </form>
          ) : null}
        </Panel>
        <Panel className="p-4">
          <h2 className="text-base font-semibold">Fits</h2>
          {fits.length === 0 ? (
            <div className="mt-3">
              <EmptyNote>No asset is linked to this part yet.</EmptyNote>
            </div>
          ) : (
            <ul className="mt-2">
              {fits.map((asset) => (
                <li key={asset.id} className="border-t border-border py-3 first:border-t-0">
                  <Link
                    to="/assets/$assetId"
                    params={{ assetId: asset.id }}
                    className="font-mono text-sm font-medium hover:text-primary"
                  >
                    {asset.tag}
                  </Link>
                  <p className="text-sm text-muted">{asset.name}</p>
                </li>
              ))}
            </ul>
          )}
          {relatedOrders.length > 0 ? (
            <>
              <h3 className="mt-4 text-sm font-semibold">Open purchase orders</h3>
              <ul className="mt-2">
                {relatedOrders.map((po) => {
                  const line = po.lines.find((item) => item.partId === part.id);
                  return (
                    <li
                      key={po.id}
                      className="flex items-center justify-between gap-2 border-t border-border py-3"
                    >
                      <div>
                        <Link
                          to="/purchasing/$poId"
                          params={{ poId: po.id }}
                          className="font-mono text-sm font-medium hover:text-primary"
                        >
                          {po.number}
                        </Link>
                        <p className="text-sm text-muted">
                          {line ? `${line.qtyReceived} of ${line.qtyOrdered} received` : po.vendor}
                        </p>
                      </div>
                      <PoBadge status={po.status} />
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
        </Panel>
      </div>

      <section className="mt-6">
        <h2 className="text-base font-semibold">Stock history</h2>
        {moves.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>No receipts, issues, or counts yet.</EmptyNote>
          </div>
        ) : (
          <div className="mt-3 overflow-hidden rounded-lg border border-border bg-surface shadow-panel">
            <ul>
              {moves.map((move) => {
                const wo = workOrders.find((item) => item.id === move.woId);
                const po = orders.find((item) => item.id === move.poId);
                return (
                  <li
                    key={move.id}
                    className="grid gap-1 border-b border-border px-4 py-3 text-sm last:border-b-0 sm:grid-cols-[7rem_8rem_1fr]"
                  >
                    <p className="text-muted">{prettyDate(move.at)}</p>
                    <p
                      className={
                        move.qty < 0
                          ? "font-mono text-danger tabular-nums"
                          : "font-mono text-good tabular-nums"
                      }
                    >
                      {move.qty > 0 ? `+${move.qty}` : move.qty}
                    </p>
                    <p>
                      <span className="font-medium">{REASON[move.reason]}</span>
                      {wo ? <span className="text-muted"> · {wo.number}</span> : null}
                      {po ? <span className="text-muted"> · {po.number}</span> : null}
                      {move.note && move.note !== wo?.number && move.note !== po?.number ? (
                        <span className="text-muted"> · {move.note}</span>
                      ) : null}
                      {move.by ? <span className="text-muted"> · {move.by}</span> : null}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <Modal
        open={editing}
        onOpenChange={setEditing}
        title={`Edit ${part.number}`}
        description="Catalog fields. A change in quantity on hand is written to the stock history."
      >
        <PartForm part={part} onDone={() => setEditing(false)} />
      </Modal>
    </div>
  );
}

function Fact({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="bg-surface px-3 py-2.5">
      <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">{label}</dt>
      <dd className={mono ? "mt-0.5 font-mono tabular-nums" : "mt-0.5 font-medium"}>{value}</dd>
    </div>
  );
}
