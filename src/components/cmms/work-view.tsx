import { useEffect, useMemo, useState } from "react";
import { EmptyNote, PageIntro, SearchField, Segmented } from "@/components/cmms/bits";
import { NodeFilter } from "@/components/cmms/node-filter";
import { Button } from "@/components/ui/button";
import { WoCard } from "@/components/cmms/wo-card";
import { isOpenStatus } from "@/lib/cmms/format";
import { subtreeIds } from "@/lib/cmms/hierarchy";
import { useCmms } from "@/lib/cmms/store";
import type { WoStatus, WoType } from "@/lib/cmms/types";

type TypeFilter = "all" | WoType;
type StatusFilter = "open" | WoStatus | "all";

const TYPES: { id: TypeFilter; label: string }[] = [
  { id: "all", label: "All types" },
  { id: "corrective", label: "Break-fix" },
  { id: "preventive", label: "Preventive" },
  { id: "inspection", label: "Inspection" },
];

const STATUSES: { id: StatusFilter; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "in_progress", label: "In progress" },
  { id: "waiting_parts", label: "Waiting parts" },
  { id: "completed", label: "Completed" },
  { id: "all", label: "Everything" },
];

export function WorkView() {
  const workOrders = useCmms((s) => s.workOrders);
  const assets = useCmms((s) => s.assets);
  const openComposer = useCmms((s) => s.openComposer);
  const [type, setType] = useState<TypeFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("open");
  const [query, setQuery] = useState("");
  const [nodeId, setNodeId] = useState("");

  useEffect(() => {
    document.title = "Work orders · Alderline";
  }, []);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const scope = nodeId ? new Set(subtreeIds(assets, nodeId, true)) : null;
    return workOrders
      .filter((wo) => (scope ? scope.has(wo.assetId) : true))
      .filter((wo) => (type === "all" ? true : wo.type === type))
      .filter((wo) => {
        if (status === "all") return true;
        if (status === "open") return isOpenStatus(wo.status);
        return wo.status === status;
      })
      .filter((wo) => {
        if (!q) return true;
        return `${wo.number} ${wo.title} ${wo.assignee} ${wo.failureCode ?? ""} ${wo.description}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        const rank = { emergency: 0, high: 1, medium: 2, low: 3 };
        return a.dueAt.localeCompare(b.dueAt) || rank[a.priority] - rank[b.priority];
      });
  }, [workOrders, assets, type, status, query, nodeId]);

  return (
    <div>
      <PageIntro
        kicker="Work orders"
        title="Break-fix and planned work"
        lede="Start a job, park it for parts, or close it with hours and downtime."
        action={
          <Button onClick={() => openComposer({ type: "corrective", priority: "high" })}>
            Log break-fix
          </Button>
        }
      />
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder="Search number, title, or assignee"
        label="Search work orders"
      />
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <NodeFilter id="work-location" value={nodeId} onChange={setNodeId} />
        <Segmented label="Type" value={type} onChange={setType} options={TYPES} />
        <Segmented label="Status" value={status} onChange={setStatus} options={STATUSES} />
      </div>
      <p className="mt-4 text-sm text-muted">{rows.length} showing</p>
      <div className="mt-3 grid gap-3">
        {rows.map((wo) => (
          <WoCard key={wo.id} wo={wo} />
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="mt-4">
          <EmptyNote>No orders in this cut of the ledger.</EmptyNote>
        </div>
      ) : null}
    </div>
  );
}
