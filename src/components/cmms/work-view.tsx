import { useEffect, useMemo, useState } from "react";
import { controlClass, PageIntro } from "@/components/cmms/bits";
import { Button } from "@/components/ui/button";
import { WoCard } from "@/components/cmms/wo-card";
import { isOpenStatus } from "@/lib/cmms/format";
import { useCmms } from "@/lib/cmms/store";
import type { WoStatus, WoType } from "@/lib/cmms/types";
import { cn } from "@/lib/utils";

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
  const openComposer = useCmms((s) => s.openComposer);
  const [type, setType] = useState<TypeFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("open");
  const [query, setQuery] = useState("");

  useEffect(() => {
    document.title = "Work orders · Alderline";
  }, []);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workOrders
      .filter((wo) => (type === "all" ? true : wo.type === type))
      .filter((wo) => {
        if (status === "all") return true;
        if (status === "open") return isOpenStatus(wo.status);
        return wo.status === status;
      })
      .filter((wo) => {
        if (!q) return true;
        return `${wo.number} ${wo.title} ${wo.assignee} ${wo.failureCode ?? ""} ${wo.description}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const rank = { emergency: 0, high: 1, medium: 2, low: 3 };
        return a.dueAt.localeCompare(b.dueAt) || rank[a.priority] - rank[b.priority];
      });
  }, [workOrders, type, status, query]);

  return (
    <div>
      <PageIntro
        kicker="Work orders"
        title="Break-fix and planned work"
        lede="Start a job, park it for parts, or close it with hours and downtime."
        action={<Button onClick={() => openComposer({ type: "corrective", priority: "high" })}>Log break-fix</Button>}
      />
      <input className={controlClass} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search number, title, or assignee" aria-label="Search work orders" />
      <div className="mt-3 flex flex-wrap gap-2">
        {TYPES.map((item) => (
          <Filter key={item.id} on={type === item.id} onClick={() => setType(item.id)}>
            {item.label}
          </Filter>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {STATUSES.map((item) => (
          <Filter key={item.id} on={status === item.id} onClick={() => setStatus(item.id)}>
            {item.label}
          </Filter>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">{rows.length} showing</p>
      <div className="mt-3 grid gap-3">
        {rows.map((wo) => (
          <WoCard key={wo.id} wo={wo} />
        ))}
      </div>
      {rows.length === 0 ? <p className="mt-6 text-sm text-muted">No orders in this cut of the ledger.</p> : null}
    </div>
  );
}

function Filter({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn("min-h-11 rounded-full border px-3 text-sm font-medium", on ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg")}
    >
      {children}
    </button>
  );
}
