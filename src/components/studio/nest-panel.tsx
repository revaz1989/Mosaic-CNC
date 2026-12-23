"use client";
import { useState } from "react";
import { nest, drawing } from "@/lib/studio/nesting";
import type { Stone } from "@/lib/studio/model";

export function NestPanel({
  baseCost,
  priorMaterial,
  stone,
  paths,
  qty,
  scale,
  mm,
  ka,
  currency,
  allowRemnants,
}: {
  baseCost?: number;
  priorMaterial?: number;
  stone: Stone;
  paths: string[];
  qty: number;
  scale: number;
  mm: number;
  ka: boolean;
  currency: string;
  allowRemnants: boolean;
}) {
  const t = (en: string, geo: string) => (ka ? geo : en);
  const stock = stone.stock.filter(
    (s) => s.code && s.mm === mm && (allowRemnants || !s.remnant),
  );
  const [code, choose] = useState(""),
    [w, W] = useState(""),
    [h, H] = useState(""),
    [g, G] = useState("3"),
    [rotate, R] = useState(false);
  const slab = stock.find((s) => s.code === code);
  const [plan, set] = useState<ReturnType<typeof nest> | null>(),
    [credit, C] = useState("0");
  const width = Number(w),
    height = Number(h),
    area = (width * height) / 1e6;
  const valid =
    slab &&
    width > 0 &&
    height > 0 &&
    width <= Number(slab.width) &&
    height <= Number(slab.height) &&
    area <= slab.area + 0.00005 &&
    g !== "" &&
    Number(g) >= 0;
  const money = (v: number) => v.toFixed(2) + " " + currency;
  const [deduct, toggle] = useState(false);
  const left = slab && plan ? Math.max(0, slab.area - plan.net) : 0;
  const amount =
    slab &&
    slab.cost > 0 &&
    (!deduct || (credit !== "" && +credit >= 0 && +credit <= left))
      ? (slab.area - (deduct ? +credit : 0)) * slab.cost
      : undefined;
  function save() {
    if (!plan) return;
    const url = URL.createObjectURL(
      new Blob([drawing(plan)], { type: "application/dxf" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = code + "-layout.dxf";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <details className="ds-panel">
      <summary>
        {t("Slab nesting", "ფილაზე ნესტინგი")} · {stone.name} · {mm} mm
      </summary>
      <p>
        {t(
          "Trial layout for one slab. Does not change the quote or reserve stock.",
          "ერთი ფილის საცდელი განლაგება. შეთავაზება და მარაგი უცვლელია.",
        )}
      </p>
      <select
        aria-label={t("Slab", "ფილა")}
        value={code}
        onChange={(e) => {
          const s = stock.find((a) => a.code === e.target.value);
          choose(e.target.value);
          set(undefined);
          C("0");
          W(s && !s.partial ? String(s.width) : "");
          H(s && !s.partial ? String(s.height) : "");
        }}
      >
        <option value="">
          {stock.length
            ? t("Select slab", "აირჩიე ფილა")
            : t("No matching stock", "შესაბამისი ფილა მარაგში არ არის")}
        </option>
        {stock.map((s) => (
          <option key={s.code} value={s.code}>
            {s.code} · {s.width} × {s.height} mm · {s.area} m² ·{" "}
            {s.remnant ? t("Remnant", "ნარჩენი") : t("Full", "მთელი")} ·{" "}
            {s.cost ? money(s.cost) + "/m²" : "—"}
          </option>
        ))}
      </select>
      {slab && (
        <>
          {slab.partial && (
            <p>
              {t(
                "Enter a measured clear rectangle within the remnant. Original dimensions are only limits.",
                "შეიყვანე ნარჩენზე გაზომილი თავისუფალი მართკუთხედის ზომები. თავდაპირველი ზომები მხოლოდ ზედა ზღვარია.",
              )}
            </p>
          )}
          <div className="ds-fields">
            {(
              [
                [t("Width", "სიგანე"), w, W],
                [t("Height", "სიმაღლე"), h, H],
                [t("Cut spacing", "ჭრის დაშორება"), g, G],
              ] as const
            ).map(([name, value, change]) => (
              <label key={name}>
                {name} · mm
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={value}
                  onChange={(e) => {
                    change(e.target.value);
                    set(undefined);
                  }}
                />
              </label>
            ))}
          </div>
          <label className="ds-check">
            <input
              type="checkbox"
              checked={rotate}
              onChange={(e) => {
                R(e.target.checked);
                set(undefined);
              }}
            />
            {t("Allow quarter turns", "90°-ით ბრუნვის დაშვება")}
          </label>
          <button
            disabled={!valid}
            onClick={() => {
              C("0");
              try {
                set(nest(paths, qty, scale, width, height, Number(g), rotate));
              } catch {
                set(null);
              }
            }}
          >
            {t("Nest order", "შეკვეთის განლაგება")}
          </button>
          {plan === null && (
            <p role="alert">
              {t(
                "Check dimensions. Requires simple closed outlines, up to 600 pieces within the complexity limit.",
                "შეამოწმე ზომები. საჭიროა მარტივი დახურული კონტურები, მაქსიმუმ 600 დეტალი სირთულის ლიმიტის ფარგლებში.",
              )}
            </p>
          )}
          {plan && (
            <>
              <svg
                viewBox={`0 0 ${width} ${height}`}
                style={{ width: "100%", maxHeight: 380, background: "#f4f1e9" }}
              >
                <rect width={width} height={height} fill="#e2dbcd" />
                {plan.placed.map((r, i) => (
                  <polygon
                    key={i}
                    points={r.map((p) => p.join(",")).join(" ")}
                    fill="#38695f"
                    stroke="white"
                    strokeWidth={width / 1000}
                  />
                ))}
              </svg>
              <strong>
                {plan.placed.length}/{plan.required} {t("pieces", "დეტალი")} ·{" "}
                {plan.net.toFixed(4)} m²
              </strong>
              <p>
                {t("Used", "გამოყენებული")}{" "}
                {(100 * plan.utilization).toFixed(2)}% ·{" "}
                {t(
                  "Unused rectangle area",
                  "მართკუთხედის გამოუყენებელი ნაწილი",
                )}{" "}
                {(100 * (1 - plan.utilization)).toFixed(2)}%
              </p>
              {plan.placed.length !== plan.required && (
                <p role="alert">
                  {t(
                    "Partial layout. More stock or another arrangement required.",
                    "არასრული განლაგება. საჭიროა დამატებითი ფილა ან სხვა წყობა.",
                  )}
                </p>
              )}
              {slab.cost > 0 && plan.placed.length > 0 && (
                <>
                  <p>
                    {t("Entire available slab", "მთელი ხელმისაწვდომი ფილა")} ·{" "}
                    {money(slab.area * slab.cost)}
                  </p>
                  <label>
                    {t(
                      "Verified reusable remainder",
                      "გადამოწმებული გამოსადეგი ნარჩენი",
                    )}{" "}
                    · m²
                    <input
                      type="number"
                      min="0"
                      step="any"
                      max={left}
                      value={credit}
                      onChange={(e) => C(e.target.value)}
                    />
                  </label>
                  <p>
                    {t("Material after credit", "მასალა ნარჩენის გამოკლებით")} ·{" "}
                    {credit !== "" && +credit >= 0 && +credit <= left
                      ? money((slab.area - Number(credit)) * slab.cost)
                      : "—"}
                  </p>
                  <label>
                    {t("Pricing basis", "ფასის დათვლის მეთოდი")}
                    <select
                      value={deduct ? "net" : "full"}
                      onChange={(e) => toggle(e.target.value === "net")}
                    >
                      <option value="full">
                        {t("Entire slab", "მთელი ფილა")}
                      </option>
                      <option value="net">
                        {t(
                          "Less reusable remainder",
                          "გამოსადეგი ნარჩენის გამოკლებით",
                        )}
                      </option>
                    </select>
                  </label>
                  {amount !== undefined && (
                    <strong>
                      {t(
                        "Selected material cost",
                        "მასალის არჩეული ღირებულება",
                      )}{" "}
                      · {money(amount)}
                    </strong>
                  )}
                  {amount !== undefined &&
                    baseCost !== undefined &&
                    priorMaterial !== undefined &&
                    plan.placed.length === plan.required && (
                      <p>
                        {t(
                          "Estimated order cost with this slab only substituted",
                          "შეკვეთის სავარაუდო თვითღირებულება მხოლოდ ამ ფილის ჩანაცვლებით",
                        )}{" "}
                        · {money(baseCost - priorMaterial + amount)}
                      </p>
                    )}
                </>
              )}
              {plan.placed.length > 0 && (
                <button onClick={save}>
                  {t("Download layout DXF", "განლაგების DXF ჩამოტვირთვა")}
                </button>
              )}
              <small>
                {t(
                  "Heuristic layout. Check clearances, grain and CAM before cutting.",
                  "განლაგება სავარაუდოა. ჭრამდე გადაამოწმე დაშორებები, ქვის მიმართულება და CAM.",
                )}
              </small>
            </>
          )}
        </>
      )}
    </details>
  );
}
