"use client";
import { useMemo, useState } from "react";
import { Grid2X2, Copy, Trash2, Star, FilePlus2, Palette } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { resolveCutRate } from "@/lib/costing/machine";
import {
  type Catalog,
  type Config,
  type Design,
  type Assignment,
  builtInId,
  setStone,
  thicknessOptions,
  type Recipe,
  standard,
} from "@/lib/studio/model";
import { Decimal as D } from "@/lib/decimal";
import {
  orderQuantity,
  calculate,
  stoneInfo,
  type Result,
} from "@/lib/studio/price";
import { Mosaic, viewOf, tint, ViewControls } from "./preview";
import { Num } from "./controls";
import { NestPanel } from "./nest-panel";
import { surfaceLayout, parseVectors } from "@/lib/studio/surface";
import { Costs, Summary } from "./costs";

type Props = {
  onRecipe?: (r: Recipe) => Promise<void>;
  d: Design;
  c: Config;
  cat: Catalog;
  designs: Design[];
  ka: boolean;
  multi: boolean;
  isBase: boolean;
  baseline?: number;
  busy: boolean;
  update: (patch: Partial<Config>) => void;
  replace: (id: string) => void;
  duplicate: () => void;
  remove: () => void;
  mark: () => void;
  variant: () => void;
  quote: (total: number) => void;
  isRevision: boolean;
  manage: boolean;
  edit: () => void;
  saveColors: () => void;
};

