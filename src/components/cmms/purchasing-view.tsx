import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { controlClass, EmptyNote, PageIntro, Segmented } from "@/components/cmms/bits";
import { PoBadge } from "@/components/cmms/stock-bits";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { money, prettyDate } from "@/lib/cmms/format";
import { isLowStock, poTotal, reorderBuyQty } from "@/lib/cmms/inventory";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";
import type { PoStatus } from "@/lib/cmms/types";
import { toast } from "sonner";

type StatusFilter = "open" | PoStatus | "all";

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "draft", label: "Draft" },
  { id: "issued", label: "Issued" },
  { id: "partial", label: "Partial" },
  { id: "received", label: "Received" },
  { id: "closed", label: "Closed" },
  { id: "all", label: "Everything" },
];

export function PurchasingView() {
  const orders = useCmms((s) => s.purchaseOrders);
  const parts = useCmms((s) => s.parts);
  const draftLowStock = useCmms((s) => s.draftLowStock);
  const role = useCmms((s) => s.user?.role);
  const mayPlan = role ? can(role, "po.plan") : false;
  const [filter, setFilter] = useState<StatusFilter>("open");
  const [creating, setCreating] = useState(false);
  const low = parts.filter(isLowStock).length;

  useEffect(() => {
    document.title = "Purchasing · Alderline";
  }, []);

  const rows = useMemo(() => {
    return orders
      .filter((po) => {
        if (filter === "all") return true;
        if (filter === "open")
          return po.status === "draft" || po.status === "issued" || po.status === "partial";
        return po.status === filter;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.number.localeCompare(a.number));
  }, [orders, filter]);

  return (
    <div>
      <PageIntro
        kicker="Purchasing"
        title="Purchase orders"
        lede="Draft an order, send it to the vendor, and receive it back onto the shelf."
        action={
          mayPlan ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  void (async () => {
                    const ids = await draftLowStock();
                    toast(
                      ids.length
                        ? `Drafted ${ids.length} ${ids.length === 1 ? "order" : "orders"}`
                        : "Nothing new to draft",
                    );
                  })();
                }}
              >
                Draft from low stock
              </Button>
              <Button onClick={() => setCreating(true)}>New purchase order</Button>
            </div>
          ) : null
        }
      />
      {low > 0 ? (
        <p className="mb-4 text-sm text-muted">
          {low} {low === 1 ? "part is" : "parts are"} at or below the reorder point.
        </p>
      ) : null}
      <Segmented
        label="Purchase order status"
        value={filter}
        onChange={setFilter}
        options={FILTERS}
      />
      <p className="mt-4 text-sm text-muted">{rows.length} showing</p>
      <div className="mt-3 overflow-hidden rounded-lg border border-border bg-surface shadow-panel">
        {rows.length === 0 ? (
          <div className="p-4">
            <EmptyNote>No purchase orders in this cut.</EmptyNote>
          </div>
        ) : (
          <ul>
            {rows.map((po) => (
              <li
                key={po.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0"
              >
                <div className="min-w-0">
                  <Link
                    to="/purchasing/$poId"
                    params={{ poId: po.id }}
                    className="font-mono text-sm font-medium hover:text-primary"
                  >
                    {po.number}
                  </Link>
                  <p className="font-medium">{po.vendor}</p>
                  <p className="text-sm text-muted">
                    {prettyDate(po.createdAt)} · {po.lines.length}{" "}
                    {po.lines.length === 1 ? "line" : "lines"} · {money(poTotal(po.lines))}
                  </p>
                </div>
                <PoBadge status={po.status} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <NewPoDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function NewPoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const parts = useCmms((s) => s.parts);
  const createPurchaseOrder = useCmms((s) => s.createPurchaseOrder);
  const navigate = useNavigate();
  const vendors = [...new Set(parts.map((part) => part.vendor))].sort();
  const [vendor, setVendor] = useState(vendors[0] ?? "");
  const [notes, setNotes] = useState("");
  const [includeLow, setIncludeLow] = useState(true);
  const [error, setError] = useState("");

  const low = parts.filter(
    (part) => isLowStock(part) && part.vendor.trim().toLowerCase() === vendor.trim().toLowerCase(),
  );

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="New purchase order"
      description="A draft stays in the ledger until you issue it to the vendor."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="new-purchase-order">
            Create draft
          </Button>
        </>
      }
    >
      <form
        id="new-purchase-order"
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void (async () => {
            const lines = includeLow
              ? low.map((part) => ({
                  partId: part.id,
                  qty: reorderBuyQty(part),
                  unitCost: part.unitCost,
                }))
              : [];
            const created = await createPurchaseOrder({ vendor, notes, lines });
            if ("error" in created) {
              setError(created.error);
              return;
            }
            onClose();
            void navigate({ to: "/purchasing/$poId", params: { poId: created.id } });
          })();
        }}
      >
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Vendor</span>
          <input
            className={controlClass}
            list="po-vendors"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
          />
          <datalist id="po-vendors">
            {vendors.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Note to the vendor</span>
          <textarea
            className={`${controlClass} h-20 py-2`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={includeLow}
            onChange={(e) => setIncludeLow(e.target.checked)}
          />
          <span>
            Add low-stock parts for this vendor
            {low.length > 0 ? ` (${low.length})` : " (none right now)"}
          </span>
        </label>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
