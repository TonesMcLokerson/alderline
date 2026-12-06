import { useState } from "react";
import { controlClass, EmptyNote, Panel } from "@/components/cmms/bits";
import { Button } from "@/components/ui/button";
import { num, prettyDate, todayISO } from "@/lib/cmms/format";
import { forecastMeter, planDueDate } from "@/lib/cmms/meters";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";
import type { MeterUnit, PmTrigger } from "@/lib/cmms/types";

const UNITS: MeterUnit[] = ["hours", "cycles", "tons", "counts"];
const TRIGGERS: { id: PmTrigger; label: string }[] = [
  { id: "calendar", label: "Calendar" },
  { id: "meter", label: "Meter" },
  { id: "first", label: "Whichever is first" },
];

export function MetersPanel({ assetId }: { assetId: string }) {
  const allMeters = useCmms((s) => s.meters);
  const readings = useCmms((s) => s.meterReadings);
  const allPlans = useCmms((s) => s.plans);
  const meters = allMeters.filter((meter) => meter.assetId === assetId);
  const plans = allPlans.filter((plan) => plan.assetId === assetId);
  const role = useCmms((s) => s.user?.role);
  const saveMeter = useCmms((s) => s.saveMeter);
  const recordReading = useCmms((s) => s.recordReading);
  const setPlanTrigger = useCmms((s) => s.setPlanTrigger);
  const mayEdit = role ? can(role, "asset.edit") : false;
  const mayRead = role ? can(role, "meter.read") : false;
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<MeterUnit>("hours");
  const [error, setError] = useState("");
  const today = todayISO();

  return (
    <section className="mt-6">
      <h2 className="text-base font-semibold">Meters</h2>
      <p className="mt-1 text-sm text-muted">
        Readings only move forward. A plan can follow the calendar, the meter, or whichever comes
        first.
      </p>
      {meters.length === 0 ? (
        <div className="mt-3">
          <EmptyNote>No meter on this asset yet.</EmptyNote>
        </div>
      ) : (
        <div className="mt-3 grid gap-3">
          {meters.map((meter) => {
            const history = readings
              .filter((reading) => reading.meterId === meter.id)
              .sort((a, b) => b.at.localeCompare(a.at));
            const latest = history[0];
            return (
              <Panel key={meter.id} className="p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{meter.name}</h3>
                  <p className="font-mono text-sm tabular-nums">
                    {latest ? `${num(latest.value)} ${meter.unit}` : "No reading"}
                  </p>
                </div>
                {mayRead ? (
                  <ReadingForm
                    onSubmit={async (value, at) => {
                      const message = await recordReading({ meterId: meter.id, value, at });
                      setError(message ?? "");
                      return !message;
                    }}
                  />
                ) : null}
                {history.length > 0 ? (
                  <ul className="mt-3 divide-y divide-border text-sm">
                    {history.slice(0, 6).map((reading) => (
                      <li key={reading.id} className="flex flex-wrap justify-between gap-2 py-2">
                        <span className="font-mono tabular-nums">
                          {num(reading.value)} {meter.unit}
                        </span>
                        <span className="text-muted">
                          {prettyDate(reading.at)} · {reading.by}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Panel>
            );
          })}
        </div>
      )}
      {mayEdit ? (
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[1fr_9rem_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            void saveMeter({ assetId, name, unit }).then((message) => {
              setError(message ?? "");
              if (!message) setName("");
            });
          }}
        >
          <input
            className={controlClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Meter name, such as run hours"
            aria-label="Meter name"
          />
          <select
            className={controlClass}
            value={unit}
            aria-label="Meter unit"
            onChange={(e) => setUnit(e.target.value as MeterUnit)}
          >
            {UNITS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <Button type="submit">Add meter</Button>
        </form>
      ) : null}
      {plans.length > 0 ? (
        <div className="mt-4 grid gap-3">
          {plans.map((plan) => {
            const meter = meters.find((item) => item.id === plan.meterId);
            const history = readings.filter((reading) => reading.meterId === plan.meterId);
            const forecast =
              meter && plan.meterInterval
                ? forecastMeter(history, plan.meterInterval, plan.lastMeter, today)
                : null;
            const due = planDueDate(plan, forecast?.date ?? null);
            return (
              <Panel key={plan.id} className="p-4 text-sm">
                <p className="font-medium">{plan.title}</p>
                <p className="mt-1 text-muted">
                  {(plan.trigger ?? "calendar") === "calendar"
                    ? `Calendar every ${plan.intervalDays} days`
                    : `${plan.trigger === "meter" ? "Meter" : "Whichever is first"} · every ${plan.meterInterval ?? "—"} ${meter?.unit ?? ""}`}
                  {" · due "}
                  {prettyDate(due)}
                  {forecast?.perDay
                    ? ` · about ${num(forecast.perDay, 1)} ${meter?.unit ?? ""} a day`
                    : ""}
                </p>
                {mayEdit && meters.length > 0 ? (
                  <PlanTriggerForm
                    meterId={plan.meterId ?? meters[0]?.id ?? ""}
                    interval={plan.meterInterval ?? 500}
                    trigger={plan.trigger ?? "calendar"}
                    meters={meters.map((item) => ({ id: item.id, name: item.name }))}
                    onSave={(input) =>
                      setPlanTrigger({ planId: plan.id, ...input }).then((message) => {
                        setError(message ?? "");
                      })
                    }
                  />
                ) : null}
              </Panel>
            );
          })}
        </div>
      ) : null}
      {error ? (
        <p className="mt-2 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function ReadingForm({ onSubmit }: { onSubmit: (value: number, at: string) => Promise<boolean> }) {
  const [value, setValue] = useState("");
  const [at, setAt] = useState(todayISO());
  return (
    <form
      className="mt-3 grid gap-2 sm:grid-cols-[1fr_10rem_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit(Number(value), at).then((ok) => {
          if (ok) setValue("");
        });
      }}
    >
      <input
        className={controlClass}
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="New reading"
        aria-label="New reading"
      />
      <input
        className={controlClass}
        type="date"
        value={at}
        aria-label="Reading date"
        onChange={(e) => setAt(e.target.value)}
      />
      <Button type="submit">Record</Button>
    </form>
  );
}

function PlanTriggerForm({
  trigger,
  meterId,
  interval,
  meters,
  onSave,
}: {
  trigger: PmTrigger;
  meterId: string;
  interval: number;
  meters: { id: string; name: string }[];
  onSave: (input: { trigger: PmTrigger; meterId?: string; meterInterval?: number }) => void;
}) {
  const [mode, setMode] = useState(trigger);
  const [meter, setMeter] = useState(meterId);
  const [every, setEvery] = useState(String(interval));
  return (
    <form
      className="mt-3 grid gap-2 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          trigger: mode,
          meterId: meter,
          meterInterval: Number(every),
        });
      }}
    >
      <label className="grid gap-1.5">
        <span className="font-medium">Trigger</span>
        <select
          className={controlClass}
          value={mode}
          onChange={(e) => setMode(e.target.value as PmTrigger)}
        >
          {TRIGGERS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5">
        <span className="font-medium">Meter</span>
        <select className={controlClass} value={meter} onChange={(e) => setMeter(e.target.value)}>
          {meters.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5">
        <span className="font-medium">Every</span>
        <input
          className={controlClass}
          inputMode="decimal"
          value={every}
          onChange={(e) => setEvery(e.target.value)}
        />
      </label>
      <Button className="self-end" type="submit" variant="secondary">
        Save trigger
      </Button>
    </form>
  );
}
