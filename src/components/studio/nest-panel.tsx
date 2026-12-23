"use client";
import { NestEditor } from "./nest-editor";
import { unitCopies } from "@/lib/studio/placement";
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

  const [mirrors, countMirrors] = useState(0);
  const [units, setUnits] = useState<string[] | null>();
  const [loading, loadingUnit] = useState(false),
    [revision, refresh] = useState(0);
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

      <label>
        {t(
          "Optional single piece DXF · mm",
          "ერთეული დეტალის DXF · მმ (სურვილისამებრ)",
        )}
        <input
          type="file"
          accept=".dxf"
          disabled={loading}
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            set(undefined);
            loadingUnit(true);
            try {
              if (file.size > 5000000) throw Error("size");
              const { scanDesign } = await import("@/lib/studio/import");
              const scan = scanDesign({
                kind: "dxf",
                unit: "mm",
                filename: file.name,
                text: await file.text(),
              });
              const pieces = scan.pieces.filter((p) => !p.excluded);
              if (pieces.length !== 1 || scan.issues.length)
                throw Error("single");
              const copies = unitCopies(pieces[0].d, paths);
              countMirrors(copies.filter((v) => v !== pieces[0].d).length);
              setUnits(copies);
            } catch {
              setUnits(null);
            } finally {
              loadingUnit(false);
            }
          }}
        />
      </label>
      {units === null && (
        <p role="alert">
          {t(
            "Use one closed matching contour in mm.",
            "აირჩიე ერთი დახურული, შესაბამისი ზომის კონტური მმ-ში.",
          )}
        </p>
      )}
      {units && (
        <p>
          {t("Matched pieces per tile", "დამთხვევა ერთ ფილაში")} ·{" "}
          {units.length} · {t("Mirrored", "სარკისებური")} {mirrors}.{" "}
          {t(
            "Unit orientation replaces assembly angles.",
            "დეტალები ერთეული DXF-ის მიმართულებით განლაგდება.",
          )}
        </p>
      )}
      {units !== undefined && (
        <button
          type="button"
          onClick={() => {
            setUnits(undefined);
            set(undefined);
          }}
        >
          {t("Use full pattern", "სრული ნახაზის გამოყენება")}
        </button>
      )}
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
            disabled={!valid || loading || units === null}
            onClick={() => {
              C("0");
              try {
                refresh((n) => n + 1);
                set(
                  nest(
                    units ?? paths,
                    qty,
                    scale,
                    width,
                    height,
                    Number(g),
                    rotate,
                  ),
                );
              } catch {
                set(null);
              }
            }}
          >
            {t("Auto nest", "ავტომატური ნესტინგი")}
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
              <NestEditor
                key={revision}
                plan={plan}
                ka={ka}
                gap={Number(g)}
                rotate={rotate}
                update={(p) => {
                  set(p);
                  C("0");
                }}
              />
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
