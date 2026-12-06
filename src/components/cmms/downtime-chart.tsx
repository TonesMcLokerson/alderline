import { useEffect, useState, type ComponentType } from "react";
import type { AreaHours } from "@/lib/cmms/metrics";

export function DowntimeChart({ data }: { data: AreaHours[] }) {
  const [Impl, setImpl] = useState<ComponentType<{ data: AreaHours[] }> | null>(null);

  useEffect(() => {
    let live = true;
    void import("./downtime-chart-impl").then((mod) => {
      if (live) setImpl(() => mod.DowntimeChartImpl);
    });
    return () => {
      live = false;
    };
  }, []);

  if (data.length === 0) {
    return <p className="text-sm text-muted">No downtime recorded in the last 90 days.</p>;
  }

  return (
    <div>
      {Impl ? (
        <Impl data={data} />
      ) : (
        <div className="h-64 rounded-md bg-surface-2" aria-hidden="true" />
      )}
      <ul className="sr-only">
        {data.map((row) => (
          <li key={row.area}>
            {row.area}: {row.hours} hours
          </li>
        ))}
      </ul>
    </div>
  );
}
