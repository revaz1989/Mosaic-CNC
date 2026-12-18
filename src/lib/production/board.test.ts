import { expect, it } from "vitest";
import {
  workshopDate,
  duration,
  matchesJob,
  laneOf,
  stageOf,
  nextLabel,
  type State,
} from "./board";
const now = Date.parse("2026-12-18T12:00:00Z");
it("renders a stable Tbilisi date on either side of midnight", () => {
  expect(workshopDate("2026-12-18T20:05:00Z", true)).toBe("19.12.2026 · 00:05");
});
const state: State = {
  step: "prepare",
  hold: null,
  needsUsage: false,
  until: null,
};
it.each(["approval", "stock", "paused", "mismatch"] as const)(
  "counts %s blockers once, keeping the original phase",
  (hold) => {
    const job = { ...state, step: "resume" as const, hold };
    expect(laneOf(job)).toBe("hold");
    expect(stageOf(job, now)).toBe(1);
    expect(nextLabel(job, now, false)).not.toBe("Resume cutting");
  },
);
it("keeps curing in assembly until the recorded deadline", () => {
  const job: State = { ...state, step: "pack", until: "2026-12-18T13:15:00Z" };
  expect(stageOf(job, now)).toBe(2);
  expect(nextLabel(job, now, false)).toBe("Curing · 1h 15m");
  expect(stageOf(job, now + 75 * 60000)).toBe(3);
  expect(nextLabel(job, now + 75 * 60000, false)).toBe("Inspect and pack");
});
it.each(["deliver", "install", "handover"] as const)(
  "counts %s as ready but not completed",
  (step) => {
    expect(laneOf({ ...state, step })).toBe("ready");
    expect(stageOf({ ...state, step }, now)).toBe(4);
  },
);
it("never counts archived jobs as ready or blocked", () => {
  expect(laneOf({ ...state, step: "cancelled", hold: "paused" })).toBe(
    "cancelled",
  );
  expect(stageOf({ ...state, step: "cancelled" }, now)).toBe(-1);
  expect(laneOf({ ...state, step: "completed" })).toBe("completed");
  expect(stageOf({ ...state, step: "completed" }, now)).toBe(5);
});
it("shows the prerequisite before the first tile check", () => {
  expect(
    nextLabel({ ...state, step: "first", needsUsage: true }, now, false),
  ).toBe("Record stone usage");
  expect(stageOf({ ...state, step: "cut" }, now)).toBe(1);
  expect(duration(120, true)).toBe("2 სთ");
});
it("searches a project across number, design, pattern code and order", () => {
  const j = {
    jobNumber: "JOB-354",
    design: "Triple Chevron",
    order: "ORD-18",
    code: "MZ-07",
  };
  expect(matchesJob(j, " chevron  354 mz-07 ord-18 ")).toBe(true);
  expect(matchesJob({ ...j, order: null }, "ORD")).toBe(false);
});
