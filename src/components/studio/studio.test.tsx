// @vitest-environment jsdom
import { it, expect, vi, afterEach } from "vitest";
import { cleanup, render, fireEvent, screen } from "@testing-library/react";
import { Studio } from "./studio";
import { reference, type Catalog, standard } from "@/lib/studio/model";
import { DEFAULT_MACHINE_PROFILE } from "@/lib/costing/machine";
import { costingRatesSchema } from "@/lib/costing/costing-input.schema";
import { inspectStudio } from "@/server/actions/studio";
vi.mock("@/server/actions/studio", () => ({
  inspectStudio: vi.fn(),
  quoteStudio: vi.fn(),
  saveStudioBoard: vi.fn(),
  saveStudioVariant: vi.fn(),
  importStudio: vi.fn(),
  storeRecipe: vi.fn(),
}));
const catalog: Catalog = {
  machine: DEFAULT_MACHINE_PROFILE,
  vat: 0,
  rates: costingRatesSchema.parse({}),
  supplies: [],
  stones: ["Emperador", "Marquina", "Carrara"].map((name, i) => ({
    id: String(i + 1),
    name,
    type: "Marble",
    photo: null,
    color: "",
    stock: [
      { mm: 10, area: 5, remnant: false, cost: 100 + i * 35, photo: null },
    ],
  })),
};
afterEach(cleanup);
it.each(["en", "ka"])(
  "20 %s studio opens directly, changes only C and compares independently",
  (locale) => {
    const design = reference();
    const { container } = render(
      <Studio
        locale={locale}
        catalog={catalog}
        designs={[design]}
        manage
        customers={[]}
        variants={[]}
        saved={[]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Design Studio" })).toBeTruthy();
    expect(
      screen.getByText(locale === "ka" ? "კლიენტის რეჟიმი" : "Client mode"),
    ).toBeTruthy();
    const before = container.querySelector(".ds-live b")!.textContent;
    const marker = container.querySelectorAll(".ds-canvas use")[2];
    fireEvent.click(marker);
    expect(screen.getByRole("heading", { name: /C · Carrara/ })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: /^Emperador\s*Marble/ }),
    );
    expect(container.querySelector(".ds-live b")!.textContent).not.toEqual(
      before,
    );
    expect(container.querySelector(".ds-change")?.textContent).toMatch(/%/);
    expect(
      screen.getByRole("button", { name: /B · 33.33%\s*Marquina/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /C · 33.33%\s*Emperador/ }),
    ).toBeTruthy();
    fireEvent.click(container.querySelector(".ds-head button:nth-child(2)")!);
    expect(container.querySelectorAll(".ds-option")).toHaveLength(2);
    const [first, second] = container.querySelectorAll(".ds-option");
    fireEvent.click(second.querySelectorAll(".ds-stones button")[1]);
    expect(first.querySelector(".ds-parts")!.textContent).not.toEqual(
      second.querySelector(".ds-parts")!.textContent,
    );
    expect(inspectStudio).not.toHaveBeenCalled();
  },
);
it("keeps unpriced work visible and blocks a commercial quote", () => {
  const d = reference();
  render(
    <Studio
      locale="en"
      catalog={{ ...catalog, stones: [] }}
      designs={[d]}
      previous={standard(d, catalog)}
      customers={[]}
      variants={[]}
      saved={[]}
      manage={false}
    />,
  );
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Quote" }).disabled,
  ).toBe(true);
  expect(screen.getByText("Check pricing inputs")).toBeTruthy();
});
