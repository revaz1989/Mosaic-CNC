"use client";
import { formatCurrency } from "@/lib/format";
import type { Catalog, Config } from "@/lib/studio/model";
import type { Result } from "@/lib/studio/price";
import { Num, Warnings } from "./controls";
export function Summary({
  result: r,
  ka,
  baseline,
  vat,
}: {
  result: Result;
  ka: boolean;
  baseline?: number;
  vat: number;
}) {
  if (!r.valid)
    return (
      <div>
        <h3>{ka ? "შეფასება დაუსრულებელია" : "Estimate incomplete"}</h3>
        <Warnings list={r.problems} ka={ka} />
      </div>
    );
  const t = (e: string, k: string) => (ka ? k : e);
  const f = (n: number) =>
    formatCurrency(String(n), r.currency, ka ? "ka" : "en");
  const diff = baseline ? r.order.sale - baseline : 0;
  return (
    <div className="ds-summary">
      <div className="ds-row">
        <small>
          {t("Total payable", "გადასახდელი")}
          {vat > 0 ? " · " + t("incl. VAT", "დღგ-ით") : ""}
        </small>
        <span>
          {r.quantity} {t(r.quantity === 1 ? "tile" : "tiles", "ფილა")}
        </span>
      </div>
      <strong aria-live="polite">{f(r.order.sale)}</strong>
      {baseline !== undefined && baseline > 0 && (
        <p className={diff > 0 ? "ds-plus" : "ds-minus"}>
          Δ {diff > 0 ? "+" : ""}
          {f(diff)} · {((diff / baseline) * 100).toFixed(2)}%
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th></th>
            <th>{t("Cost", "ხარჯი")}</th>
            <th>{t("Sale", "ფასი")}</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["sample", t("Sample", "ნიმუში")],
              ["tile", t("Per tile", "ფილა")],
              ["square", "1 m²"],
              ["order", t("Order", "შეკვეთა")],
            ] as const
          ).map(([key, name]) => (
            <tr key={key}>
              <td>{name}</td>
              <td>{f(r[key].cost)}</td>
              <td>{f(r[key].sale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {t("Requested", "მოთხოვნა")} {+r.requested.toFixed(5)} m² ·{" "}
        {t("Supply", "მიწოდება")} {+r.actual.toFixed(5)} m² (+
        {+r.surplus.toFixed(5)})
      </p>
      <p>
        {t("Profit", "მოგება")} {f(r.profit)} · {t("Margin", "მარჟა")}{" "}
        {r.margin}%
      </p>
      <details>
        <summary>
          {t("Manufacturing & profitability", "წარმოება და მოგება")}
        </summary>
        <div className="ds-facts">
          {[
            [t("Material", "ქვა"), r.material],
            [t("Machine", "დანადგარი"), r.machine],
            [t("Labour incl. setup", "შრომა მომზადებით"), r.labour],
            [t("Setup once", "მომზადება ერთხელ"), r.setup],
            [t("Supplies & extras", "დამატებითი ხარჯი"), r.consumables],
            [t("Overhead & fixed", "ზედნადები და ფიქსირებული"), r.overhead],
            [t("List", "ფასდაკლებამდე"), r.list],
            [t("Discount", "ფასდაკლება"), r.discount],
            [t("Net sale", "დღგ-ის გარეშე"), r.net],
            [t("VAT", "დღგ") + " " + vat + "%", r.vat],
          ].map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{f(Number(v))}</b>
            </div>
          ))}
          <div>
            {t("Effective markup", "ფაქტობრივი ფასნამატი")}
            <b>{r.markup}%</b>
          </div>
          <div>
            {t("Cut & pierce", "ჭრა და გახვრეტა")}
            <b>{r.machineMinutes.toFixed(2)} min</b>
          </div>
          <div>
            {t("Assembly", "აწყობა")}
            <b>{r.assemblyMinutes.toFixed(2)} min</b>
          </div>
          <div>
            {t("Net stone", "წმინდა ქვა")}
            <b>{r.netStone.toFixed(5)} m²</b>
          </div>
        </div>
        {r.consumption.map((s) => (
          <p key={s.id}>
            {s.name} · {s.required.toFixed(5)} m² / {f(s.cost)}
          </p>
        ))}
      </details>
      <Warnings ka={ka} list={r.warnings} />
    </div>
  );
}
export function Costs({
  c,
  cat,
  set,
  ka,
}: {
  c: Config;
  cat: Catalog;
  set: (patch: Partial<Config>) => void;
  ka: boolean;
}) {
  const t = (e: string, k: string) => (ka ? k : e);
  const change = (i: number, p: Partial<Config["costs"][number]>) =>
    set({ costs: c.costs.map((a, j) => (j === i ? { ...a, ...p } : a)) });
  return (
    <details>
      <summary>{t("Pricing & manufacturing", "ფასები და წარმოება")}</summary>
      <div className="ds-fields">
        <label>
          {t("Pricing", "მეთოდი")}
          <select
            value={c.method}
            onChange={(e) =>
              set({ method: e.target.value as Config["method"] })
            }
          >
            <option value="markup">{t("Markup", "ფასნამატი")}</option>
            <option value="margin">{t("Gross margin", "მარჟა")}</option>
          </select>
        </label>
        {(
          [
            "percent",
            "discount",
            "setup",
            "fixed",
            "sample",
            "minimum",
          ] as const
        ).map((key, i) => (
          <Num
            key={key}
            value={c[key]}
            name={
              (ka
                ? [
                    "განაკვეთი %",
                    "ფასდაკლება %",
                    "მომზადება · წთ",
                    "ფიქსირებული ხარჯი",
                    "ნიმუშის დანამატი",
                    "მინ. შეკვეთის ფასი",
                  ]
                : [
                    "Rate %",
                    "Discount %",
                    "Setup · min",
                    "Fixed cost",
                    "Sample fee",
                    "Minimum sale",
                  ])[i]
            }
            set={(v) => set({ [key]: v })}
          />
        ))}
      </div>
      {c.costs.map((cost, i) => (
        <div className="ds-sub" key={i}>
          <div className="ds-row">
            <select
              aria-label={t("Supply", "მასალა")}
              value={cost.supply}
              onChange={(e) => {
                const s = cat.supplies.find((s) => s.id === e.target.value);
                change(i, {
                  name: s?.name ?? "",
                  supply: s?.id ?? "",
                  rate: Number(s?.unitCost ?? 0),
                });
              }}
            >
              <option value="">{t("Custom expense", "სხვა ხარჯი")}</option>
              {cat.supplies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.unit}
                </option>
              ))}
            </select>
            <button
              onClick={() => set({ costs: c.costs.filter((_, j) => i !== j) })}
            >
              ×
            </button>
          </div>
          {!cost.supply && (
            <input
              placeholder={t(
                "Name e.g. mesh, jig, packaging",
                "სახელი, მაგ. ბადე, შაბლონი, შეფუთვა",
              )}
              value={cost.name}
              onChange={(e) => change(i, { name: e.target.value })}
            />
          )}
          <div className="ds-fields">
            <label>
              {t("Per", "ერთეული")}
              <select
                value={cost.unit}
                onChange={(e) =>
                  change(i, { unit: e.target.value as typeof cost.unit })
                }
              >
                {(
                  [
                    "piece",
                    "tile",
                    "area",
                    "minute",
                    "material",
                    "order",
                  ] as const
                ).map((u, j) => (
                  <option key={u} value={u}>
                    {ka
                      ? ["დეტალი", "ფილა", "მ²", "წუთი", "მასალა", "შეკვეთა"][j]
                      : u}
                  </option>
                ))}
              </select>
            </label>
            <Num
              name={t("Quantity", "რაოდენობა")}
              value={cost.quantity}
              set={(quantity) => change(i, { quantity })}
            />
            {!cost.supply && (
              <Num
                name={t("Unit rate", "ტარიფი")}
                value={cost.rate}
                set={(rate) => change(i, { rate })}
              />
            )}
          </div>
        </div>
      ))}
      <button
        onClick={() =>
          set({
            costs: [
              ...c.costs,
              { name: "", quantity: 1, unit: "tile", rate: 0, supply: "" },
            ],
          })
        }
      >
        + {t("Add cost", "ხარჯის დამატება")}
      </button>
    </details>
  );
}
