import type { CheckAnswer, CheckItem } from "@/lib/cmms/types";

export function ensureChecklists<T extends object>(
  data: T & { checklistTemplates?: unknown; checklistRuns?: unknown },
) {
  return {
    ...data,
    checklistTemplates: Array.isArray(data.checklistTemplates) ? data.checklistTemplates : [],
    checklistRuns: Array.isArray(data.checklistRuns) ? data.checklistRuns : [],
  };
}

export function itemFailed(item: CheckItem, answer: CheckAnswer | undefined) {
  if (!answer) return true;
  if (item.kind === "passfail") return answer.pass !== true;
  if (item.kind === "number") {
    if (answer.number == null || Number.isNaN(answer.number)) return true;
    if (item.min != null && answer.number < item.min) return true;
    if (item.max != null && answer.number > item.max) return true;
    return false;
  }
  return false;
}
