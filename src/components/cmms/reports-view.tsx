import { useEffect, useMemo, useState } from "react";
import { EmptyNote, PageIntro, Panel, controlClass } from "@/components/cmms/bits";
import { NodeFilter } from "@/components/cmms/node-filter";
import { ReportBars } from "@/components/cmms/report-bars";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { addDaysISO, money, todayISO } from "@/lib/cmms/format";
import { reconciledDowntime } from "@/lib/cmms/downtime";
import { ancestorChain, subtreeIds } from "@/lib/cmms/hierarchy";
import { can } from "@/lib/cmms/permissions";
import {
  badActors,
  closedInScope,
  complianceTrend,
  costByChild,
  costByMonth,
  costByType,
  countCodes,
  downloadCsv,
  pmRatio,
  toCsv,
  vendorSpend,
} from "@/lib/cmms/reports";
import { useCmms } from "@/lib/cmms/store";
import type { FailureCodeKind, WoType } from "@/lib/cmms/types";

type Tab = "failures" | "cost" | "pm";
type TypeFilter = "all" | WoType;

const TABS: { id: Tab; label: string }[] = [
  { id: "failures", label: "Failures" },
  { id: "cost", label: "Cost" },
  { id: "pm", label: "PM and reactive" },
];

const TYPES: { id: TypeFilter; label: string }[] = [
  { id: "all", label: "All types" },
  { id: "corrective", label: "Break-fix" },
  { id: "preventive", label: "Preventive" },
  { id: "inspection", label: "Inspection" },
];

const TYPE_LABEL: Record<WoType, string> = {
  corrective: "Break-fix",
  preventive: "Preventive",
  inspection: "Inspection",
};

function hours(value: number | null) {
  if (value === null) return "—";
  return `${Math.round(value).toLocaleString("en-US")} h`;
}

function monthLabel(month: string) {
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7));
  return new Date(year, mon - 1, 1).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
}

