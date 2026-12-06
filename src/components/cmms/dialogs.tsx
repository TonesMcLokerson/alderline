import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { controlClass } from "@/components/cmms/bits";
import { cn } from "@/lib/utils";
import { addDaysISO, todayISO } from "@/lib/cmms/format";
import { flattenTree } from "@/lib/cmms/hierarchy";
import { useCmms } from "@/lib/cmms/store";
import { FAILURE_CODES, type FailureCode, type Priority, type WoType } from "@/lib/cmms/types";

export function ComposerDialog() {
  const composer = useCmms((s) => s.composer);
  const close = useCmms((s) => s.closeComposer);
  const create = useCmms((s) => s.createWorkOrder);
  const assets = useCmms((s) => s.assets);
  const technicians = useCmms((s) => s.technicians);

  const [assetId, setAssetId] = useState("");
  const [type, setType] = useState<WoType>("corrective");
  const [priority, setPriority] = useState<Priority>("high");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [failureCode, setFailureCode] = useState("UNK");
  const [assignee, setAssignee] = useState("");
  const [dueAt, setDueAt] = useState(todayISO());
  const [takeDown, setTakeDown] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!composer) return;
    const rows = flattenTree(assets).filter((row) => !row.asset.retired);
    const first =
      rows.find((row) => row.asset.level === "machine" || row.asset.level === "component")?.asset
        .id ??
      rows[0]?.asset.id ??
      "";
    setAssetId(composer.assetId ?? first);
    setType(composer.type ?? "corrective");
    setPriority(composer.priority ?? (composer.type === "preventive" ? "medium" : "high"));
    setTitle("");
    setDescription("");
    setFailureCode("UNK");
    setAssignee(technicians[0]?.name ?? "");
    setDueAt(addDaysISO(todayISO(), composer.priority === "emergency" ? 0 : 2));
    setTakeDown((composer.type ?? "corrective") === "corrective");
    setError("");
  }, [composer, assets, technicians]);

  if (!composer) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!assetId) {
      setError("Choose an asset.");
      return;
    }
    if (title.trim().length < 4) {
      setError("Give the order a short title.");
      return;
    }
    if (!dueAt) {
      setError("Set a due date.");
      return;
    }
    const id = await create({
      assetId,
      type,
      priority,
      title,
      description,
      failureCode,
      assignee,
      dueAt,
      takeDown: type === "corrective" && takeDown,
    });
    const number = useCmms.getState().workOrders.find((wo) => wo.id === id)?.number;
    toast(`Opened ${number ?? "work order"}`);
  }

  const tree = flattenTree(assets).filter((row) => !row.asset.retired);

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title="New work order"
      description="Break-fix, inspection, or a one-off preventive job."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form="new-work-order">
            Open order
          </Button>
        </>
      }
    >
      <form id="new-work-order" className="grid gap-3" onSubmit={submit}>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Asset</span>
          <select
            className={controlClass}
            value={assetId}
            onChange={(e) => setAssetId(e.target.value)}
          >
            {tree.map((row) => (
              <option key={row.asset.id} value={row.asset.id}>
                {`${"· ".repeat(row.depth)}${row.asset.tag} · ${row.asset.name}`}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Type</span>
            <select
              className={controlClass}
              value={type}
              onChange={(e) => {
                const next = e.target.value as WoType;
                setType(next);
                if (next !== "corrective") setTakeDown(false);
              }}
            >
              <option value="corrective">Break-fix</option>
              <option value="inspection">Inspection</option>
              <option value="preventive">Preventive</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Priority</span>
            <select
              className={controlClass}
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
            >
              <option value="emergency">Emergency</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
        </div>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Title</span>
          <input
            className={controlClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What failed, or what to do"
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">What the crew should know</span>
          <textarea
            className={cn(controlClass, "h-24 py-2")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Symptoms, interlocks, access"
          />
        </label>
        {type === "corrective" ? (
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Failure code</span>
            <select
              className={controlClass}
              value={failureCode}
              onChange={(e) => setFailureCode(e.target.value)}
            >
              {FAILURE_CODES.map((f) => (
                <option key={f.code} value={f.code}>
                  {f.code} · {f.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Assignee</span>
            <select
              className={controlClass}
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
            >
              {technicians.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name} · {t.trade}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Due</span>
            <input
              className={controlClass}
              type="date"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
            />
          </label>
        </div>
        {type === "corrective" ? (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={takeDown}
              onChange={(e) => setTakeDown(e.target.checked)}
            />
            <span>Mark the asset degraded, or down if this is an emergency</span>
          </label>
        ) : null}
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

export function CompleteDialog() {
  const completingId = useCmms((s) => s.completingId);
  const close = useCmms((s) => s.closeComplete);
  const complete = useCmms((s) => s.completeWorkOrder);
  const workOrders = useCmms((s) => s.workOrders);
  const assets = useCmms((s) => s.assets);
  const wo = workOrders.find((w) => w.id === completingId);
  const asset = assets.find((a) => a.id === wo?.assetId);
  const failureCodes = useCmms((s) => s.failureCodes);

  const [labor, setLabor] = useState("0");
  const [down, setDown] = useState("0");
  const [parts, setParts] = useState("0");
  const [notes, setNotes] = useState("");
  const [returnToService, setReturnToService] = useState(true);
  const [problemCode, setProblemCode] = useState("");
  const [causeCode, setCauseCode] = useState("");
  const [remedyCode, setRemedyCode] = useState("");
  const [error, setError] = useState("");

  const problems = failureCodes.filter((code) => code.kind === "problem" && code.active);
  const causes = failureCodes.filter((code) => code.kind === "cause" && code.active);
  const remedies = failureCodes.filter((code) => code.kind === "remedy" && code.active);

  useEffect(() => {
    if (!wo) return;
    setLabor(String(wo.laborHours || ""));
    setDown(String(wo.downtimeHours || ""));
    setParts(String(wo.partsCost || ""));
    setNotes(wo.notes);
    setReturnToService(asset?.status === "down" || asset?.status === "degraded");
    const reported = failureCodes.find(
      (code) => code.kind === "problem" && code.code === wo.failureCode,
    );
    setProblemCode(wo.problemCode ?? reported?.id ?? "");
    setCauseCode(wo.causeCode ?? "");
    setRemedyCode(wo.remedyCode ?? "");
    setError("");
  }, [wo, asset?.status, failureCodes]);

  if (!wo) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!wo) return;
    if (wo.type === "corrective" && (!problemCode || !causeCode || !remedyCode)) {
      setError("Choose a problem, a cause, and a remedy.");
      return;
    }
    await complete(wo.id, {
      laborHours: Math.max(0, Number(labor) || 0),
      downtimeHours: Math.max(0, Number(down) || 0),
      partsCost: Math.max(0, Number(parts) || 0),
      notes,
      returnToService,
      problemCode: wo.type === "corrective" ? problemCode : undefined,
      causeCode: wo.type === "corrective" ? causeCode : undefined,
      remedyCode: wo.type === "corrective" ? remedyCode : undefined,
    });
    toast(`Closed ${wo.number}`);
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={`Close ${wo.number}`}
      description={wo.title}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Back
          </Button>
          <Button type="submit" form="close-work-order">
            Complete order
          </Button>
        </>
      }
    >
      <form id="close-work-order" className="grid gap-3" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Labor hours</span>
            <input
              className={controlClass}
              inputMode="decimal"
              value={labor}
              onChange={(e) => setLabor(e.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Downtime hours</span>
            <input
              className={controlClass}
              inputMode="decimal"
              value={down}
              onChange={(e) => setDown(e.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Parts cost</span>
            <input
              className={controlClass}
              inputMode="decimal"
              value={parts}
              onChange={(e) => setParts(e.target.value)}
            />
          </label>
        </div>
        {wo.type === "corrective" ? (
          <div className="grid gap-3">
            <CodeSelect
              label="Problem"
              value={problemCode}
              onChange={setProblemCode}
              options={problems}
            />
            <CodeSelect label="Cause" value={causeCode} onChange={setCauseCode} options={causes} />
            <CodeSelect
              label="Remedy"
              value={remedyCode}
              onChange={setRemedyCode}
              options={remedies}
            />
          </div>
        ) : null}
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Close-out note</span>
          <textarea
            className={cn(controlClass, "h-24 py-2")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={returnToService}
            onChange={(e) => setReturnToService(e.target.checked)}
          />
          <span>Return {asset?.tag ?? "asset"} to running</span>
        </label>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

function CodeSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FailureCode[];
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      <select className={controlClass} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose</option>
        {options.map((code) => (
          <option key={code.id} value={code.id}>
            {code.code} · {code.label}
          </option>
        ))}
      </select>
    </label>
  );
}
