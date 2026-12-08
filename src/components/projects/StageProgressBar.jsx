import { getStageProgress } from "./stageProgress";

export default function StageProgressBar({ stage }) {
  const stages = ["Idea", "Prototype", "Beta", "Live"];
  const progress = getStageProgress(stage);

  return (
    <div className="bop-stage-progress" aria-label={`Development stage: ${stage || "Idea"}`}>
      <div className="bop-stage-track">
        {stages.map((label, index) => (
          <span
            key={label}
            className={`bop-stage-node ${index + 1 <= progress ? "active" : ""}`}
            title={label}
          >
            {index + 1 < progress && <i className="bi bi-check" />}
          </span>
        ))}
      </div>
      <span className="bop-stage-label">{stage || "Idea"}</span>
    </div>
  );
}
