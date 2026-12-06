import { controlClass } from "@/components/cmms/bits";
import { flattenTree } from "@/lib/cmms/hierarchy";
import { useCmms } from "@/lib/cmms/store";
import { cn } from "@/lib/utils";

export function NodeFilter({
  id,
  value,
  onChange,
  label = "Location",
}: {
  id: string;
  value: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  const assets = useCmms((s) => s.assets);
  const rows = flattenTree(assets);
  return (
    <label className="grid gap-1.5 text-sm" htmlFor={id}>
      <span className="font-medium">{label}</span>
      <select
        id={id}
        className={cn(controlClass, "w-full sm:w-auto sm:max-w-md sm:min-w-64")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">All locations</option>
        {rows.map((row) => (
          <option key={row.asset.id} value={row.asset.id}>
            {`${"· ".repeat(row.depth)}${row.asset.tag} · ${row.asset.name}`}
          </option>
        ))}
      </select>
    </label>
  );
}
