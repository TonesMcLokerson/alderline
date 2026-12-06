export type MeterTone = "primary" | "good" | "warn" | "danger";

export function conditionTone(value: number): MeterTone {
  if (value < 45) return "danger";
  if (value < 60) return "warn";
  if (value < 75) return "primary";
  return "good";
}

export function lifeTone(value: number): MeterTone {
  if (value >= 100) return "danger";
  if (value >= 85) return "warn";
  if (value >= 70) return "primary";
  return "good";
}
