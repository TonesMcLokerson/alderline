import { useState } from "react";
import { controlClass, EmptyNote, Panel } from "@/components/cmms/bits";
import { Button } from "@/components/ui/button";
import { availabilityRatio } from "@/lib/cmms/downtime";
import { addDaysISO, prettyDate, todayISO } from "@/lib/cmms/format";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";

export function DowntimePanel({ assetId }: { assetId: string }) {
  const events = useCmms((s) => s.downtimeEvents).filter((event) => event.assetId === assetId);
  const workOrders = useCmms((s) => s.workOrders).filter((wo) => wo.assetId === assetId);
  const role = useCmms((s) => s.user?.role);
  const logDowntime = useCmms((s) => s.logDowntime);
  const mayLog = role ? can(role, "downtime.log") : false;
  const today = todayISO();
  const from = `${addDaysISO(today, -30)}T00:00:00Z`;
  const to = `${today}T23:59:59Z`;
  const ratio = availabilityRatio(events, from, to);
  const [start, setStart] = useState(`${today}T06:00`);
  const [end, setEnd] = useState(`${today}T08:00`);
  const [reason, setReason] = useState("");
  const [planned, setPlanned] = useState(false);
  const [woId, setWoId] = useState("");
  const [error, setError] = useState("");

  return (
    <section className="mt-6">
      <h2 className="text-base font-semibold">Downtime</h2>
      <p className="mt-1 text-sm text-muted">
        Availability over the last 30 days is {ratio == null ? "—" : `${Math.round(ratio * 100)}%`}. Overlapping
        events on this asset count once.
      </p>
      {events.length === 0 ? (
        <div className="mt-3">
          <EmptyNote>No downtime logged on this asset.</EmptyNote>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-surface text-sm shadow-panel">
          {events
            .slice()
            .sort((a, b) => b.start.localeCompare(a.start))
            .map((event) => (
              <li key={event.id} className="px-4 py-3">
                <p className="font-medium">
                  {event.reason}{" "}
                  <span className="font-normal text-muted">{event.planned ? "· planned" : "· unplanned"}</span>
                </p>
                <p className="text-muted">
                  {prettyDate(event.start.slice(0, 10))}
                  {event.end ? ` – ${prettyDate(event.end.slice(0, 10))}` : " · still down"}
                  {event.woId ? ` · ${workOrders.find((wo) => wo.id === event.woId)?.number ?? "work order"}` : ""}
                </p>
              </li>
            ))}
        </ul>
      )}
      {mayLog ? (
        <Panel className="mt-3 p-4">
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void logDowntime({
                assetId,
                start: new Date(start).toISOString(),
                end: end ? new Date(end).toISOString() : undefined,
                planned,
                reason,
                woId: woId || undefined,
              }).then((message) => {
                setError(message ?? "");
                if (!message) setReason("");
              });
            }}
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Start</span>
                <input className={controlClass} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">End</span>
                <input className={controlClass} type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
              </label>
            </div>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Reason</span>
              <input className={controlClass} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Work order</span>
              <select className={controlClass} value={woId} onChange={(e) => setWoId(e.target.value)}>
                <option value="">None</option>
                {workOrders.map((wo) => (
                  <option key={wo.id} value={wo.id}>
                    {wo.number} · {wo.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={planned} onChange={(e) => setPlanned(e.target.checked)} />
              Planned outage
            </label>
            <Button type="submit">Log downtime</Button>
          </form>
          {error ? (
            <p className="mt-2 text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
        </Panel>
      ) : null}
    </section>
  );
}
