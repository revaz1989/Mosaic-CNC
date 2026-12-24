import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect, vi, afterEach } from "vitest";
import { ProjectMini } from "./project-mini";
afterEach(() => {
  vi.unstubAllGlobals();
});
it("renders project geometry in preference to legacy art", () => {
  vi.stubGlobal("React", React);
  const html = renderToStaticMarkup(
    <ProjectMini
      art={{
        drawing: {
          box: "0 0 10 10",
          size: null,
          paths: [
            {
              key: "A",
              material: null,
              count: 1,
              d: "M0 0L10 10Z",
              fill: "#123456",
            },
          ],
        },
        legacy: "<svg/>",
      }}
    />,
  );
  expect(html).toContain("#123456");
  expect(html).not.toContain("data:image");
});
it("isolates legacy SVG and uses a placeholder without a design", () => {
  vi.stubGlobal("React", React);
  const render = (legacy: string | null) =>
    renderToStaticMarkup(<ProjectMini art={{ drawing: null, legacy }} />);
  expect(render("<svg/>")).toContain("%3Csvg%2F%3E");
  expect(render(null)).toContain("lucide-layers");
});
