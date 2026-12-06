import { useState } from "react";
import { controlClass } from "@/components/cmms/bits";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { flattenTree, levelLabel, subtreeIds } from "@/lib/cmms/hierarchy";
import { useCmms } from "@/lib/cmms/store";
import { AREAS, ASSET_LEVELS, type AssetInput, type AssetLevel } from "@/lib/cmms/types";

export function AssetForm({
  initial,
  onClose,
}: {
  initial: AssetInput & { id?: string };
  onClose: () => void;
}) {
  const assets = useCmms((s) => s.assets);
  const saveAsset = useCmms((s) => s.saveAsset);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const blocked = new Set(initial.id ? subtreeIds(assets, initial.id, true) : []);
  const parents = flattenTree(assets).filter((row) => !blocked.has(row.asset.id));

  function set<K extends keyof AssetInput>(key: K, value: AssetInput[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={initial.id ? "Edit asset" : "Add asset"}
      description="Level is a label. A component can sit under another component."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="asset-form">
            Save asset
          </Button>
        </>
      }
    >
      <form
        id="asset-form"
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void saveAsset(draft).then((message) => {
            if (message) {
              setError(message);
              return;
            }
            onClose();
          });
        }}
      >
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Tag</span>
          <input
            className={controlClass}
            value={draft.tag}
            onChange={(e) => set("tag", e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Name</span>
          <input
            className={controlClass}
            value={draft.name}
            onChange={(e) => set("name", e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Level</span>
          <select
            className={controlClass}
            value={draft.level}
            onChange={(e) => set("level", e.target.value as AssetLevel)}
          >
            {ASSET_LEVELS.map((level) => (
              <option key={level} value={level}>
                {levelLabel(level)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Parent</span>
          <select
            className={controlClass}
            value={draft.parentId ?? ""}
            onChange={(e) => set("parentId", e.target.value || null)}
          >
            <option value="">Top level</option>
            {parents.map((row) => (
              <option key={row.asset.id} value={row.asset.id}>
                {`${"· ".repeat(row.depth)}${row.asset.tag} · ${row.asset.name}`}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Area</span>
          <select
            className={controlClass}
            value={draft.area}
            onChange={(e) => set("area", e.target.value as AssetInput["area"])}
          >
            {AREAS.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">System</span>
          <input
            className={controlClass}
            value={draft.system}
            onChange={(e) => set("system", e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Class</span>
          <select
            className={controlClass}
            value={draft.criticality}
            onChange={(e) => set("criticality", e.target.value as AssetInput["criticality"])}
          >
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Status</span>
          <select
            className={controlClass}
            value={draft.status}
            onChange={(e) => set("status", e.target.value as AssetInput["status"])}
          >
            <option value="running">Running</option>
            <option value="degraded">Degraded</option>
            <option value="down">Down</option>
            <option value="standby">Standby</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Maker</span>
          <input
            className={controlClass}
            value={draft.manufacturer}
            onChange={(e) => set("manufacturer", e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Model</span>
          <input
            className={controlClass}
            value={draft.model}
            onChange={(e) => set("model", e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Installed</span>
          <input
            className={controlClass}
            type="date"
            value={draft.installed}
            onChange={(e) => set("installed", e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Design life, years</span>
          <input
            className={controlClass}
            inputMode="numeric"
            value={String(draft.designLifeYears)}
            onChange={(e) => set("designLifeYears", Number(e.target.value))}
          />
        </label>
        {error ? (
          <p className="text-sm text-danger sm:col-span-2" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
