import { useState } from "react";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/cmms/bits";
import { itemFailed } from "@/lib/cmms/checklists";
import { todayISO } from "@/lib/cmms/format";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";
import type { CheckAnswer, WorkOrder } from "@/lib/cmms/types";

export function ChecklistOnWo({ wo }: { wo: WorkOrder }) {
  const plans = useCmms((s) => s.plans);
  const templates = useCmms((s) => s.checklistTemplates);
  const runs = useCmms((s) => s.checklistRuns);
  const role = useCmms((s) => s.user?.role);
  const saveChecklist = useCmms((s) => s.saveChecklist);
  const attachChecklist = useCmms((s) => s.attachChecklist);
  const recordChecklist = useCmms((s) => s.recordChecklist);
  const createWorkOrder = useCmms((s) => s.createWorkOrder);
  const plan = plans.find((item) => item.id === wo.planId);
  const template = templates.find((item) => item.id === plan?.checklistId);
  const history = runs.filter((run) => run.woId === wo.id);
  const mayEdit = role ? can(role, "checklist.edit") : false;
  const mayFill = role ? can(role, "checklist.fill") : false;
  const [answers, setAnswers] = useState<Record<string, CheckAnswer>>({});
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<string[]>([]);

  if (!plan) return null;

  async function addList() {
    const id = await saveChecklist({
      name: plan?.title ?? "Inspection",
      items: [
        { id: "", prompt: "Passed visual check", kind: "passfail" },
        { id: "", prompt: "Reading within limits", kind: "number", min: 0, max: 100 },
        { id: "", prompt: "Notes", kind: "text" },
      ],
    });
    if (!id || id.includes(" ")) {
      setError(id ?? "Could not add the list.");
      return;
    }
    const message = await attachChecklist(plan!.id, id);
    setError(message ?? "");
  }

  if (!template) {
    if (!mayEdit) return null;
    return (
      <div className="mt-3">
        <Button variant="secondary" onClick={() => void addList()}>
          Add inspection list
        </Button>
        {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      </div>
    );
  }

  const failed = template.items.filter((item) => itemFailed(item, answers[item.id]));

  return (
    <div className="mt-3 rounded-md border border-border bg-surface-2/60 p-3">
      <p className="text-sm font-semibold">{template.name}</p>
      {mayFill && wo.status !== "cancelled" ? (
        <div className="mt-2 grid gap-3">
          {template.items.map((item) => {
            const answer = answers[item.id] ?? { itemId: item.id };
            return (
              <div key={item.id}>
                <p className="text-sm font-medium">{item.prompt}</p>
                {item.kind === "passfail" ? (
                  <div className="mt-1 flex gap-2">
                    <Button
                      variant={answer.pass === true ? "primary" : "secondary"}
                      onClick={() => setAnswers((current) => ({ ...current, [item.id]: { itemId: item.id, pass: true } }))}
                    >
                      Pass
                    </Button>
                    <Button
                      variant={answer.pass === false ? "primary" : "secondary"}
                      onClick={() => setAnswers((current) => ({ ...current, [item.id]: { itemId: item.id, pass: false } }))}
                    >
                      Fail
                    </Button>
                  </div>
                ) : null}
                {item.kind === "number" ? (
                  <input
                    className={`${controlClass} mt-1`}
                    inputMode="decimal"
                    aria-label={item.prompt}
                    value={answer.number ?? ""}
                    placeholder={item.min != null ? `${item.min}–${item.max}` : "Number"}
                    onChange={(e) =>
                      setAnswers((current) => ({
                        ...current,
                        [item.id]: { itemId: item.id, number: Number(e.target.value) },
                      }))
                    }
                  />
                ) : null}
                {item.kind === "text" ? (
                  <input
                    className={`${controlClass} mt-1`}
                    aria-label={item.prompt}
                    value={answer.text ?? ""}
                    onChange={(e) =>
                      setAnswers((current) => ({
                        ...current,
                        [item.id]: { itemId: item.id, text: e.target.value },
                      }))
                    }
                  />
                ) : null}
              </div>
            );
          })}
          <Button
            onClick={() => {
              void recordChecklist({
                templateId: template.id,
                woId: wo.id,
                answers: template.items.map((item) => answers[item.id] ?? { itemId: item.id }),
              }).then((message) => setError(message ?? ""));
            }}
          >
            Save checklist
          </Button>
          {failed
            .filter((item) => answers[item.id])
            .map((item) => (
              <Button
                key={item.id}
                variant="secondary"
                onClick={() => {
                  void createWorkOrder({
                    assetId: wo.assetId,
                    type: "corrective",
                    priority: "high",
                    title: `Follow-up: ${item.prompt}`,
                    description: `Failed on ${wo.number}. ${item.prompt}`,
                    assignee: wo.assignee,
                    dueAt: todayISO(),
                    takeDown: false,
                  }).then(() => setSaved((current) => [...current, item.id]));
                }}
              >
                {saved.includes(item.id) ? "Break-fix opened" : `Open break-fix for ${item.prompt}`}
              </Button>
            ))}
        </div>
      ) : null}
      {history.length > 0 ? (
        <ul className="mt-3 text-sm text-muted">
          {history.map((run) => (
            <li key={run.id}>
              Saved {run.at} by {run.by}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
    </div>
  );
}
