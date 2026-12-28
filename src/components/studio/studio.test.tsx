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
import { Importer } from "./importer";
import { StudioHome } from "./home";
import { calculate } from "@/lib/studio/price";
import { formatCurrency } from "@/lib/format";
import { reference, type Catalog, standard } from "@/lib/studio/model";
import { DEFAULT_MACHINE_PROFILE } from "@/lib/costing/machine";
import { costingRatesSchema } from "@/lib/costing/costing-input.schema";
import {
  inspectStudio,
  importStudio,
  saveDesignColors,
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
  saveDesignColors: vi.fn(),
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
it("saves a tile stone with a group override and enlarges labels only on hover", async () => {
  const d = reference();
  const { container } = render(
    <Importer
      catalog={catalog}
      initial={d}
      ka={false}
      close={() => {}}
      created={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Marquina" }));
  const part = container.querySelector(".ds-canvas use")!;
  const label = container.querySelector(".ds-canvas text")!.parentElement!;
  const small = label.getAttribute("transform");
  fireEvent.pointerEnter(part);
  expect(label.getAttribute("transform")).not.toEqual(small);
  fireEvent.pointerLeave(part);
  expect(label.getAttribute("transform")).toEqual(small);
  fireEvent.click(part);
  fireEvent.click(screen.getByRole("button", { name: "Carrara" }));
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Save new design" }));
  await waitFor(() =>
    expect(importStudio).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        defaults: [
          { key: "A", id: "3" },
          { key: "B", id: "2" },
          { key: "C", id: "2" },
        ],
      }),
    ),
  );
  const saved = {
    ...d,
    parts: d.parts.map((p, i) => ({ ...p, material: i ? "2" : "3" })),
  };
  expect(standard(saved, catalog).items.map((a) => a.id)).toEqual([
    "3",
    "2",
    "2",
  ]);
});
it.each(["en", "ka"])(
  "%s studio waits for a selection, changes only C and compares independently",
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
    expect(container.querySelector(".ds-canvas")).toBeNull();
    fireEvent.click(screen.getByText("Triple Chevron"));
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
      initial={d.id}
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
it("allows administrators to save default colors without importing a copy", async () => {
  const d = { ...reference(), id: "upload" };
  const props = { ...sales, designs: [d], initial: d.id };
  const { rerender } = render(<Studio {...props} />);
  expect(screen.queryByText("Save default colors")).toBeNull();
  rerender(<Studio {...props} manage />);
  const confirm = vi
    .spyOn(window, "confirm")
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(true);
  const button = screen.getByText("Save default colors");
  fireEvent.click(button);
  expect(saveDesignColors).not.toHaveBeenCalled();
  vi.mocked(saveDesignColors).mockResolvedValueOnce(true);
  fireEvent.click(button);
  expect(await screen.findByText(/Default colors saved/)).toBeTruthy();
  expect(saveDesignColors).toHaveBeenCalledWith(
    expect.objectContaining({ id: "upload", version: 1 }),
  );
  expect(importStudio).not.toHaveBeenCalled();
  expect((button as HTMLButtonElement).disabled).toBe(true);
  confirm.mockRestore();
});
it("lets the admin select the built-in sample for archival and handles an empty operator library", () => {
  const { rerender } = render(<Studio {...sales} manage />);
  fireEvent.click(screen.getByRole("button", { name: /Remove from library/ }));
  expect(screen.getByRole("dialog").textContent).toContain("Triple Chevron");
  rerender(<PatternLibrary designs={[]} ka={false} />);
  expect(screen.getByText("The library is empty")).toBeTruthy();
});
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
it("does not render any drawing or prices on the landing page", () => {
  const { container } = render(
    <StudioHome locale="en" manage customer="abc" />,
  );
  expect(container.querySelector(".ds-canvas,.ds-mini,.ds-live")).toBeNull();
  expect(screen.getByText("Design library").getAttribute("href")).toBe(
    "/en/calculator?library=open&customer=abc",
  );
});
it("finds an upload by filename and previews Surface without changing the sale", () => {
  const d = {
    ...reference(),
    id: "one",
    name: "Module",
    code: "PAT-1",
    filename: "stone-file.dxf",
    repeat: undefined,
  };
  const { container } = render(
    <Studio {...sales} designs={[reference(), d]} />,
  );
  expect(container.querySelector(".ds-archive")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "stone-file" },
  });
  expect(container.querySelectorAll(".ds-card").length).toBe(1);
  fireEvent.click(screen.getByText("Module"));
  const sale = container.querySelector(".ds-live")!.textContent;
  fireEvent.click(screen.getByRole("button", { name: "Surface" }));
  expect(container.querySelectorAll(".ds-canvas use").length).toBeGreaterThan(
    3,
  );
  expect(screen.getByText("Rectangular preview")).toBeTruthy();
  expect(container.querySelector(".ds-live")!.textContent).toBe(sale);
  fireEvent.click(screen.getByRole("button", { name: "Tile" }));
  expect(container.querySelectorAll(".ds-canvas use").length).toBe(3);
});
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
  render(<Studio {...sales} initial={reference().id} />);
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
  render(<Studio {...sales} manage initial={reference().id} />);
  expect(screen.getByText("Save shared template")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /New design/ }));
  expect(screen.getByText(/Upload a layered DXF/)).toBeTruthy();
  expect(
    screen.queryByText(/Use sketch|enter verified measurements/),
  ).toBeNull();
});