export function ReportsView() {
  const workOrders = useCmms((s) => s.workOrders);
  const downtimeEvents = useCmms((s) => s.downtimeEvents);
  const assets = useCmms((s) => s.assets);
  const purchaseOrders = useCmms((s) => s.purchaseOrders);
  const codes = useCmms((s) => s.failureCodes);
  const role = useCmms((s) => s.user?.role);
  const mayEdit = role ? can(role, "codes.edit") : false;
  const today = todayISO();
  const [from, setFrom] = useState(() => addDaysISO(today, -180));
  const [to, setTo] = useState(today);
  const [nodeId, setNodeId] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [tab, setTab] = useState<Tab>("failures");
  const [codesOpen, setCodesOpen] = useState(false);

  useEffect(() => {
    document.title = "Reports · Alderline";
  }, []);

  const scoped = useMemo(
    () =>
      closedInScope(workOrders, assets, {
        from,
        to,
        nodeId: nodeId || null,
        type,
      }),
    [workOrders, assets, from, to, nodeId, type],
  );
  const failures = scoped.filter((wo) => wo.type === "corrective");
  const problems = countCodes(failures, codes, (wo) => wo.problemCode);
  const causes = countCodes(failures, codes, (wo) => wo.causeCode);
  const actors = badActors(failures, assets, from, to);
  const nodes = costByChild(assets, scoped, nodeId || null);
  const months = costByMonth(scoped, from, to);
  const types = costByType(scoped);
  const vendors = vendorSpend(purchaseOrders, from, to);
  const ratio = pmRatio(scoped);
  const trend = complianceTrend(scoped, from, to);
  const chain = nodeId ? ancestorChain(assets, nodeId) : [];
  const eventScope = nodeId ? new Set(subtreeIds(assets, nodeId, true)) : null;
  const downtime = reconciledDowntime(
    eventScope ? downtimeEvents.filter((event) => eventScope.has(event.assetId)) : downtimeEvents,
    scoped,
    `${from}T00:00:00Z`,
    `${to}T23:59:59Z`,
  );

  return (
    <div>
      <PageIntro
        kicker="Reports"
        title="Failures and cost"
        lede="Closed work in the range you pick. Older break-fix orders with no codes count as uncoded."
        action={
          <div className="flex flex-wrap gap-2 print:hidden">
            {mayEdit ? (
              <Button variant="secondary" onClick={() => setCodesOpen(true)}>
                Edit codes
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => window.print()}>
              Print
            </Button>
          </div>
        }
      />
      <p className="mb-4 hidden text-sm print:block">
        River Works · {from} to {to}
        {nodeId ? ` · ${chain.map((node) => node.name).join(" / ")}` : ""}
      </p>
      <div className="grid gap-3 print:hidden">
        <div className="flex flex-wrap gap-3">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">From</span>
            <input
              className={controlClass}
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">To</span>
            <input
              className={controlClass}
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <NodeFilter id="report-location" value={nodeId} onChange={setNodeId} />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Work type">
          {TYPES.map((item) => (
            <Button
              key={item.id}
              variant={type === item.id ? "primary" : "secondary"}
              onClick={() => setType(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Report">
          {TABS.map((item) => (
            <Button
              key={item.id}
              variant={tab === item.id ? "primary" : "secondary"}
              onClick={() => setTab(item.id)}
              role="tab"
              aria-selected={tab === item.id}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>

      {tab === "failures" ? (
        <div className="mt-4 grid gap-4">
          <Panel className="p-4">
            <p className="text-sm leading-relaxed text-muted">
              Downtime events in this cut total {Math.round(downtime.eventHours)} h. Work orders add another{" "}
              {Math.round(downtime.woOnly)} h only when no event is linked to them, so a linked job is not counted
              twice. Together that is {Math.round(downtime.total)} h.
            </p>
          </Panel>
          <Panel className="p-4">
            <p className="text-sm leading-relaxed text-muted">
              MTBF is the hours in this date range, minus downtime recorded on the break-fix orders,
              divided by how many of those orders closed. It stays blank when there are no failures,
              or when downtime uses the whole range. MTTR is the average of those downtime hours.
              Both use only closed break-fix work inside the filters.
            </p>
          </Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Problem</h2>
                <ExportButton
                  filename="failure-problems.csv"
                  headers={["Problem", "Count"]}
                  rows={problems.map((row) => [row.label, row.count])}
                />
              </div>
              {problems.length === 0 ? (
                <EmptyNote>No closed break-fix orders in this cut.</EmptyNote>
              ) : (
                <ReportBars data={problems} labelKey="label" valueKey="count" valueName="Orders" />
              )}
            </Panel>
            <Panel className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Cause</h2>
                <ExportButton
                  filename="failure-causes.csv"
                  headers={["Cause", "Count"]}
                  rows={causes.map((row) => [row.label, row.count])}
                />
              </div>
              {causes.length === 0 ? (
                <EmptyNote>No closed break-fix orders in this cut.</EmptyNote>
              ) : (
                <ReportBars data={causes} labelKey="label" valueKey="count" valueName="Orders" />
              )}
            </Panel>
          </div>
          <Panel className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Where it failed</h2>
              <ExportButton
                filename="failure-assets.csv"
                headers={["Tag", "Asset", "Failures", "MTBF hours", "MTTR hours"]}
                rows={actors.map((row) => [
                  row.tag,
                  row.name,
                  row.failures,
                  row.mtbf === null ? "" : Math.round(row.mtbf),
                  row.mttr === null ? "" : Math.round(row.mttr),
                ])}
              />
            </div>
            {actors.length === 0 ? (
              <EmptyNote>No closed break-fix orders in this cut.</EmptyNote>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs tracking-wide text-muted uppercase">
                      <th className="py-2 pr-3 font-medium">Asset</th>
                      <th className="py-2 pr-3 text-right font-medium">Failures</th>
                      <th className="py-2 pr-3 text-right font-medium">MTBF</th>
                      <th className="py-2 text-right font-medium">MTTR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {actors.map((row) => (
                      <tr key={row.assetId} className="border-b border-border last:border-b-0">
                        <td className="py-2 pr-3">
                          <span className="font-mono text-xs text-muted">{row.tag}</span>
                          <span className="mt-0.5 block font-medium">{row.name}</span>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {row.failures}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {hours(row.mtbf)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {hours(row.mttr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === "cost" ? (
        <div className="mt-4 grid gap-4">
          <Panel className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">By location</h2>
                <p className="mt-1 text-sm text-muted">
                  Parts plus labor at $95 an hour on closed orders. A row includes everything under
                  it.
                </p>
              </div>
              <ExportButton
                filename="cost-by-location.csv"
                headers={["Tag", "Name", "Parts", "Labor", "Total"]}
                rows={nodes.map((row) => [
                  row.tag,
                  row.name,
                  Math.round(row.parts),
                  Math.round(row.labor),
                  Math.round(row.total),
                ])}
              />
            </div>
            <nav
              aria-label="Cost location"
              className="mb-3 flex flex-wrap items-center gap-1 text-sm"
            >
              <button
                type="button"
                className="min-h-11 font-medium text-primary"
                onClick={() => setNodeId("")}
              >
                All locations
              </button>
              {chain.map((node) => (
                <span key={node.id} className="inline-flex items-center gap-1">
                  <span className="text-muted">/</span>
                  <button
                    type="button"
                    className="min-h-11 font-medium text-primary"
                    onClick={() => setNodeId(node.id)}
                  >
                    {node.name}
                  </button>
                </span>
              ))}
            </nav>
            {nodes.length === 0 ? (
              <EmptyNote>No closed-order cost in this cut.</EmptyNote>
            ) : (
              <ul className="divide-y divide-border">
                {nodes.map((row) => (
                  <li
                    key={`${row.id}-${row.direct}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div>
                      <p className="font-medium">{row.name}</p>
                      {row.tag ? <p className="font-mono text-xs text-muted">{row.tag}</p> : null}
                    </div>
                    <div className="flex items-center gap-3">
                      <p className="font-mono text-sm tabular-nums">{money(row.total)}</p>
                      {row.hasChildren ? (
                        <Button variant="secondary" onClick={() => setNodeId(row.id)}>
                          Open
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">By month</h2>
                <ExportButton
                  filename="cost-by-month.csv"
                  headers={["Month", "Parts", "Labor", "Total"]}
                  rows={months.map((row) => [
                    row.month,
                    Math.round(row.parts),
                    Math.round(row.labor),
                    Math.round(row.total),
                  ])}
                />
              </div>
              <ReportBars
                data={months.map((row) => ({
                  label: monthLabel(row.month),
                  total: Math.round(row.total),
                }))}
                labelKey="label"
                valueKey="total"
                valueName="Cost"
              />
            </Panel>
            <Panel className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">By work type</h2>
                <ExportButton
                  filename="cost-by-type.csv"
                  headers={["Type", "Parts", "Labor", "Total"]}
                  rows={types.map((row) => [
                    TYPE_LABEL[row.type],
                    Math.round(row.parts),
                    Math.round(row.labor),
                    Math.round(row.total),
                  ])}
                />
              </div>
              <ReportBars
                data={types.map((row) => ({
                  label: TYPE_LABEL[row.type],
                  total: Math.round(row.total),
                }))}
                labelKey="label"
                valueKey="total"
                valueName="Cost"
              />
            </Panel>
          </div>
          <Panel className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Received from vendors</h2>
              <ExportButton
                filename="cost-by-vendor.csv"
                headers={["Vendor", "Received"]}
                rows={vendors.map((row) => [row.vendor, Math.round(row.total)])}
              />
            </div>
            <p className="mb-3 text-sm text-muted">
              Quantity received times the line cost, on orders that are not drafts or cancelled.
            </p>
            {vendors.length === 0 ? (
              <EmptyNote>Nothing was received in this range.</EmptyNote>
            ) : (
              <ReportBars
                data={vendors.map((row) => ({ label: row.vendor, total: Math.round(row.total) }))}
                labelKey="label"
                valueKey="total"
                valueName="Received"
              />
            )}
          </Panel>
        </div>
      ) : null}

      {tab === "pm" ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel className="p-4">
            <h2 className="text-base font-semibold">Planned against break-fix</h2>
            <p className="mt-1 text-sm text-muted">
              Planned share is closed preventive and inspection orders divided by those plus closed
              break-fix orders.
            </p>
            <p className="mt-4 font-mono text-3xl tabular-nums">
              {ratio.ratio === null ? "—" : `${Math.round(ratio.ratio * 100)}%`}
            </p>
            <p className="mt-1 text-sm text-muted">
              {ratio.planned} planned · {ratio.reactive} break-fix
            </p>
            <div className="mt-3">
              <ExportButton
                filename="pm-ratio.csv"
                headers={["Planned", "Break-fix", "Planned share"]}
                rows={[
                  [
                    ratio.planned,
                    ratio.reactive,
                    ratio.ratio === null ? "" : Math.round(ratio.ratio * 100),
                  ],
                ]}
              />
            </div>
          </Panel>
          <Panel className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">PM compliance</h2>
                <p className="mt-1 text-sm text-muted">
                  Of the preventive orders closed that month, the share finished on or before the
                  due date.
                </p>
              </div>
              <ExportButton
                filename="pm-compliance.csv"
                headers={["Month", "On time", "Closed", "Compliance"]}
                rows={trend.map((row) => [
                  row.month,
                  row.onTime,
                  row.total,
                  row.compliance === null ? "" : Math.round(row.compliance * 100),
                ])}
              />
            </div>
            <ReportBars
              data={trend
                .filter((row) => row.total > 0)
                .map((row) => ({
                  label: monthLabel(row.month),
                  compliance: row.compliance === null ? 0 : Math.round(row.compliance * 100),
                }))}
              labelKey="label"
              valueKey="compliance"
              valueName="On time %"
            />
          </Panel>
        </div>
      ) : null}

      {codesOpen ? <CodeEditor onClose={() => setCodesOpen(false)} /> : null}
    </div>
  );
}

function ExportButton({
  filename,
  headers,
  rows,
}: {
  filename: string;
  headers: string[];
  rows: (string | number)[][];
}) {
  return (
    <Button
      variant="ghost"
      className="print:hidden"
      onClick={() => downloadCsv(filename, toCsv(headers, rows))}
    >
      Export CSV
    </Button>
  );
}

function CodeEditor({ onClose }: { onClose: () => void }) {
  const codes = useCmms((s) => s.failureCodes);
  const saveFailureCode = useCmms((s) => s.saveFailureCode);
  const setFailureCodeActive = useCmms((s) => s.setFailureCodeActive);
  const [kind, setKind] = useState<FailureCodeKind>("problem");
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const rows = codes.filter((item) => item.kind === kind);

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Failure codes"
      description="Problem, cause, and remedy lists used when a break-fix order is closed."
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          {(["problem", "cause", "remedy"] as const).map((item) => (
            <Button
              key={item}
              variant={kind === item ? "primary" : "secondary"}
              onClick={() => setKind(item)}
            >
              {item[0].toUpperCase() + item.slice(1)}
            </Button>
          ))}
        </div>
        <ul className="divide-y divide-border rounded-md border border-border">
          {rows.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span>
                <span className="font-mono text-xs text-muted">{item.code}</span> {item.label}
                {item.active ? "" : " · off"}
              </span>
              <Button
                variant="ghost"
                onClick={() => {
                  void setFailureCodeActive(item.id, !item.active).then((message) =>
                    setError(message ?? ""),
                  );
                }}
              >
                {item.active ? "Turn off" : "Turn on"}
              </Button>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-2 sm:grid-cols-[6rem_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            void saveFailureCode({ kind, code, label }).then((message) => {
              setError(message ?? "");
              if (!message) {
                setCode("");
                setLabel("");
              }
            });
          }}
        >
          <input
            className={controlClass}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code"
            aria-label="Code"
          />
          <input
            className={controlClass}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Name"
            aria-label="Name"
          />
          <Button type="submit">Add</Button>
        </form>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
