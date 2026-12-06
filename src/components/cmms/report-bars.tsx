import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function ReportBars({
  data,
  labelKey,
  valueKey,
  valueName,
}: {
  data: Array<Record<string, string | number>>;
  labelKey: string;
  valueKey: string;
  valueName: string;
}) {
  if (data.length === 0) return null;
  return (
    <div className="h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, left: 0, bottom: 4 }}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey={labelKey}
            width={128}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--color-muted)", fontSize: 12 }}
          />
          <Tooltip
            cursor={{ fill: "var(--color-surface-2)" }}
            formatter={(value) => [value, valueName]}
            contentStyle={{
              background: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              borderRadius: 8,
              color: "var(--color-fg)",
              fontSize: 13,
            }}
          />
          <Bar
            dataKey={valueKey}
            fill="var(--color-primary)"
            radius={[0, 3, 3, 0]}
            barSize={14}
            isAnimationActive={false}
          >
            <LabelList
              dataKey={valueKey}
              position="right"
              fill="var(--color-muted)"
              fontSize={12}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
