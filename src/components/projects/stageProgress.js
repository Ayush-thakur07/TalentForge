// Maps free-form stage strings into one of four editorial progress steps.
export function getStageProgress(stage = "") {
  const normalized = stage.toLowerCase();

  if (normalized.includes("live") || normalized.includes("launched") || normalized.includes("deployed")) return 4;
  if (normalized.includes("beta") || normalized.includes("test") || normalized.includes("release")) return 3;
  if (normalized.includes("prototype") || normalized.includes("mvp") || normalized.includes("development") || normalized.includes("alpha")) return 2;
  return 1;
}