it("shows available dimensions, applies a stock-only thickness and enables trial nesting on demand", async () => {
  const cat = structuredClone(catalog);
  cat.stones[0].stock.push({
    ...cat.stones[0].stock[0],
    code: "TEST-05",
    mm: 5,
    width: 1500,
    height: 1500,
    area: 2.25,
  });
  render(<Studio {...sales} catalog={cat} initial={reference().id} manage />);
  expect(screen.queryByText("Auto nest")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /5 mm.*1500 × 1500/ }));
  expect(
    (screen.getByLabelText("Thickness · mm") as HTMLSelectElement).value,
  ).toBe("5");
  fireEvent.click(screen.getByText("Apply to all"));
  fireEvent.click(screen.getByLabelText("Enable slab nesting"));
  fireEvent.click(screen.getByText("Find lowest cost"));
  expect(await screen.findByText(/Lowest cost found/)).toBeTruthy();
  expect((screen.getByLabelText("Slab") as HTMLSelectElement).value).toBe(
    "TEST-05",
  );
  fireEvent.change(screen.getByLabelText("Slab"), {
    target: { value: "TEST-05" },
  });
  expect(
    (
      screen.getByLabelText("Width · mm", {
        selector: ".ds-nesting input",
      }) as HTMLInputElement
    ).value,
  ).toBe("1500");
  fireEvent.click(screen.getByText("Custom slab"));
  for (const [name, value] of [
    ["Width · mm", "1200"],
    ["Height · mm", "800"],
    ["Price per m² · GEL", "100"],
  ])
    fireEvent.change(
      screen.getByLabelText(name, { selector: ".ds-nesting input" }),
      { target: { value } },
    );
  fireEvent.click(screen.getByText("Auto nest"));
  expect(screen.getByText(/Selected material cost/).textContent).toContain(
    "96.00",
  );
  expect(screen.queryByText("Use nesting cost in quote")).toBeNull();
  fireEvent.change(
    screen.getByLabelText("Width · mm", { selector: ".ds-nesting input" }),
    { target: { value: "4000" } },
  );
  fireEvent.change(
    screen.getByLabelText("Height · mm", { selector: ".ds-nesting input" }),
    { target: { value: "3000" } },
  );
  fireEvent.click(screen.getByText("Auto nest"));
  fireEvent.click(screen.getByText("Use nesting cost in quote"));
  expect(screen.getByText("Nesting applied to quote")).toBeTruthy();
  fireEvent.click(screen.getByText("Use standard price"));
  expect(screen.queryByText("Nesting applied to quote")).toBeNull();
  fireEvent.click(screen.getByLabelText("Enable slab nesting"));
  expect(screen.queryByText("Auto nest")).toBeNull();
});
it("defaults to confirmed remnants before fresh slabs and lets users opt out", () => {
  const cat = structuredClone(catalog);
  cat.stones[0].stock.push({
    ...cat.stones[0].stock[0],
    code: "USED",
    mm: 10,
    width: 1500,
    height: 1500,
    area: 2,
    remnant: true,
    partial: true,
    holes: [
      [
        [0, 0],
        [500, 0],
        [500, 500],
        [0, 500],
      ],
    ],
  });
  render(<Studio {...sales} catalog={cat} initial={reference().id} manage />);
  fireEvent.click(screen.getByText("Apply to all"));
  fireEvent.click(screen.getByLabelText("Enable slab nesting"));
  expect(screen.getByText("Plan remnants first")).toBeTruthy();
  fireEvent.click(screen.getByLabelText(/Use remnants first/));
  expect(screen.getByText("Find lowest cost")).toBeTruthy();
});
