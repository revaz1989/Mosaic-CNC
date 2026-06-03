import { describe, expect, it } from "vitest";
import {
  areProjectStagesResolved,
  canTransition,
  canUpdateStageInOrder,
  createJobSchema,
  isTerminalJobStatus,
  updateProjectStageSchema,
} from "./production";

describe("production workflow validation", () => {
  it("allows only configured status transitions", () => {
    expect(canTransition("PLANNED", "STOCK_CONFIRMED")).toBe(true);
    expect(canTransition("PLANNED", "COMPLETED")).toBe(false);
    expect(canTransition("CUTTING", "CANCELLED")).toBe(true);
  });

  it("identifies closed job states", () => {
    expect(isTerminalJobStatus("COMPLETED")).toBe(true);
    expect(isTerminalJobStatus("CANCELLED")).toBe(true);
    expect(isTerminalJobStatus("CUTTING")).toBe(false);
  });

  it("accepts optional manual planned hours for new jobs", () => {
    expect(createJobSchema.parse({ plannedDurationHours: "12.5" })).toMatchObject({
      plannedDurationHours: 12.5,
    });
    expect(createJobSchema.parse({})).toEqual({});
    expect(createJobSchema.safeParse({ plannedDurationHours: "-1" }).success).toBe(
      false,
    );
    expect(createJobSchema.safeParse({ plannedDurationHours: "0.1" }).success).toBe(
      false,
    );
  });

  it("parses optional project stage quantity, including clearing it", () => {
    expect(
      updateProjectStageSchema.parse({
        version: "1",
        status: "PENDING",
        quantity: "3",
      }),
    ).toMatchObject({ quantity: 3 });
    expect(
      updateProjectStageSchema.parse({
        version: "1",
        status: "PENDING",
        quantity: "",
      }),
    ).toMatchObject({ quantity: null });
  });

  it("requires all stages to be resolved before job completion", () => {
    expect(
      areProjectStagesResolved([
        { status: "DONE" },
        { status: "SKIPPED" },
      ]),
    ).toBe(true);
    expect(
      areProjectStagesResolved([
        { status: "DONE" },
        { status: "PENDING" },
      ]),
    ).toBe(false);
    expect(areProjectStagesResolved([])).toBe(false);
  });

  it("prevents advancing project stages out of order", () => {
    const stages = [
      { id: "templates", sortOrder: 0, status: "PENDING" },
      { id: "materials", sortOrder: 1, status: "PENDING" },
      { id: "cutting", sortOrder: 2, status: "PENDING" },
    ];

    expect(canUpdateStageInOrder(stages, "templates", "DONE")).toBe(true);
    expect(canUpdateStageInOrder(stages, "materials", "DONE")).toBe(false);

    const withTemplatesDone = [
      { id: "templates", sortOrder: 0, status: "DONE" },
      { id: "materials", sortOrder: 1, status: "PENDING" },
      { id: "cutting", sortOrder: 2, status: "PENDING" },
    ];
    expect(canUpdateStageInOrder(withTemplatesDone, "materials", "IN_PROGRESS")).toBe(
      true,
    );
  });
});