function thicknessPatch(mm: number, c: Config, d: Design, cat: Catalog) {
  return {
    mm,
    items: c.items.map((a) =>
      setStone(
        a,
        cat.stones.find((s) => s.id === a.id),
        mm,
        d.defaultYield ?? cat.rates.defaultYieldPercent,
      ),
    ),
  };
}
function Materials({
  d,
  c,
  cat,
  ka,
  active,
  set,
  result,
  onRecipe,
}: {
  onRecipe?: Props["onRecipe"];
  d: Design;
  c: Config;
  cat: Catalog;
  ka: boolean;
  active: number;
  set: (p: Partial<Config>) => void;
  result: Result;
}) {
  const [filter, search] = useState(""),
    [category, setCategory] = useState("");
  const [limit, limitTo] = useState(18);
  const t = (e: string, k: string) => (ka ? k : e);
  const fmt = (n: number) =>
    formatCurrency(String(n), cat.rates.currency, ka ? "ka" : "en");
  const a = c.items[active],
    p = d.parts[active];
  const [amount, measured] = useState(0),
    [used, consumed] = useState(0);
  const [backupPrice, setPrice] = useState<number>();
  const [replaceIds, check] = useState<number[]>([]);
  const chosen = cat.stones.find((s) => s.id === a.id);
  const rate = resolveCutRate(cat.machine, chosen?.type ?? null, c.mm);
  const profile = chosen?.profiles?.find(
    (r) => r.mm === c.mm && r.kind === a.profile,
  );
  const assign = (row: Assignment, stone: typeof chosen) =>
    setStone(row, stone, c.mm, d.defaultYield ?? cat.rates.defaultYieldPercent);
  const available =
    chosen?.stock.filter(
      (s) => s.mm > 0 && s.area > 0 && (a.remnant || !s.remnant),
    ) ?? [];
  const sizes = [...new Set(available.map((s) => s.mm))].sort((a, b) => a - b);
  const info = stoneInfo(chosen, c.mm, a.remnant);
  const update = (values: Partial<Assignment>) =>
    set({
      items: c.items.map((item, i) =>
        i === active ? { ...item, ...values } : item,
      ),
    });
  const filtered = cat.stones.filter(
    (s) =>
      (!category || s.type === category) &&
      (s.name + " " + s.color).toLowerCase().includes(filter.toLowerCase()),
  );
  const matches = filtered.slice(0, limit);
  function swap(i: number) {
    if (i < 0) return;
    const items = c.items.map((row, j) => {
      const other = j === active ? c.items[i] : j === i ? a : row;
      return { ...other, cut: row.cut, pierces: row.pierces };
    });
    set({ items });
  }
  return (
    <>
      <div className="ds-row">
        <h3>
          {p.key} · {chosen?.name ?? t("Choose stone", "აირჩიე ქვა")}
        </h3>
        <small>{p.count} ×</small>
      </div>

      {chosen && (
        <section className="ds-stock-sizes">
          <strong>
            {t("Available slabs", "ხელმისაწვდომი ფილები")} · {chosen.name}
          </strong>
          {!sizes.includes(c.mm) && (
            <p role="status">
              {t("No available slab at", "ამ სისქის ფილა არ არის")} {c.mm} mm
            </p>
          )}
          {sizes.length > 0 && (
            <small>
              {t(
                "Choose thickness for the entire mosaic",
                "აირჩიე სისქე მთელი მოზაიკისთვის",
              )}
            </small>
          )}
          {sizes.map((mm) => (
            <button
              type="button"
              key={mm}
              aria-pressed={c.mm === mm}
              onClick={() => {
                if (mm !== c.mm) set(thicknessPatch(mm, c, d, cat));
              }}
            >
              <b>
                {mm} mm {c.mm === mm ? "✓" : ""}
              </b>
              <span>
                {[
                  ...new Set(
                    available
                      .filter((s) => s.mm === mm)
                      .map((s) =>
                        [
                          s.width && s.height
                            ? s.width + " × " + s.height + " mm"
                            : "",
                          s.partial ? t("original size", "საწყისი ზომა") : "",
                          s.area + " m²",
                          s.remnant ? t("Remnant", "ნარჩენი") : "",
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      ),
                  ),
                ].join(" / ")}
              </span>
            </button>
          ))}
          {!d.thicknesses.includes(c.mm) && (
            <small>
              {t(
                "Outside design defaults. Verify cutting settings for this thickness.",
                "ეს სისქე დიზაინის სიაში არ იყო. გადაამოწმე ჭრის პარამეტრები.",
              )}
            </small>
          )}
        </section>
      )}
      <div className="ds-fields">
        <input
          type="search"
          aria-label={t("Find stone", "ქვის ძიება")}
          placeholder={t("Find stone", "ქვის ძიება")}
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
        <select
          value={category}
          aria-label={t("Stone type", "ქვის ტიპი")}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">{t("All types", "ყველა ტიპი")}</option>
          {[...new Set(cat.stones.map((s) => s.type))].map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </div>
      <div className="ds-stones">
        {matches.map((s, j) => {
          const item = stoneInfo(s, c.mm, a.remnant);
          const other =
            result.valid && item.cost.gt(0) && s.id !== a.id
              ? calculate(
                  d,
                  {
                    ...c,
                    items: c.items.map((row, k) =>
                      k === active ? assign(row, s) : row,
                    ),
                  },
                  cat,
                )
              : null;
          const change =
            other?.valid && result.valid
              ? other.square.sale - result.square.sale
              : null;
          return (
            <button
              key={s.id}
              aria-pressed={s.id === a.id}
              onClick={() => update(assign(a, s))}
            >
              <span
                className="ds-swatch"
                style={{
                  backgroundColor: tint(s.name, s.color, j),
                  backgroundImage: item.photo
                    ? "url(/api/v1/slabs/" +
                      encodeURIComponent(item.photo) +
                      "/image)"
                    : undefined,
                }}
              />
              <span>
                <b>{s.name}</b>
                <small>
                  {s.type} · {item.available.toFixed(2)} m² ·{" "}
                  {[...new Set(s.stock.map((l) => l.mm).filter(Boolean))].join(
                    "/",
                  ) || "—"}{" "}
                  mm
                </small>
              </span>
              <small>
                {s.id === a.id
                  ? "✓"
                  : change !== null
                    ? (change > 0 ? "+" : "") + fmt(change) + "/m²"
                    : item.cost.gt(0)
                      ? "—"
                      : t("No price", "ფასი არ არის")}
              </small>
            </button>
          );
        })}
        {filtered.length > limit && (
          <button onClick={() => limitTo(limit + 24)}>
            + {t("More", "მეტი")}
          </button>
        )}
        {!matches.length && (
          <p>
            {t(
              "No matching catalog entries.",
              "კატალოგში შესაბამისი მასალა არ არის.",
            )}
          </p>
        )}
      </div>
      <div className="ds-tools">
        <button
          disabled={!a.id}
          onClick={() =>
            set({ items: c.items.map((row) => assign(row, chosen)) })
          }
        >
          {t("Apply to all", "ყველაზე გამოყენება")}
        </button>
        {d.parts.length > 1 && (
          <select
            aria-label={t("Swap with", "გაცვლა")}
            value=""
            onChange={(e) => swap(Number(e.target.value))}
          >
            <option value="">{t("Swap with…", "გაცვლა…")}</option>
            {d.parts.map(
              (item, j) =>
                j !== active && (
                  <option key={j} value={j}>
                    {item.key}
                  </option>
                ),
            )}
          </select>
        )}
        <button onClick={() => set({ items: standard(d, cat).items })}>
          {t("Reset", "აღდგენა")}
        </button>
      </div>
      {d.parts.length > 2 && (
        <details>
          <summary>
            {t("Apply to selected…", "გამოყენება მონიშნულებზე…")}
          </summary>
          <div className="ds-tools">
            {d.parts.map(
              (part, j) =>
                j !== active && (
                  <label key={j} className="ds-check">
                    <input
                      type="checkbox"
                      checked={replaceIds.includes(j)}
                      onChange={(e) =>
                        check(
                          e.target.checked
                            ? [...replaceIds, j]
                            : replaceIds.filter((k) => j !== k),
                        )
                      }
                    />
                    {part.key}
                  </label>
                ),
            )}
            <button
              disabled={!chosen || !replaceIds.length}
              onClick={() => {
                set({
                  items: c.items.map((row, j) =>
                    replaceIds.includes(j) ? assign(row, chosen) : row,
                  ),
                });
                check([]);
              }}
            >
              {t("Apply", "გამოყენება")}
            </button>
          </div>
        </details>
      )}
      <details>
        <summary>
          {t("Texture & cutting", "ტექსტურა და ჭრა")} · {p.key}
        </summary>
        <p>
          {fmt(info.cost.toNumber())}/m² ·{" "}
          {info.photo
            ? t("Slab image", "ფილის ფოტო")
            : t("Illustrative texture", "პირობითი ტექსტურა")}
        </p>
        <p>
          {(p.box[2] * c.scale).toFixed(2)} × {(p.box[3] * c.scale).toFixed(2)}{" "}
          mm · {(p.area * c.scale * c.scale * 1e6).toFixed(2)} mm² ·{" "}
          {(a.cut ?? p.cut * c.scale).toFixed(2)} mm · {a.pierces ?? p.pierces}{" "}
          {t("piercings", "გახვრეტა")}
        </p>
        <p>
          {a.speed ?? profile?.speed ?? rate.feedRateMmMin} mm/min ·{" "}
          {a.seconds ?? profile?.seconds ?? rate.pierceSeconds} s ·{" "}
          {a.garnet ?? profile?.garnet ?? cat.rates.garnetRate} kg/min
        </p>
        <div className="ds-fields">
          <Num
            name={t("Texture angle °", "ტექსტურის კუთხე °")}
            value={a.rotation}
            min={-360}
            max={360}
            set={(rotation) => update({ rotation })}
          />
          <Num
            name={t("Texture scale", "ტექსტურის მასშტაბი")}
            value={a.zoom}
            min={0.1}
            max={10}
            set={(zoom) => update({ zoom })}
          />
          <Num
            name={t("Yield %", "გამოსავლიანობა %")}
            value={a.yield}
            max={100}
            set={(v) => update({ yield: v })}
          />
          <Num
            name={t("Min. purchase m²", "მინ. შესყიდვა მ²")}
            value={a.minimum}
            set={(minimum) => update({ minimum })}
          />
          <label>
            {t("Cut profile", "ჭრის პროფილი")}
            <select
              value={a.profile}
              onChange={(e) => {
                const selected = chosen?.profiles?.find(
                  (p) => p.kind === e.target.value && p.mm === c.mm,
                );
                update({
                  profile: e.target.value as Assignment["profile"],
                  yield: selected?.yield ?? a.yield,
                  speed: undefined,
                  seconds: undefined,
                  garnet: undefined,
                });
              }}
            >
              {["standard", "fine", "fast", "manual"].map((k, i) => (
                <option value={k} key={k}>
                  {ka ? ["ცხრილი", "ზუსტი", "სწრაფი", "ხელით"][i] : k}
                </option>
              ))}
            </select>
          </label>
          {(["speed", "seconds", "garnet", "cut", "pierces"] as const).map(
            (key, i) => (
              <Num
                key={key}
                name={
                  (ka
                    ? [
                        "სიჩქარე მმ/წთ",
                        "გახვრეტა წმ",
                        "აბრაზივი კგ/წთ",
                        "CAM ჭრა მმ",
                        "CAM გახვრეტა",
                      ]
                    : [
                        "Feed mm/min",
                        "Pierce sec",
                        "Abrasive kg/min",
                        "CAM cut mm",
                        "CAM piercings",
                      ])[i]
                }
                optional
                value={a[key]}
                set={(v) => update({ [key]: Number.isNaN(v) ? undefined : v })}
              />
            ),
          )}
        </div>
        <label className="ds-check">
          <input
            type="checkbox"
            checked={a.remnant}
            onChange={(e) => update({ remnant: e.target.checked })}
          />
          {t("Include usable remnants", "ნარჩენების გამოყენება")}
        </label>

        {a.profile !== "standard" && !profile && !a.speed && (
          <small>
            {t(
              "Enter the verified feed for this cut quality.",
              "ამ ხარისხისთვის შეიყვანე შემოწმებული ჭრის სიჩქარე.",
            )}
          </small>
        )}
        <details>
          <summary>
            {t("Use production yield", "საწარმოო გამოსავლიანობა")}
          </summary>
          <div className="ds-fields">
            <Num
              name={t("Finished m²", "მზა მ²")}
              value={amount}
              set={measured}
            />
            <Num
              name={t("Consumed m²", "დახარჯული მ²")}
              value={used}
              set={consumed}
            />
          </div>
          <button
            disabled={!amount || used < amount}
            onClick={() => update({ yield: (amount / used) * 100 })}
          >
            {t("Apply yield", "გამოსავლიანობის გამოყენება")}
          </button>
        </details>
        {onRecipe && chosen && a.profile !== "manual" && (
          <details>
            <summary>
              {t("Save workshop profile", "საამქროს პროფილის შენახვა")}
            </summary>
            <p>
              {chosen.name} · {c.mm} mm · {a.profile}
            </p>
            <small>
              {t(
                "Updates the default for this material, thickness and quality. Purchase price is only used without priced stock.",
                "განახლდება ქვის, სისქისა და ხარისხის საერთო პროფილი. შესყიდვის ფასი გამოიყენება მხოლოდ ფასიანი მარაგის არქონისას.",
              )}
            </small>
            {a.profile === "standard" && (
              <Num
                name={
                  t("Purchase price / m²", "შესყიდვის ფასი / მ²") +
                  " · " +
                  cat.rates.currency
                }
                optional
                value={backupPrice ?? profile?.price}
                set={(v) => setPrice(Number.isFinite(v) ? v : undefined)}
              />
            )}
            <button
              disabled={a.profile !== "standard" && !profile && !a.speed}
              onClick={() =>
                onRecipe({
                  id: a.id,
                  mm: c.mm,
                  kind: a.profile as Recipe["kind"],
                  price:
                    a.profile === "standard"
                      ? (backupPrice ?? profile?.price)
                      : undefined,
                  currency: cat.rates.currency,
                  garnet: a.garnet ?? profile?.garnet ?? cat.rates.garnetRate,
                  seconds: a.seconds ?? profile?.seconds ?? rate.pierceSeconds,
                  speed: a.speed ?? profile?.speed ?? rate.feedRateMmMin,
                  yield: a.yield,
                })
              }
            >
              {t("Save profile", "პროფილის შენახვა")}
            </button>
          </details>
        )}
      </details>
    </>
  );
}
export function Option({
  d,
  c,
  cat,
  designs,
  ka,
  multi,
  isBase,
  baseline,
  busy,
  update,
  replace,
  duplicate,
  remove,
  mark,
  variant,
  quote,
  isRevision,
  manage,
  edit,
  saveColors,
  onRecipe,
}: Props) {
  const t = (e: string, k: string) => (ka ? k : e);
  const [nesting, enableNesting] = useState(!!c.nesting?.length);
  const [selected, select] = useState(0);
  const active = selected < c.items.length ? selected : 0;
  const view = useMemo(() => viewOf(d, c, cat), [d, c, cat]);
  const result = useMemo(() => calculate(d, c, cat), [d, c, cat]);
  const [pitch, setPitch] = useState<{ id: string; value: string }>();
  const manual = pitch?.id === d.id ? pitch.value : undefined;
  const vectors = manual ? parseVectors(manual) : undefined;
  const net = d.parts.reduce((a, p) => a + p.area, 0);
  return (
    <article className={multi ? "ds-option ds-multi" : "ds-option"}>
      <div className="ds-mainview">
        <section className="ds-panel ds-picture">
          <div className="ds-row">
            <small>
              {d.code} · v{d.version} · {d.category}
            </small>
            <div className="ds-tools">
              {multi && (
                <button onClick={mark} aria-pressed={isBase}>
                  <Star size={14} />
                  {t("Baseline", "საბაზო")}
                </button>
              )}
              {multi && (
                <button
                  onClick={duplicate}
                  title={t("Duplicate and compare", "დუბლირება და შედარება")}
                >
                  <Copy size={15} />
                </button>
              )}
              {multi && (
                <button
                  aria-label={t("Remove option", "ვარიანტის წაშლა")}
                  onClick={remove}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>
          {multi ? (
            <select
              value={d.id}
              aria-label={t("Replace design", "ორნამენტის შეცვლა")}
              onChange={(e) => replace(e.target.value)}
            >
              {designs.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} · {g.name}
                </option>
              ))}
            </select>
          ) : (
            <h2>{d.name}</h2>
          )}
          <ViewControls
            v={view}
            change={update}
            ka={ka}
            configure={manage ? edit : undefined}
          />
          {manage && !d.legacy && d.id !== builtInId && (
            <div className="ds-tools">
              <button
                disabled={
                  busy ||
                  c.items.some((a) => !a.id) ||
                  c.items.every((a, i) => a.id === d.parts[i].material)
                }
                title={t(
                  "Save this stone selection on the same design for all users",
                  "შეინახე არჩეული ქვები ამავე დიზაინზე ყველა მომხმარებლისთვის",
                )}
                onClick={saveColors}
              >
                <Palette size={15} />
                {t("Save default colors", "საწყისი ფერების შენახვა")}
              </button>
            </div>
          )}
          {view.installed && (
            <details>
              <summary>
                {t("Adjust repeat preview", "წყობის გასწორება")}
              </summary>
              <label>
                {t(
                  "Right tile X Y, next row X Y · drawing mm",
                  "მარჯვენა ფილის X Y, შემდეგი რიგის X Y · ნახაზის მმ",
                )}
                <input
                  placeholder={surfaceLayout(view)?.vectors.join(", ")}
                  value={manual ?? ""}
                  onChange={(e) =>
                    setPitch({ id: d.id, value: e.target.value })
                  }
                />
              </label>
              <small>
                {manual && !vectors
                  ? t(
                      "Enter four values with independent directions",
                      "შეიყვანე ოთხი რიცხვი ორი დამოუკიდებელი მიმართულებისთვის",
                    )
                  : t(
                      "Preview only. Clear to reset.",
                      "მხოლოდ წინასწარი ნახვა. გასასუფთავებლად წაშალე მნიშვნელობები.",
                    )}
              </small>
            </details>
          )}
          <Mosaic
            key={d.id + String(view.installed)}
            view={vectors ? { ...view, repeat: vectors } : view}
            active={active}
            onSelect={select}
            ka={ka}
          />
          <div className="ds-row">
            <small>
              {t("Select a piece or group below", "აირჩიე დეტალი ან ჯგუფი")} ·{" "}
              {c.mm} mm
            </small>
            <small>
              {t(
                "Photos where available, otherwise illustrative",
                "ფოტოს გარეშე ტექსტურა პირობითია",
              )}
            </small>
          </div>
          <div className="ds-parts">
            {d.parts.map((p, i) => (
              <button
                key={i}
                data-active={i === active}
                onClick={() => select(i)}
              >
                <span
                  className="ds-swatch"
                  style={{
                    backgroundColor: tint(
                      view.parts[i].name,
                      view.parts[i].color,
                      i,
                    ),
                    backgroundImage: view.parts[i].photo
                      ? "url(/api/v1/slabs/" +
                        encodeURIComponent(view.parts[i].photo!) +
                        "/image)"
                      : undefined,
                  }}
                />
                <span>
                  <b>
                    {p.key} · {net ? ((100 * p.area) / net).toFixed(2) : "—"}%
                  </b>
                  <small>{view.parts[i].name || t("Choose", "აირჩიე")}</small>
                </span>
              </button>
            ))}
          </div>
          <details>
            <summary>{t("Design details", "ორნამენტის მონაცემები")}</summary>
            <p>{d.description}</p>
            <p>
              {(c.scale * d.width).toFixed(2)} ×{" "}
              {(c.scale * d.height).toFixed(2)} mm ·{" "}
              {(net * c.scale ** 2).toFixed(7)} m² {t("net", "წმინდა")}
            </p>
            <p>
              {t("Coverage", "დაფარვა")}{" "}
              {(d.coverage * c.scale ** 2).toFixed(7)} m² ·{" "}
              {t("Grout", "ნაკერი")} {d.grout} mm
            </p>
            {d.parts.map((p, i) => (
              <p key={i}>
                {p.key} · {p.layer} · {p.count} {t("pieces", "დეტალი")} ·{" "}
                {p.paths.reduce(
                  (s, path) => s + (path.match(/M/g)?.length ?? 0),
                  0,
                )}{" "}
                {t("contours", "კონტური")} · {(p.cut * c.scale).toFixed(2)} mm
              </p>
            ))}
            {!d.repeat && (
              <p>
                {t(
                  "Surface view needs verified repeat vectors.",
                  "წყობისთვის მიუთითე გამეორების ვექტორები.",
                )}
              </p>
            )}
            {manage && (
              <div className="ds-tools">
                <button onClick={edit}>
                  {t("Edit a copy", "ასლის რედაქტირება")}
                </button>
                <button disabled={busy} onClick={variant}>
                  {t("Save shared template", "საერთო შაბლონის შენახვა")}
                </button>
              </div>
            )}
          </details>
        </section>
        {d.legacy && (
          <div className="ds-alert">
            <p>
              {t(
                "Legacy design. Verify measurements before pricing. Incomplete groups require a reviewed copy.",
                "ძველი ორნამენტი. გადაამოწმე ზომები. არასრული ჯგუფების შესავსებად შეცვალე ასლი.",
              )}
            </p>
            <label className="ds-check">
              <input
                type="checkbox"
                checked={c.reviewed}
                onChange={(e) => update({ reviewed: e.target.checked })}
              />
              {t("Verified", "გადავამოწმე")}
            </label>
            {manage && (
              <button onClick={edit}>
                {t("Review copy", "ასლის შემოწმება")}
              </button>
            )}
          </div>
        )}

        {!!c.nesting?.length && (
          <section className="ds-panel">
            <strong>
              {t(
                "Nesting applied to quote",
                "შეთავაზებაში გამოყენებულია ნესტინგი",
              )}
            </strong>
            {c.nesting.map((entry) => (
              <div className="ds-row" key={entry.id}>
                <span>
                  {cat.stones.find((s) => s.id === entry.id)?.name} ·{" "}
                  {entry.sheets
                    .reduce((v, s) => v + (s.area - s.credit) * s.rate, 0)
                    .toFixed(2)}{" "}
                  {cat.rates.currency} ·{" "}
                  {entry.sheets
                    .map((s) => s.code ?? t("Custom slab", "საკუთარი ზომები"))
                    .join(", ")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    update({
                      nesting: c.nesting?.filter((v) => v.id !== entry.id),
                    })
                  }
                >
                  {t("Use standard price", "ჩვეულებრივი ფასის დაბრუნება")}
                </button>
              </div>
            ))}
            <small>
              {t(
                "Changing quantity, scale, thickness or stone resets nesting prices.",
                "რაოდენობის, მასშტაბის, სისქის ან ქვის შეცვლისას ნესტინგის ფასი მოიხსნება.",
              )}
            </small>
          </section>
        )}
        {!multi && manage && (
          <label className="ds-panel ds-nest-toggle">
            <input
              type="checkbox"
              checked={nesting}
              onChange={(e) => {
                enableNesting(e.target.checked);
                if (!e.target.checked && c.nesting?.length)
                  update({ nesting: undefined });
              }}
            />
            {t("Enable slab nesting", "ფილაზე ნესტინგის ჩართვა")}
          </label>
        )}
        {!multi &&
          nesting &&
          manage &&
          [...new Set(c.items.map((a) => a.id))].map((id) => {
            const stone = cat.stones.find((s) => s.id === id);
            const parts = d.parts.filter((p, i) => c.items[i]?.id === id);
            const paths = parts.flatMap((p) => p.paths);
            const qty = result.valid
              ? result.quantity
              : d.coverage > 0 &&
                  Number.isFinite(c.target) &&
                  Number.isFinite(c.allowance) &&
                  Number.isFinite(c.extra) &&
                  Number.isFinite(c.scale) &&
                  c.scale > 0
                ? orderQuantity(
                    c,
                    new D(c.scale).pow(2).mul(d.coverage),
                  ).qty.toNumber()
                : 0;
            const allowRemnants = c.items.every(
              (a) => a.id !== id || a.remnant,
            );
            return stone &&
              Number.isSafeInteger(qty) &&
              qty > 0 &&
              parts.every((p) => p.paths.length === p.count) ? (
              <NestPanel
                key={JSON.stringify([
                  id,
                  d.id,
                  d.version,
                  parts.map((p) => p.key),
                  qty,
                  c.scale,
                  c.mm,
                  allowRemnants,
                ])}
                baseCost={result.valid ? result.order.cost : undefined}
                priorMaterial={
                  result.valid
                    ? result.consumption.find((s) => s.id === id)?.cost
                    : undefined
                }
                stone={stone}
                paths={paths}
                qty={qty}
                scale={c.scale}
                mm={c.mm}
                ka={ka}
                currency={cat.rates.currency}
                applied={!!c.nesting?.some((v) => v.id === id)}
                applyPrice={(entry) =>
                  update({
                    nesting: [
                      ...(c.nesting ?? []).filter((v) => v.id !== id),
                      entry,
                    ],
                  })
                }
                allowRemnants={allowRemnants}
              />
            ) : null;
          })}
        {!multi && (
          <section className="ds-panel">
            <h3>{t("Order breakdown", "შეკვეთის დეტალები")}</h3>
            <Summary
              ka={ka}
              result={result}
              vat={cat.vat}
              baseline={baseline}
            />
          </section>
        )}
      </div>
      <section className="ds-panel ds-options">
        <label>
          {t("Configuration name", "ვარიანტის სახელი")}
          <input
            value={c.title}
            onChange={(e) => update({ title: e.target.value })}
          />
        </label>
        <div className="ds-fields">
          <label>
            {t("Thickness · mm", "სისქე · მმ")}
            <select
              value={c.mm}
              onChange={(e) => {
                const mm = Number(e.target.value);
                update({
                  mm,
                  items: c.items.map((a) =>
                    setStone(
                      a,
                      cat.stones.find((s) => s.id === a.id),
                      mm,
                      d.defaultYield ?? cat.rates.defaultYieldPercent,
                    ),
                  ),
                });
              }}
            >
              {[...new Set([...thicknessOptions(d, c, cat), c.mm])].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {d.width > 0 && (
            <Num
              name={t("Width · mm", "სიგანე · მმ")}
              value={+(c.scale * d.width).toFixed(4)}
              set={(v) =>
                update({
                  scale: v / d.width,
                  items: c.items.map((a) => ({ ...a, cut: undefined })),
                })
              }
            />
          )}
        </div>
        <hr />
        <Materials
          onRecipe={onRecipe}
          key={active + "-" + c.mm + "-" + c.items[active].id}
          active={active}
          d={d}
          c={c}
          cat={cat}
          set={update}
          ka={ka}
          result={result}
        />
        <hr />
        <h3>
          <Grid2X2 size={16} /> {t("Order", "შეკვეთა")}
        </h3>
        <label className="ds-check">
          <input
            type="checkbox"
            checked={!!c.asSample}
            onChange={(e) => update({ asSample: e.target.checked })}
          />
          {t("One standalone sample", "ერთი ცალკეული ნიმუში")}
        </label>
        {!c.asSample && (
          <div className="ds-fields">
            <label>
              {t("Order by", "ერთეული")}
              <select
                value={c.byArea ? "area" : "tiles"}
                onChange={(e) =>
                  update({
                    byArea: e.target.value === "area",
                    target: result.valid
                      ? c.byArea
                        ? result.quantity
                        : result.actual
                      : 1,
                    extra: 0,
                    allowance: 0,
                  })
                }
              >
                <option value="area">m²</option>
                <option value="tiles">{t("Tiles", "ფილები")}</option>
              </select>
            </label>
            <Num
              name={
                c.byArea
                  ? t("Area · m²", "ფართობი · მ²")
                  : t("Quantity", "რაოდენობა")
              }
              value={c.target}
              set={(target) => update({ target })}
            />
            {c.byArea && (
              <>
                <Num
                  name={t("Installation %", "დაგების მარაგი %")}
                  value={c.allowance}
                  set={(allowance) => update({ allowance })}
                />
                <Num
                  name={t("Extra edge tiles", "დამატებითი ფილები")}
                  value={c.extra}
                  set={(extra) => update({ extra })}
                />
              </>
            )}
          </div>
        )}
        {!c.asSample && c.byArea && (
          <small>
            {t(
              "Area only. Allow for edges and layout separately.",
              "ფართობის მიხედვით. ცალკე გაითვალისწინე კიდეები და წყობა.",
            )}
          </small>
        )}
        <Costs ka={ka} c={c} cat={cat} set={update} />
        {multi && (
          <Summary ka={ka} result={result} vat={cat.vat} baseline={baseline} />
        )}
        <div className="ds-pay">
          {result.valid ? (
            <div className="ds-row">
              <strong>
                {formatCurrency(
                  String(result.order.sale),
                  result.currency,
                  ka ? "ka" : "en",
                )}
              </strong>
              <span>
                {result.quantity}{" "}
                {t(result.quantity === 1 ? "tile" : "tiles", "ფილა")}
              </span>
            </div>
          ) : (
            <b>{t("Incomplete estimate", "არასრული შეფასება")}</b>
          )}
          <div className="ds-tools">
            <button
              type="button"
              disabled={busy || !result.valid}
              className="ds-main"
              onClick={() => result.valid && quote(result.order.sale)}
            >
              <FilePlus2 size={14} />
              {isRevision
                ? t("Review revision", "ახალი ვერსიის გადამოწმება")
                : t("Quote", "შეთავაზება")}
            </button>
          </div>
        </div>
      </section>
    </article>
  );
}
