import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { ancestorChain, childrenOf, flattenTree, levelLabel } from "@/lib/cmms/hierarchy";
import { isOpenStatus } from "@/lib/cmms/format";
import { useCmms } from "@/lib/cmms/store";
import { cn } from "@/lib/utils";

export function AssetTree({ query }: { query: string }) {
  const assets = useCmms((s) => s.assets);
  const workOrders = useCmms((s) => s.workOrders);
  const rows = useMemo(() => flattenTree(assets), [assets]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [touched, setTouched] = useState(false);

  const openAt = useMemo(() => {
    const direct = new Map<string, number>();
    for (const wo of workOrders) {
      if (!isOpenStatus(wo.status)) continue;
      direct.set(wo.assetId, (direct.get(wo.assetId) ?? 0) + 1);
    }
    const total = new Map<string, number>();
    for (const row of [...rows].reverse()) {
      const kids = childrenOf(assets, row.asset.id);
      const sum =
        (direct.get(row.asset.id) ?? 0) +
        kids.reduce((count, child) => count + (total.get(child.id) ?? 0), 0);
      total.set(row.asset.id, sum);
    }
    return total;
  }, [assets, rows, workOrders]);

  const q = query.trim().toLowerCase();
  const defaultOpen = useMemo(() => {
    const ids = new Set<string>();
    for (const row of rows) {
      if (row.depth < 2 && row.childCount > 0) ids.add(row.asset.id);
    }
    return ids;
  }, [rows]);
  const openIds = touched ? expanded : defaultOpen;

  function matches(id: string): boolean {
    const asset = assets.find((item) => item.id === id);
    if (!asset) return false;
    return `${asset.tag} ${asset.name} ${asset.system} ${asset.area} ${levelLabel(asset.level ?? "machine")}`
      .toLowerCase()
      .includes(q);
  }

  function show(id: string): boolean {
    if (!q) return true;
    if (matches(id)) return true;
    const row = rows.find((item) => item.asset.id === id);
    if (!row) return false;
    return childrenOf(assets, id).some((child) => show(child.id));
  }

  const visible = rows.filter((row) => {
    if (!show(row.asset.id)) return false;
    if (q) return true;
    return ancestorChain(assets, row.asset.id)
      .slice(0, -1)
      .every((asset) => openIds.has(asset.id));
  });

  if (rows.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-panel">
      <ul>
        {visible.map((row) => {
          const open = Boolean(q) || openIds.has(row.asset.id);
          const count = openAt.get(row.asset.id) ?? 0;
          return (
            <li key={row.asset.id} className="border-b border-border last:border-b-0">
              <div
                className="flex items-stretch"
                style={{ paddingLeft: `${Math.min(row.depth, 8) * 12}px` }}
              >
                {row.childCount > 0 ? (
                  <button
                    type="button"
                    className="grid size-11 shrink-0 place-items-center text-muted"
                    aria-expanded={open}
                    aria-label={`${open ? "Collapse" : "Expand"} ${row.asset.name}`}
                    onClick={() => {
                      const next = new Set(openIds);
                      if (next.has(row.asset.id)) next.delete(row.asset.id);
                      else next.add(row.asset.id);
                      setExpanded(next);
                      setTouched(true);
                    }}
                  >
                    <ChevronRight
                      className={cn("size-4 transition-transform", open && "rotate-90")}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <span className="size-11 shrink-0" aria-hidden="true" />
                )}
                <Link
                  to="/assets/$assetId"
                  params={{ assetId: row.asset.id }}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-2 pr-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.asset.name}</span>
                    <span className="block truncate font-mono text-[11px] text-muted">
                      {row.asset.tag} · {levelLabel(row.asset.level ?? "machine")}
                      {row.asset.retired ? " · retired" : ""}
                    </span>
                  </span>
                  {count > 0 ? (
                    <span className="ml-auto shrink-0 rounded-md bg-warn-bg px-2 py-1 font-mono text-xs text-warn tabular-nums">
                      {count} open
                    </span>
                  ) : null}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
      {visible.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted">Nothing in the tree matches that search.</p>
      ) : null}
    </div>
  );
}
