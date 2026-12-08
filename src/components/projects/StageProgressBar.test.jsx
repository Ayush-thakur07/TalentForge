import { expect, test } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import StageProgressBar from "./StageProgressBar";
import { getStageProgress } from "./stageProgress";

test("maps common stage names to the four progress steps", () => {
  expect(getStageProgress("Beta Prototype")).toBe(3);
  expect(getStageProgress("MVP")).toBe(2);
  expect(getStageProgress("Production Live")).toBe(4);
});

test("renders stage name and progress accessibility text", () => {
  render(<StageProgressBar stage="Beta Testing" />);
  expect(screen.getByLabelText("Development stage: Beta Testing")).toBeInTheDocument();
  expect(screen.getByText("Beta Testing")).toBeInTheDocument();
});
