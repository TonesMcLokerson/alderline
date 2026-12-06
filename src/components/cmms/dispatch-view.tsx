import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PageIntro, PriorityBadge } from "@/components/cmms/bits";
import { controlClass } from "@/components/cmms/bits";
import { backlog, crewOnShift, openFor } from "@/lib/cmms/dispatch";
import { todayISO } from "@/lib/cmms/format";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";

export function DispatchView() {
  const workOrders = useCmms((s) => s.workOrders);
  const technicians = useCmms((s) => s.technicians);
  const user = useCmms((s) => s.user);
  const assignWork = useCmms((s) => s.assignWork);
  const mayAssign = user ? can(user.role, "work.assign") : false;
  const mine = user?.role === "technician" ? user.name : "";
  const shifts = [...new Set(technicians.map((tech) => tech.shift))];
  const [shift, setShift] = useState(shifts[0] ?? "Days");
  const [day, setDay] = useState(todayISO());
  const crew = mine ? technicians.filter((tech) => tech.name === mine) : crewOnShift(technicians, shift);
  const waiting = backlog(workOrders, technicians).filter((wo) => wo.dueAt <= day || wo.openedAt <= day);

  useEffect(() => {
    document.title = mine ? "My work · Alderline" : "Dispatch · Alderline";
  }, [mine]);

  return (
    <div>
      <PageIntro
        kicker={mine ? "My work" : "Dispatch"}
        title={mine ? mine : "Who has what"}
        lede={
          mine
            ? "Open orders assigned to you."
            : "The crew on this shift, the work in their name, and the backlog nobody owns yet."
        }
      />
      {mine ? null : (
        <div className="mb-4 flex flex-wrap gap-3">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Day</span>
            <input className={controlClass} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Shift</span>
            <select className={controlClass} value={shift} onChange={(e) => setShift(e.target.value)}>
              {shifts.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {crew.map((tech) => {
          const orders = openFor(workOrders, tech.name);
          return (
            <section key={tech.id} className="rounded-lg border border-border bg-surface p-4 shadow-panel">
              <h2 className="font-semibold">
                {tech.name}{" "}
                <span className="font-normal text-muted">
                  · {tech.trade} · {orders.length} open
                </span>
              </h2>
              <ul className="mt-3 grid gap-2">
                {orders.map((wo) => (
                  <OrderRow key={wo.id} id={wo.id} title={wo.title} number={wo.number} priority={wo.priority} due={wo.dueAt} assetId={wo.assetId} />
                ))}
                {orders.length === 0 ? <li className="text-sm text-muted">Nothing open.</li> : null}
              </ul>
            </section>
          );
        })}
        {mine ? null : (
          <section className="rounded-lg border border-border bg-surface p-4 shadow-panel lg:col-span-2">
            <h2 className="font-semibold">Unassigned · {waiting.length}</h2>
            <ul className="mt-3 grid gap-2">
              {waiting.map((wo) => (
                <li key={wo.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                  <OrderRow id={wo.id} title={wo.title} number={wo.number} priority={wo.priority} due={wo.dueAt} assetId={wo.assetId} />
                  {mayAssign ? (
                    <select
                      className={controlClass}
                      aria-label={`Assign ${wo.number}`}
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) void assignWork(wo.id, e.target.value);
                      }}
                    >
                      <option value="">Assign</option>
                      {technicians.map((tech) => (
                        <option key={tech.id} value={tech.name}>
                          {tech.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function OrderRow({
  id,
  number,
  title,
  priority,
  due,
  assetId,
}: {
  id: string;
  number: string;
  title: string;
  priority: "emergency" | "high" | "medium" | "low";
  due: string;
  assetId: string;
}) {
  return (
    <div className="min-w-0">
      <p className="font-mono text-xs text-muted">{number}</p>
      <p className="font-medium">
        <Link to="/assets/$assetId" params={{ assetId }} className="hover:text-primary hover:underline">
          {title}
        </Link>
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
        <PriorityBadge priority={priority} />
        Due {due}
      </p>
      <span className="sr-only">{id}</span>
    </div>
  );
}
