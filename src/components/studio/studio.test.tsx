// @vitest-environment jsdom
import { it, expect, vi, afterEach } from "vitest";
import {
  cleanup,
  render,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { Studio, type StudioProps } from "./studio";
import { PatternLibrary } from "./library";
import { calculate } from "@/lib/studio/price";
import { formatCurrency } from "@/lib/format";
import { reference, type Catalog, standard } from "@/lib/studio/model";
import { DEFAULT_MACHINE_PROFILE } from "@/lib/costing/machine";
import { costingRatesSchema } from "@/lib/costing/costing-input.schema";
import {
  inspectStudio,
  quoteStudio,
  previewStudio,
  saveStudioBoard,
} from "@/server/actions/studio";
vi.mock("@/server/actions/studio", () => ({
  inspectStudio: vi.fn(),
  previewStudio: vi.fn(),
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
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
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
const sales: StudioProps = {
  locale: "en",
  catalog: { ...catalog, vat: 18 },
  designs: [reference()],
  customers: [{ id: "buyer", displayName: "Mila" }],
  variants: [],
  saved: [],
  manage: false,
};
const prior = {
  quoteNumber: "Q-100",
  revision: 1,
  id: "prior",
  customerId: "buyer",
  currency: sales.catalog.rates.currency,
  total: 200,
  config: { ...standard(reference(), catalog), title: "Mila's kitchen" },
  copy: false,
};
it("refuses to substitute a reference design for a missing or stale selection", () => {
  const { rerender } = render(<Studio {...sales} initial="deleted" />);
  expect(screen.getByRole("alert")).toBeTruthy();
  rerender(
    <Studio
      {...sales}
      previous={{ ...prior, config: { ...prior.config, version: 2 } }}
    />,
  );
  expect(screen.getByRole("alert")).toBeTruthy();
  rerender(<Studio {...sales} boardId="another-user" />);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByText("Triple Chevron")).toBeNull();
});
it.each([false, true])(
  "compares with the previous VAT-inclusive price, copy=%s",
  async (copy) => {
    const previous = { ...prior, copy };
    const { container } = render(<Studio {...sales} previous={previous} />);
    expect(screen.queryByText("Create order")).toBeNull();
    expect(screen.getByDisplayValue(prior.config.title)).toBeTruthy();
    expect(screen.queryByText("Save shared template")).toBeNull();
    const price = calculate(reference(), prior.config, sales.catalog);
    if (!price.valid) throw Error("missing prices");
    const delta = formatCurrency(
      String(price.order.sale - prior.total),
      prior.currency,
      "en",
    );
    expect(container.querySelector(".ds-change")?.textContent).toContain(delta);
    fireEvent.click(
      screen.getByRole("button", { name: copy ? "Quote" : "Review revision" }),
    );
    const customer = screen.getByDisplayValue<HTMLSelectElement>("Mila");
    expect(customer.value).toBe("buyer");
    expect(customer.disabled).toBe(!copy);
    vi.mocked(quoteStudio).mockResolvedValueOnce(null);
    fireEvent.click(
      screen.getByRole("button", {
        name: copy ? "Save quote" : "Save revision",
      }),
    );
    await waitFor(() =>
      expect(quoteStudio).toHaveBeenCalledWith(
        prior.config,
        "buyer",
        "en",
        price.order.sale,
        copy ? undefined : "prior",
      ),
    );
    expect(await screen.findByRole("status")).toBeTruthy();
  },
);
it("keeps preview independent from explicit private draft saves", async () => {
  render(<Studio {...sales} />);
  vi.mocked(previewStudio).mockResolvedValueOnce(null);
  fireEvent.click(screen.getByRole("button", { name: "Client mode" }));
  expect(await screen.findByRole("status")).toBeTruthy();
  expect(previewStudio).toHaveBeenCalledTimes(1);
  expect(saveStudioBoard).not.toHaveBeenCalled();
  vi.mocked(saveStudioBoard).mockImplementation(async (name, board) => ({
    id: "mine",
    name,
    board: board as StudioProps["saved"][number]["board"],
  }));
  fireEvent.click(screen.getByRole("button", { name: "Save private draft" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Update private draft" }),
  );
  await waitFor(() =>
    expect(saveStudioBoard).toHaveBeenLastCalledWith(
      "Triple Chevron",
      expect.any(Object),
      "mine",
    ),
  );
});
it("uses the same searchable library in read-only mode", () => {
  render(<PatternLibrary designs={[reference()]} ka={false} />);
  expect(screen.getByText("Design library")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "absent" },
  });
  expect(screen.getByText("No results")).toBeTruthy();
});
it("offers a layered DXF importer and no browser sketch or manual creation", () => {
  render(<Studio {...sales} manage />);
  expect(screen.getByText("Save shared template")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /New design/ }));
  expect(screen.getByText(/Upload a layered DXF/)).toBeTruthy();
  expect(
    screen.queryByText(/Use sketch|enter verified measurements/),
  ).toBeNull();
});
