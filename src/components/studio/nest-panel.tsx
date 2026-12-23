"use client";
import { cheapest } from "@/lib/studio/economy";
import { NestEditor } from "./nest-editor";
import { unitCopies } from "@/lib/studio/placement";
import { useState } from "react";
import { nest, drawing } from "@/lib/studio/nesting";
import type { Stone, LayoutPrice } from "@/lib/studio/model";

export function NestPanel({
  applied,
  applyPrice,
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
  applied: boolean;
  applyPrice: (entry: LayoutPrice) => void;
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
  const [unitPath, setUnitPath] = useState<string>();
  const [units, setUnits] = useState<string[] | null>();
  const [loading, loadingUnit] = useState(false),
    [revision, refresh] = useState(0);

  const [batch, setBatch] = useState<
    {
      plan: ReturnType<typeof nest>;
      name: string;
      cost?: number;
      sheet: LayoutPrice["sheets"][number];
    }[]
  >([]);
  const pending = batch.at(-1)?.plan.remaining;
  const previousCost = batch.reduce((sum, s) => sum + (s.cost ?? 0), 0);
  const priced = batch.every((s) => s.cost !== undefined);
  const [source, setSource] = useState("stock");
  const [rate, setRate] = useState("");
  const custom = source === "custom";
  const stock = stone.stock.filter(
    (s) =>
      s.code &&
      !batch.some((b) => b.name === s.code) &&
      s.mm === mm &&
      (source === "remnant" ? allowRemnants && s.remnant : !s.remnant),
  );
  const [code, choose] = useState(""),
    [w, W] = useState(""),
    [h, H] = useState(""),
    [g, G] = useState("3"),
    [rotate, R] = useState(false);

  const [plan, set] = useState<ReturnType<typeof nest> | null>(),
    [credit, C] = useState("0");
  const width = Number(w),
    height = Number(h),
    area = (width * height) / 1e6;

  const slab = custom
    ? { width, height, area, cost: Number(rate), partial: false }
    : stock.find((s) => s.code === code);

  const holes = custom ? undefined : stock.find((s) => s.code === code)?.holes;
  const [busy, wait] = useState(false),
    [message, report] = useState("");
  async function auto() {
    wait(true);
    report("");
    try {
      const { best, eligible, limited } = await cheapest(
        stone.stock,
        units ?? paths,
        qty,
        scale,
        mm,
        Number(g),
        rotate,
        allowRemnants,
      );
      if (!best) {
        report(
          t(
            "No complete layout found. Check the thickness, available dimensions and confirmed remnants.",
            "სრული განლაგება ვერ მოიძებნა. გადაამოწმე სისქე, ზომები და დადასტურებული ნარჩენები.",
          ),
        );
        return;
      }
      const { slab: s, plan: p } = best.sheets.at(-1)!;
      setBatch(
        best.sheets.slice(0, -1).map(({ slab: v, plan }) => ({
          name: v.code!,
          plan,
          cost: v.cost * v.area,
          sheet: {
            width: v.width!,
            height: v.height!,
            code: v.code,
            slabId: v.slabId,
            geometryId: v.geometryId,
            area: v.area,
            rate: v.cost,
            credit: 0,
            gap: Number(g),
            rotate,
            moves: plan.moves,
          },
        })),
      );
      setSource(s.remnant ? "remnant" : "stock");
      choose(s.code!);
      W(String(s.width));
      H(String(s.height));
      C("0");
      toggle(false);
      refresh((n) => n + 1);
      set(p);
      report(
        t("Lowest cost found", "ნაპოვნი ყველაზე დაბალი ფასი") +
          " · " +
          money(best.cost) +
          " · " +
          best.sheets.map((x) => x.slab.code).join(" + ") +
          " · " +
          t("Eligible slabs", "შესაბამისი ფილები") +
          " " +
          eligible +
          (limited
            ? t(" · search limit reached", " · ძიების ლიმიტი ამოიწურა")
            : ""),
      );
    } catch {
      report(
        t(
          "Check contour complexity, quantity and dimensions.",
          "გადაამოწმე კონტურები, რაოდენობა და ზომები.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  const valid =
    (!custom || (Number.isFinite(Number(rate)) && Number(rate) >= 0)) &&
    Number.isFinite(area) &&
    slab &&
    width > 0 &&
    height > 0 &&
    width <= Number(slab.width) &&
    height <= Number(slab.height) &&
    (!!holes || area <= slab.area + 0.00005) &&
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
  const sheet = {
    geometryId: custom
      ? undefined
      : stock.find((s) => s.code === code)?.geometryId,
    slabId: custom ? undefined : stock.find((s) => s.code === code)?.slabId,
    moves: plan?.moves,
    code: custom ? undefined : code,
    width,
    height,
    rate: slab?.cost ?? 0,
    area: slab?.area ?? 0,
    gap: Number(g),
    rotate,
    credit: deduct ? Number(credit) : 0,
  };
  function save(plan: ReturnType<typeof nest>, name: string) {
    if (!plan) return;
    const url = URL.createObjectURL(
      new Blob([drawing(plan)], { type: "application/dxf" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = name + "-layout.dxf";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <section className="ds-panel ds-nesting">
      <h3>
        {t("Slab nesting", "ფილაზე ნესტინგი")} · {stone.name} · {mm} mm
      </h3>
      {applied && (
        <p>
          {t(
            "Applied. Switch to standard price above to edit the layout.",
            "ფასი გამოყენებულია. რედაქტირებისთვის ზემოთ დააბრუნე ჩვეულებრივი ფასი.",
          )}
        </p>
      )}
      {applied && plan && (
        <div className="ds-tools">
          {batch.map((entry) => (
            <button
              type="button"
              key={entry.name}
              onClick={() => save(entry.plan, entry.name)}
            >
              {entry.name} · DXF ↓
            </button>
          ))}
          <button
            type="button"
            onClick={() =>
              save(plan, custom ? "custom-" + (batch.length + 1) : code)
            }
          >
            {t("Download layout DXF", "განლაგების DXF ჩამოტვირთვა")}
          </button>
        </div>
      )}
      <fieldset
        disabled={busy}
        onChange={() => report("")}
        style={{ display: applied ? "none" : "contents" }}
      >
        <p>
          {t(
            "Apply a complete layout to replace this stone’s estimated cost. Stock is not reserved.",
            "სრული განლაგების ფასით შეგიძლია ამ ქვის სავარაუდო ხარჯი ჩაანაცვლო. მარაგი არ დაიჯავშნება.",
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
            disabled={loading || !!pending}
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
                setUnitPath(pieces[0].d);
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
        {!pending && units !== undefined && (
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

        <div className="ds-fields">
          <label>
            {t("Cut spacing", "ჭრის დაშორება")} · mm
            <input
              type="number"
              min="0"
              step="any"
              value={g}
              onChange={(e) => {
                G(e.target.value);
                set(undefined);
              }}
            />
          </label>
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
        </div>
        {!pending && (
          <>
            <button
              type="button"
              disabled={loading || units === null || !g || Number(g) < 0}
              onClick={auto}
            >
              {busy
                ? t("Comparing layouts…", "განლაგებების შედარება…")
                : t("Find lowest cost", "ეკონომიური ფილის შერჩევა")}
            </button>
            <small>
              {t(
                "Compares complete layouts at available slab cost before credits. Confirmed remnants win ties. Unknown shapes are skipped.",
                "სრული წყობები შედარდება ხელმისაწვდომი ქვის ფასით, ნარჩენის გამოკლებამდე. თანაბარ ფასზე უპირატესობა ნარჩენს აქვს. უცნობი ფორმები გამოტოვებულია.",
              )}
            </small>
          </>
        )}
        {message && <strong role="status">{message}</strong>}
        {pending && (
          <div className="ds-sub">
            {batch.map((entry, i) => (
              <p key={i}>
                <button onClick={() => save(entry.plan, entry.name)}>
                  {entry.name} · {entry.plan.placed.length} · DXF ↓
                </button>{" "}
                {entry.cost !== undefined ? money(entry.cost) : "—"}
              </p>
            ))}
            <strong>
              {t("Remaining pieces", "დარჩენილი დეტალები")} · {pending.length}
            </strong>
            <button
              onClick={() => {
                setBatch([]);
                set(undefined);
                C("0");
              }}
            >
              {t("Restart order layout", "განლაგების თავიდან დაწყება")}
            </button>
          </div>
        )}
        <div className="ds-tools">
          {[
            ["stock", t("Warehouse slab", "საწყობის ფილა")],
            ["remnant", t("Remnant", "ნარჩენი")],
            ["custom", t("Custom slab", "საკუთარი ზომები")],
          ].map(([key, title]) => (
            <button
              type="button"
              key={key}
              aria-pressed={source === key}
              onClick={() => {
                if (source === key) return;
                setSource(key);
                choose("");
                W("");
                H("");
                set(undefined);
                C("0");
              }}
            >
              {title}
            </button>
          ))}
        </div>
        {custom ? (
          <label>
            {t("Price per m²", "ფასი მ²-ზე")} · {currency}
            <input
              type="number"
              min="0"
              step="any"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </label>
        ) : (
          <>
            {!stock.length && (
              <p role="status">
                {source === "remnant" && !allowRemnants
                  ? t(
                      "Enable usable remnants under Texture & cutting.",
                      "ჩართე ნარჩენების გამოყენება ჭრის პარამეტრებში.",
                    )
                  : t(
                      "No matching slab at this thickness. Choose another thickness in Available slabs or enter a custom size.",
                      "ამ სისქის ფილა არ არის. აირჩიე სხვა სისქე ხელმისაწვდომ ფილებში ან მიუთითე საკუთარი ზომები.",
                    )}
              </p>
            )}
            <select
              disabled={!stock.length}
              aria-label={t("Slab", "ფილა")}
              value={code}
              onChange={(e) => {
                const s = stock.find((a) => a.code === e.target.value);
                choose(e.target.value);
                set(undefined);
                C("0");
                W(s && (!s.partial || s.holes) ? String(s.width) : "");
                H(s && (!s.partial || s.holes) ? String(s.height) : "");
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
          </>
        )}
        {slab && (
          <>
            {holes && (
              <p>
                {t(
                  "White areas are previous cuts. Verify origin and tool clearance.",
                  "თეთრი ადგილები წინა ჭრებია. გადაამოწმე საწყისი წერტილი და ჭრის დაშორება.",
                )}
              </p>
            )}
            {slab.partial && !holes && (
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
                ] as const
              ).map(([name, value, change]) => (
                <label key={name}>
                  {name} · mm
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={!!holes}
                    value={value}
                    onChange={(e) => {
                      change(e.target.value);
                      set(undefined);
                    }}
                  />
                </label>
              ))}
            </div>
            {!valid && (
              <small>
                {t(
                  "Enter a positive usable size within the available area and a smaller cut spacing.",
                  "შეიყვანე ხელმისაწვდომი ფართობის შესაბამისი ზომები და ზომებზე ნაკლები ჭრის დაშორება.",
                )}
              </small>
            )}
            <button
              disabled={!valid || loading || units === null}
              onClick={() => {
                C("0");
                try {
                  refresh((n) => n + 1);
                  set(
                    nest(
                      pending ?? units ?? paths,
                      pending ? 1 : qty,
                      scale,
                      width,
                      height,
                      Number(g),
                      rotate,
                      holes,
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
                  {(
                    100 * (holes ? plan.net / slab.area : plan.utilization)
                  ).toFixed(2)}
                  % · {t("Unused area", "გამოუყენებელი ფართობი")}{" "}
                  {(
                    100 *
                    (1 - (holes ? plan.net / slab.area : plan.utilization))
                  ).toFixed(2)}
                  %
                </p>
                {plan.placed.length !== plan.required && (
                  <p role="alert">
                    {t(
                      "Partial layout. More stock or another arrangement required.",
                      "არასრული განლაგება. საჭიროა დამატებითი ფილა ან სხვა წყობა.",
                    )}
                  </p>
                )}
                {!(slab.cost > 0) && (
                  <p>
                    {t(
                      "No price for this slab in",
                      "ამ ფილის ფასი არ არის მითითებული",
                    )}{" "}
                    {currency}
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
                      {t("Material after credit", "მასალა ნარჩენის გამოკლებით")}{" "}
                      ·{" "}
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
                      priced &&
                      baseCost !== undefined &&
                      priorMaterial !== undefined &&
                      plan.placed.length === plan.required && (
                        <p>
                          {t(
                            "Estimated order cost with this slab only substituted",
                            "შეკვეთის სავარაუდო თვითღირებულება მხოლოდ ამ ფილის ჩანაცვლებით",
                          )}{" "}
                          ·{" "}
                          {money(
                            baseCost - priorMaterial + previousCost + amount,
                          )}
                        </p>
                      )}
                  </>
                )}

                {pending &&
                  priced &&
                  amount !== undefined &&
                  plan.placed.length > 0 && (
                    <strong>
                      {t("Material across slabs", "მასალა ყველა ფილაზე")} ·{" "}
                      {money(previousCost + amount)}
                    </strong>
                  )}
                {plan.remaining.length === 0 &&
                  plan.net <= slab.area + 0.00005 && (
                    <button
                      type="button"
                      disabled={
                        !priced ||
                        amount === undefined ||
                        amount <= 0 ||
                        batch.length >= 60
                      }
                      onClick={() =>
                        applyPrice({
                          id: stone.id,
                          unit: units ? unitPath : undefined,
                          sheets: [...batch.map((s) => s.sheet), sheet],
                        })
                      }
                    >
                      {t(
                        "Use nesting cost in quote",
                        "ნესტინგის ფასის გამოყენება შეთავაზებაში",
                      )}
                    </button>
                  )}
                {plan.remaining.length > 0 && plan.placed.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBatch([
                        ...batch,
                        {
                          plan,
                          name: custom ? "custom-" + (batch.length + 1) : code,
                          cost: amount,
                          sheet,
                        },
                      ]);
                      set(undefined);
                      choose("");
                      C("0");
                      if (!custom) {
                        W("");
                        H("");
                      }
                    }}
                  >
                    {t("Continue on next slab", "შემდეგ ფილაზე გაგრძელება")} ·{" "}
                    {plan.remaining.length}
                  </button>
                )}
                {plan.placed.length > 0 && (
                  <button
                    onClick={() =>
                      save(plan, custom ? "custom-" + (batch.length + 1) : code)
                    }
                  >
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
      </fieldset>
    </section>
  );
}
