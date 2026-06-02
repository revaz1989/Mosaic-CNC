import { describe, expect, it } from "vitest";
import { canTransition, createJobSchema, isTerminalJobStatus } from "./production";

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
  });
});
