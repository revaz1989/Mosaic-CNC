import { it, expect } from "vitest";
import { readBoardView, boardSuffix, boardReturn } from "./board-view";

it("keeps the filter, view, Georgian search and page size when returning", () => {
  const view = { filter: 0, query: "ჭრა & ქვა #22", compact: true, limit: 48 };
  const params = Object.fromEntries(new URLSearchParams(boardSuffix(view)));
  expect(readBoardView(params)).toEqual(view);
  expect(boardReturn(params, "job1")).toBe(
    "/production/jobs" + boardSuffix(view) + "#job-job1",
  );
});
it.each(["hold", "ready", "work", "completed", "cancelled", "open", "all"])(
  "preserves the %s status",
  (filter) => {
    expect(readBoardView({ filter }).filter).toBe(filter);
  },
);
it("rejects arbitrary destinations and invalid parameters", () => {
  expect(boardReturn({ redirect: "https://example.org" }, "id")).toBe(
    "/production/jobs",
  );
  expect(
    readBoardView({
      filter: "5",
      limit: "Infinity",
      q: ["nested"],
      view: "bad",
    }),
  ).toEqual({ filter: "open", limit: 24, query: "", compact: false });
  expect(readBoardView({ q: "a".repeat(220) }).query.length).toBe(120);
  expect(readBoardView({ filter: "-1", limit: "-24" }, "all").filter).toBe(
    "all",
  );
});
