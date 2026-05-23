import { describe, expect, it } from "vitest";
import { canTransition, isTerminalJobStatus } from "./production";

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
});
