import { lanes, type Lane } from "./board";

export type BoardFilter = Lane | "open" | "all" | number;
export type BoardView = {
  filter: BoardFilter;
  compact: boolean;
  query: string;
  limit: number;
};
export type BoardParams = Record<string, string | string[] | undefined>;
export const searchLimit = 120;
export function readBoardView(
  params: BoardParams,
  fallback: BoardFilter = "open",
): BoardView {
  const filter = params.filter;
  const limit = typeof params.limit === "string" ? Number(params.limit) : 0;
  const query =
    typeof params.q === "string" ? params.q.slice(0, searchLimit) : "";
  const lane = lanes.find((v) => v === filter);
  return {
    filter:
      filter === "open" || filter === "all"
        ? filter
        : (lane ??
          (typeof filter === "string" && /^[0-4]$/.test(filter)
            ? Number(filter)
            : query
              ? "all"
              : fallback)),
    compact: params.view === "list",
    query,
    limit:
      Number.isSafeInteger(limit) && limit > 0 && limit % 24 === 0 ? limit : 24,
  };
}
// Reconstruct the internal route only from known board controls.
export function boardSuffix(view: BoardView) {
  const params = new URLSearchParams({ filter: String(view.filter) });
  if (view.compact) params.set("view", "list");
  if (view.query) params.set("q", view.query.slice(0, searchLimit));
  if (view.limit > 24) params.set("limit", String(view.limit));
  return "?" + params.toString();
}
export function boardReturn(params: BoardParams, id: string) {
  const base = "/production/jobs";
  return params.filter
    ? base +
        boardSuffix(readBoardView(params)) +
        "#job-" +
        encodeURIComponent(id)
    : base;
}
