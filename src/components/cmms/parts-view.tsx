import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  controlClass,
  EmptyNote,
  PageIntro,
  SearchField,
  Segmented,
  tdClass,
  thClass,
} from "@/components/cmms/bits";
import { NodeFilter } from "@/components/cmms/node-filter";
import { StockFlag } from "@/components/cmms/stock-bits";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { money } from "@/lib/cmms/format";
import { subtreeIds } from "@/lib/cmms/hierarchy";
import { isLowStock, qtyOnOrder } from "@/lib/cmms/inventory";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";
import type { Part } from "@/lib/cmms/types";
import { cn } from "@/lib/utils";

type StockFilter = "all" | "low";

export function PartsView() {
  const parts = useCmms((s) => s.parts);
  const assets = useCmms((s) => s.assets);
  const orders = useCmms((s) => s.purchaseOrders);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StockFilter>("all");
  const [nodeId, setNodeId] = useState("");
  const [editing, setEditing] = useState<Part | null | "new">(null);
  const role = useCmms((s) => s.user?.role);
  const mayEdit = role ? can(role, "parts.edit") : false;

  useEffect(() => {
    document.title = "Parts · Alderline";
  }, []);

  const low = parts.filter(isLowStock).length;
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const scope = nodeId ? new Set(subtreeIds(assets, nodeId, true)) : null;
    return parts
      .filter((part) => (scope ? part.assetIds.some((id) => scope.has(id)) : true))
      .filter((part) => (filter === "low" ? isLowStock(part) : true))
      .filter((part) => {
        if (!q) return true;
        return `${part.number} ${part.description} ${part.vendor} ${part.bin} ${part.manufacturer}`
          .toLowerCase()
          .includes(q);
      })
      .sort(
        (a, b) => Number(isLowStock(b)) - Number(isLowStock(a)) || a.number.localeCompare(b.number),
      );
  }, [parts, assets, query, filter, nodeId]);

  return (
    <div>
      <PageIntro
        kicker="Storeroom"
        title="Spare parts"
        lede="What is on the shelf, what fits each asset, and what has fallen to the reorder point."
        action={mayEdit ? <Button onClick={() => setEditing("new")}>Add part</Button> : null}
      />
      <div className="grid gap-3">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search number, description, vendor, or bin"
          label="Search parts"
        />
        <NodeFilter id="parts-location" value={nodeId} onChange={setNodeId} />
        <Segmented
          label="Stock"
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: "All parts" },
            { id: "low", label: low > 0 ? `Low stock · ${low}` : "Low stock" },
          ]}
        />
      </div>
      <p className="mt-4 text-sm text-muted">
        {rows.length} {rows.length === 1 ? "part" : "parts"}
        {low > 0 ? ` · ${low} at or below the reorder point` : ""}
      </p>

      <div className="mt-3 hidden overflow-x-auto rounded-lg border border-border bg-surface shadow-panel xl:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Spare parts</caption>
          <thead>
            <tr>
              <th className={cn(thClass, "px-4")}>Part</th>
              <th className={thClass}>Bin</th>
              <th className={cn(thClass, "text-right")}>On hand</th>
              <th className={cn(thClass, "text-right")}>Min</th>
              <th className={cn(thClass, "text-right")}>On order</th>
              <th className={cn(thClass, "text-right")}>Unit cost</th>
              <th className={cn(thClass, "px-4")}>Stock</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((part) => (
              <tr key={part.id} className="hover:bg-surface-2/80">
                <td className={cn(tdClass, "px-4")}>
                  <Link
                    to="/parts/$partId"
                    params={{ partId: part.id }}
                    className="font-mono text-sm font-medium tracking-tight hover:text-primary"
                  >
                    {part.number}
                  </Link>
                  <p className="text-muted">{part.description}</p>
                </td>
                <td className={tdClass}>{part.bin}</td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>{part.onHand}</td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>{part.minQty}</td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>
                  {qtyOnOrder(part.id, orders)}
                </td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>
                  {money(part.unitCost)}
                </td>
                <td className={cn(tdClass, "px-4")}>
                  <StockFlag part={part} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:hidden">
        {rows.map((part) => (
          <li key={part.id}>
            <Link
              to="/parts/$partId"
              params={{ partId: part.id }}
              className="block h-full rounded-lg border border-border bg-surface p-4 shadow-panel"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-muted">{part.number}</p>
                  <p className="font-semibold">{part.description}</p>
                  <p className="text-sm text-muted">
                    {part.bin} · {part.onHand} on hand · min {part.minQty}
                  </p>
                </div>
                <StockFlag part={part} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length === 0 ? (
        <div className="mt-4">
          <EmptyNote>Nothing in the crib matches.</EmptyNote>
        </div>
      ) : null}
      <PartDialog target={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function PartDialog({ target, onClose }: { target: Part | "new" | null; onClose: () => void }) {
  const part = target === "new" || target == null ? null : target;
  return (
    <Modal
      open={target != null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={part ? `Edit ${part.number}` : "Add a part"}
      description="Catalog fields. Change the quantity on hand here only when you are setting the record straight."
    >
      {target != null ? <PartForm part={part} onDone={onClose} /> : null}
    </Modal>
  );
}

export function PartForm({ part, onDone }: { part: Part | null; onDone: () => void }) {
  const assets = useCmms((s) => s.assets);
  const savePart = useCmms((s) => s.savePart);
  const [number, setNumber] = useState(part?.number ?? "");
  const [description, setDescription] = useState(part?.description ?? "");
  const [manufacturer, setManufacturer] = useState(part?.manufacturer ?? "");
  const [vendor, setVendor] = useState(part?.vendor ?? "");
  const [bin, setBin] = useState(part?.bin ?? "");
  const [unitCost, setUnitCost] = useState(part ? String(part.unitCost) : "");
  const [onHand, setOnHand] = useState(part ? String(part.onHand) : "0");
  const [minQty, setMinQty] = useState(part ? String(part.minQty) : "1");
  const [reorderQty, setReorderQty] = useState(part ? String(part.reorderQty) : "1");
  const [assetIds, setAssetIds] = useState<string[]>(part?.assetIds ?? []);
  const [error, setError] = useState("");

  function toggleAsset(id: string) {
    setAssetIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void (async () => {
          const message = await savePart({
            id: part?.id,
            number,
            description,
            manufacturer,
            vendor,
            bin,
            unitCost: Number(unitCost),
            onHand: Number(onHand),
            minQty: Number(minQty),
            reorderQty: Number(reorderQty),
            assetIds,
          });
          if (message) {
            setError(message);
            return;
          }
          onDone();
        })();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Part number">
          <input
            className={controlClass}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </Field>
        <Field label="Bin">
          <input
            className={controlClass}
            value={bin}
            onChange={(e) => setBin(e.target.value)}
            placeholder="Crib and bin"
          />
        </Field>
      </div>
      <Field label="Description">
        <input
          className={controlClass}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Manufacturer">
          <input
            className={controlClass}
            value={manufacturer}
            onChange={(e) => setManufacturer(e.target.value)}
          />
        </Field>
        <Field label="Vendor">
          <input
            className={controlClass}
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
          />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Unit cost">
          <input
            className={controlClass}
            inputMode="decimal"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
          />
        </Field>
        <Field label="On hand">
          <input
            className={controlClass}
            inputMode="numeric"
            value={onHand}
            onChange={(e) => setOnHand(e.target.value)}
          />
        </Field>
        <Field label="Reorder point">
          <input
            className={controlClass}
            inputMode="numeric"
            value={minQty}
            onChange={(e) => setMinQty(e.target.value)}
          />
        </Field>
        <Field label="Reorder qty">
          <input
            className={controlClass}
            inputMode="numeric"
            value={reorderQty}
            onChange={(e) => setReorderQty(e.target.value)}
          />
        </Field>
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Fits these assets</legend>
        <div className="grid max-h-40 gap-1 overflow-y-auto rounded-md border border-border p-2">
          {assets.map((asset) => (
            <label key={asset.id} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={assetIds.includes(asset.id)}
                onChange={() => toggleAsset(asset.id)}
              />
              <span>
                <span className="font-mono">{asset.tag}</span> · {asset.name}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{part ? "Save part" : "Add part"}</Button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}
