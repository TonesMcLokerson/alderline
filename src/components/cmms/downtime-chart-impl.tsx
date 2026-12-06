import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AreaHours } from "@/lib/cmms/metrics";

export function DowntimeChartImpl({ data }: { data: AreaHours[] }) {
  return (
    <div className="h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, left: 0, bottom: 4 }}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="area"
            width={88}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--color-muted)", fontSize: 12 }}
          />
          <Tooltip
            cursor={{ fill: "var(--color-surface-2)" }}
            formatter={(value) => [`${value} h`, "Downtime"]}
            contentStyle={{
              background: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              borderRadius: 8,
              color: "var(--color-fg)",
              fontSize: 13,
            }}
          />
          <Bar
            dataKey="hours"
            fill="var(--color-primary)"
            radius={[0, 3, 3, 0]}
            barSize={14}
            isAnimationActive={false}
          >
            <LabelList dataKey="hours" position="right" fill="var(--color-muted)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
