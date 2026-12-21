"use client";
import { useState, useMemo } from "react";
import { X } from "lucide-react";
import {
  assemble,
  hasConflict,
  boxOf,
  groupNames,
  isChevron,
  reference,
  type Design,
  type Source,
  type Scan,
  type Review,
  type Component,
  type Catalog,
} from "@/lib/studio/model";
import {
  inspectStudio,
  importStudio,
  readStudioDxf,
} from "@/server/actions/studio";
import { surfaceLayout, parseVectors } from "@/lib/studio/surface";
import { Num, Warnings } from "./controls";
import { Mosaic, tint } from "./preview";
type FileSource = Extract<Source, { kind: "dxf" }>;
function totals(parts: Component[]) {
  return parts.reduce((a, b) => a + b.area, 0);
}
export function Importer({
  catalog,
  initial: original,
  ka,
  close,
  created,
}: {
  initial?: Design;
  catalog: Catalog;
  ka: boolean;
  close: () => void;
  created: (d: Design) => void;
}) {
  const t = (en: string, k: string) => (ka ? k : en);
  const [initial, setInitial] = useState(original);
  const [surface, showSurface] = useState(false);
  const [width, setWidth] = useState(initial?.width ?? 0),
    [height, setHeight] = useState(initial?.height ?? 0);
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(initial?.category ?? "Mosaic");
  const [description, describe] = useState(initial?.description ?? "");
  const [source, setSource] = useState<Source | undefined>(
    initial ? { kind: "copy", id: initial.id } : undefined,
  );
  const [scan, setScan] = useState<Scan>();
  const [groups, assign] = useState<string[]>([]);
  const [selected, select] = useState(-1);
  const [defaults, setDefaults] = useState(
    () =>
      new Map(
        original?.parts.flatMap((p) =>
          p.material ? [[p.key, p.material] as const] : [],
        ),
      ),
  );
  const stones = useMemo(
    () => new Map(catalog.stones.map((s) => [s.id, s])),
    [catalog],
  );
  const [changes, correct] = useState<Review["corrections"]>([]);
  const [thickness, thick] = useState(
    initial?.thicknesses.join(", ") ?? "10, 20, 30",
  );
  const [coverage, cover] = useState<number | undefined>(initial?.coverage);
  const [grout, gap] = useState(initial?.grout ?? 0);
  const [vectors, repeat] = useState(initial?.repeat?.join(", ") ?? "");
  const [busy, pending] = useState(false),
    [error, fail] = useState(""),
    [checked, confirmReview] = useState(false);
  const parts = useMemo(
    () => initial?.parts ?? (scan ? assemble(scan.pieces, groups) : []),
    [initial, scan, groups],
  );
  const adjusted = parts.map((p) => ({
    ...p,
    ...changes.find((c) => c.key === p.key),
  }));
  const selectedKey = parts[selected]?.key;
  const whole = parts.every(
    (p) => defaults.get(p.key) === defaults.get(parts[0].key),
  );
  const chosen = selectedKey
    ? defaults.get(selectedKey)
    : whole
      ? defaults.get(parts[0]?.key)
      : "mixed";
  function paint(id: string) {
    const next = new Map(defaults);
    for (const p of parts)
      if (!selectedKey || p.key === selectedKey) {
        if (id) next.set(p.key, id);
        else next.delete(p.key);
      }
    setDefaults(next);
    confirmReview(false);
  }
  const net = totals(adjusted);
  const box = useMemo(
    () =>
      initial?.box ??
      (parts.length ? boxOf(parts) : ([0, 0, 1, 1] as Design["box"])),
    [initial, parts],
  );
  const parsed = parseVectors(vectors);
  const suggestion = useMemo(
    () => surfaceLayout({ box, parts, grout }),
    [box, parts, grout],
  );
  function regroup(next: string[]) {
    const mapped = new Map<string, string>();
    next.forEach((g, i) => {
      const id = defaults.get(groups[i]?.trim()) ?? "";
      if (g.trim())
        mapped.set(
          g.trim(),
          mapped.has(g.trim()) && mapped.get(g.trim()) !== id ? "" : id,
        );
    });
    setDefaults(new Map([...mapped].filter(([, id]) => id)));
    const same = next.every((g, i) => !!g.trim() === !!groups[i]?.trim());
    assign(next);
    select(-1);
    correct([]);
    confirmReview(false);
    if (!same) {
      cover(undefined);
      repeat("");
    }
  }
  const message = t(
    "Check units, groups, dimensions and contours. Use a layered DXF under 5 MB.",
    "შეამოწმე ერთეულები, ჯგუფები, ზომები და კონტურები. გამოიყენე 5 მბ-ზე მცირე ფენებიანი DXF.",
  );
  async function parse(s: FileSource) {
    setDefaults(new Map());
    pending(true);
    fail("");
    confirmReview(false);
    setSource(s);
    showSurface(false);
    setScan(undefined);
    correct([]);
    cover(undefined);
    select(-1);
    repeat("");
    try {
      if (new Blob([s.text]).size > 5000000) throw Error("size");
      const data = await inspectStudio(s);
      const g = groupNames(data);
      setScan(data);
      assign(g);
      const parts = assemble(data.pieces, g);
      if (isChevron(parts)) repeat(reference().repeat!.join(", "));
      setName(s.filename.replace(/\.dxf$/i, ""));
    } catch {
      fail(message);
    } finally {
      pending(false);
    }
  }
  function reassign(index: number, key: string, layer = false) {
    if (!scan) return;
    regroup(
      groups.map((g, i) =>
        (
          layer
            ? scan.pieces[i].layer === scan.pieces[index].layer
            : i === index
        )
          ? key
          : g,
      ),
    );
  }
  async function save() {
    if (!source || !checked) return;
    const values = parsed;
    if (vectors.trim() && !parsed) return;
    pending(true);
    fail("");
    try {
      const result = await importStudio(source, {
        defaults: parts.flatMap((p) =>
          defaults.get(p.key) ? [{ key: p.key, id: defaults.get(p.key) }] : [],
        ),
        name,
        description,
        category,
        checked,
        grout,
        width: initial?.legacy ? width : undefined,
        height: initial?.legacy ? height : undefined,
        groups: groups.map((g) => g.trim()),
        corrections: changes.filter((c) => parts.some((p) => p.key === c.key)),
        coverage: coverage ?? net,
        thicknesses: thickness
          .trim()
          .split(/[,;\s]+/)
          .map(Number),
        repeat: values,
      });
      created(result);
    } catch {
      fail(message);
    } finally {
      pending(false);
    }
  }
  return (
    <div
      className="ds-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="DXF"
    >
      <div className="ds-panel ds-import">
        <header className="ds-row">
          <h2>
            {initial
              ? t("Edit as a new design", "ახალ ორნამენტად შენახვა")
              : t("New design", "ახალი ორნამენტი")}
          </h2>
          <button onClick={close} aria-label="Close">
            <X size={17} />
          </button>
        </header>
        {initial?.filename && (
          <button
            disabled={busy}
            onClick={async () => {
              pending(true);
              try {
                const file = await readStudioDxf(initial.id);
                setInitial(undefined);
                await parse(file);
              } catch {
                fail(message);
                pending(false);
              }
            }}
          >
            {t(
              "Reopen original DXF to regroup pieces",
              "დეტალების დასაჯგუფებლად გახსენი საწყისი DXF",
            )}{" "}
            · {initial.filename}
          </button>
        )}
        {!initial && (
          <>
            <p>
              {t(
                "Export closed contours from Rhino or Grasshopper in millimetres. Use a separate layer for each stone group.",
                "Rhino-დან ან Grasshopper-იდან დახურული კონტურები მილიმეტრებში გაიტანე. ქვის თითოეული ჯგუფისთვის ცალკე ფენა გამოიყენე.",
              )}
            </p>
            <label className="ds-upload">
              {t("Upload a layered DXF · 5 MB", "ატვირთე ფენებიანი DXF · 5 მბ")}
              <input
                type="file"
                accept=".dxf"
                disabled={busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    await parse({
                      kind: "dxf",
                      text: await file.text(),
                      unit: "auto",
                      filename: file.name,
                    });
                }}
              />
            </label>
          </>
        )}
        {source?.kind === "dxf" && (
          <label>
            {t("Source units", "წყაროს ერთეული")}
            <select
              value={source.unit}
              disabled={busy}
              onChange={(e) =>
                parse({ ...source, unit: e.target.value as FileSource["unit"] })
              }
            >
              <option value="auto">DXF · {scan?.unit || "?"}</option>
              {["mm", "cm", "m", "in", "ft", "dm"].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
        )}
        {scan && <Warnings ka={ka} list={scan.issues} />}
        {(initial || scan) && (
          <>
            <div className="ds-fields">
              <label>
                {t("Name", "დასახელება")}
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label>
                {t("Category", "კატეგორია")}
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </label>
            </div>
            <label>
              {t("Description", "აღწერა")}
              <input
                value={description}
                onChange={(e) => describe(e.target.value)}
              />
            </label>
            {!!parts.length && (
              <>
                <div className="ds-tools">
                  <button
                    aria-pressed={!surface}
                    onClick={() => showSurface(false)}
                  >
                    {t("Tile", "ფილა")}
                  </button>
                  <button
                    disabled={!suggestion}
                    aria-pressed={surface}
                    onClick={() => showSurface(true)}
                  >
                    {t("Surface", "წყობა")}
                  </button>
                  {scan && (
                    <>
                      <button
                        onClick={() => {
                          let n = 0;
                          regroup(
                            groups.map((g) =>
                              g.trim()
                                ? "P" + String(++n).padStart(2, "0")
                                : "",
                            ),
                          );
                        }}
                      >
                        {t("Separate pieces", "დეტალების განცალკევება")}
                      </button>
                      <button onClick={() => regroup(groupNames(scan))}>
                        {t("Reset to layers", "ფენების დაბრუნება")}
                      </button>
                    </>
                  )}
                </div>
                <div className="ds-tools">
                  <button
                    aria-pressed={!selectedKey}
                    onClick={() => select(-1)}
                  >
                    {t("Whole tile", "მთელი ფილა")}
                  </button>
                  <label>
                    {t("Default stone", "საწყისი ქვა")} ·{" "}
                    {selectedKey || t("All groups", "ყველა ჯგუფი")}
                    <select
                      value={chosen ?? ""}
                      onChange={(e) => paint(e.target.value)}
                    >
                      {chosen === "mixed" && (
                        <option disabled value="mixed">
                          {t("Multiple stones", "რამდენიმე ქვა")}
                        </option>
                      )}
                      <option value="">{t("Automatic", "ავტომატური")}</option>
                      {catalog.stones.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="ds-swatches">
                    {catalog.stones.map((s, i) => (
                      <button
                        key={s.id}
                        type="button"
                        title={s.name}
                        aria-label={s.name}
                        aria-pressed={chosen === s.id}
                        onClick={() => paint(s.id)}
                        style={{ backgroundColor: tint(s.name, s.color, i) }}
                      />
                    ))}
                  </div>
                  <small>
                    {t(
                      "Click a piece to set its stone. Stone selection affects pricing.",
                      "დეტალის ქვის შესაცვლელად დააჭირე ნახაზს. ქვის არჩევა ფასზეც მოქმედებს.",
                    )}
                  </small>
                </div>
                <Mosaic
                  key={String(surface)}
                  ka={ka}
                  active={selected}
                  onSelect={select}
                  view={{
                    width: box[2],
                    height: box[3],
                    box,
                    repeat: parsed,
                    legacyImage: initial?.legacyImage,
                    installed: surface,
                    dimensions: true,
                    gap: true,
                    labels:
                      parts.length <= 16 &&
                      parts.every((p) => p.key.length <= 6),
                    grout,
                    parts: parts.map((p) => ({
                      ...p,
                      name: stones.get(defaults.get(p.key) ?? "")?.name ?? "",
                      color: stones.get(defaults.get(p.key) ?? "")?.color ?? "",
                      photo:
                        stones.get(defaults.get(p.key) ?? "")?.photo ?? null,
                      rotation: 0,
                      zoom: 1,
                    })),
                  }}
                />
                {suggestion && !parsed && (
                  <div className="ds-preview-note">
                    {suggestion.kind === "estimated"
                      ? t(
                          "Check the detected layout before saving.",
                          "შენახვამდე გადაამოწმე ამოცნობილი წყობა.",
                        )
                      : t(
                          "Preview uses a rectangular grid. Check spacing and orientation.",
                          "ესკიზი მართკუთხა ბადეზეა. გადაამოწმე დაშორება და მიმართულება.",
                        )}
                    <button
                      disabled={busy}
                      onClick={() => {
                        repeat(
                          suggestion.vectors
                            .map((n) => +n.toFixed(6))
                            .join(", "),
                        );
                        confirmReview(false);
                        showSurface(true);
                      }}
                    >
                      {suggestion.kind === "estimated"
                        ? t(
                            "Use detected repeat",
                            "ამოცნობილი წყობის გამოყენება",
                          )
                        : t(
                            "Use rectangular grid",
                            "მართკუთხა ბადის გამოყენება",
                          )}
                    </button>
                  </div>
                )}
                {parsed && (
                  <div className="ds-preview-note">
                    {t("Repeat area", "წყობის ფართობი")} ·{" "}
                    {
                      +(
                        Math.abs(
                          parsed[0] * parsed[3] - parsed[1] * parsed[2],
                        ) / 1e6
                      ).toFixed(8)
                    }{" "}
                    m²
                    <button
                      onClick={() => {
                        cover(
                          Math.abs(
                            parsed[0] * parsed[3] - parsed[1] * parsed[2],
                          ) / 1e6,
                        );
                        confirmReview(false);
                      }}
                    >
                      {t("Use for coverage", "დაფარვისთვის გამოყენება")}
                    </button>
                  </div>
                )}
              </>
            )}
            {scan && source?.kind === "dxf" && (
              <details open>
                <summary>
                  {t(
                    "Layer & piece mapping",
                    "ფენებისა და დეტალების დაჯგუფება",
                  )}{" "}
                  · {groups.filter(Boolean).length} / {groups.length}
                </summary>
                <p>
                  {t(
                    "Use the same name to merge. Give a piece a new name to split. A blank name excludes it.",
                    "ერთნაირი სახელი აერთიანებს ჯგუფებს. დეტალის გამოსაყოფად მიუთითე ახალი სახელი. ცარიელი სახელი გამორიცხავს დეტალს.",
                  )}
                </p>
                <div className="ds-scroll">
                  {scan.pieces.map((p, i) => (
                    <div
                      key={i}
                      className="ds-row"
                      data-active={
                        selected >= 0 && groups[i] === parts[selected]?.key
                      }
                    >
                      <small>
                        {i + 1} · {p.layer} · {+(p.area * 1e6).toFixed(2)} mm²
                      </small>
                      <input
                        aria-label={"Group " + (i + 1)}
                        disabled={p.issues.some((s) => s !== "overlap")}
                        value={groups[i]}
                        onChange={(e) => reassign(i, e.target.value)}
                      />
                      <button onClick={() => reassign(i, groups[i], true)}>
                        {t("Entire layer", "მთელი ფენა")}
                      </button>
                      <button onClick={() => reassign(i, "")}>×</button>
                      <Warnings ka={ka} list={p.issues} />
                    </div>
                  ))}
                </div>
              </details>
            )}
            <p>
              {t("Net stone", "წმინდა ქვა")} · {+net.toFixed(10)} m²
            </p>
            <div className="ds-fields">
              {initial?.legacy && (
                <>
                  <Num
                    name={t("Width · mm", "სიგანე · მმ")}
                    value={width}
                    set={setWidth}
                  />
                  <Num
                    name={t("Height · mm", "სიმაღლე · მმ")}
                    value={height}
                    set={setHeight}
                  />
                </>
              )}
              <Num
                name={t("Coverage per tile · m²", "დაფარვა ფილაზე · მ²")}
                value={coverage ?? net}
                set={cover}
              />
              <Num
                name={t("Grout · mm", "ნაკერი · მმ")}
                value={grout}
                set={(n) => {
                  gap(n);
                  confirmReview(false);
                }}
              />
              <label>
                {t("Supported thicknesses · mm", "დასაშვები სისქეები · მმ")}
                <input
                  value={thickness}
                  onChange={(e) => thick(e.target.value)}
                />
              </label>
              <label>
                {t(
                  "Repeat vectors · X₁ Y₁ X₂ Y₂ (mm, Y down)",
                  "გამეორება · X₁ Y₁ X₂ Y₂ (მმ, Y ქვემოთ)",
                )}
                <input
                  value={vectors}
                  placeholder="X₁, Y₁, X₂, Y₂"
                  onChange={(e) => {
                    repeat(e.target.value);
                    confirmReview(false);
                  }}
                />
                {vectors.trim() && !parsed && (
                  <small role="alert">
                    {t(
                      "Enter two non-parallel vectors (four numbers).",
                      "შეიყვანე ორი არაპარალელური ვექტორი (ოთხი რიცხვი).",
                    )}
                  </small>
                )}
              </label>
            </div>
            <details open={initial?.legacy}>
              <summary>
                {t("Verify component measurements", "კომპონენტების შემოწმება")}
              </summary>
              {adjusted.map((p) => (
                <div key={p.key}>
                  <b>
                    {p.key} · {+((100 * p.area) / net).toFixed(3)}%
                  </b>
                  <div className="ds-fields">
                    {(["area", "cut", "count", "pierces"] as const).map(
                      (key, i) => (
                        <Num
                          key={key}
                          name={
                            (ka
                              ? [
                                  "ფართობი · მ²",
                                  "ჭრა · მმ",
                                  "დეტალები",
                                  "გახვრეტები",
                                ]
                              : [
                                  "Area · m²",
                                  "Cut · mm",
                                  "Pieces",
                                  "Piercings",
                                ])[i]
                          }
                          value={p[key]}
                          set={(v) => {
                            const c = {
                              key: p.key,
                              count: p.count,
                              cut: p.cut,
                              area: p.area,
                              pierces: p.pierces,
                              [key]: v,
                            };
                            correct([
                              ...changes.filter((t) => t.key !== p.key),
                              c,
                            ]);
                          }}
                        />
                      ),
                    )}
                  </div>
                </div>
              ))}
            </details>
            {scan && hasConflict(scan, groups) && (
              <p className="ds-alert">
                {t(
                  "Exclude overlapping pieces or correct the source DXF.",
                  "გამორიცხე გადაფარული დეტალები ან გაასწორე DXF ფაილი.",
                )}
              </p>
            )}
            <label className="ds-check">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => confirmReview(e.target.checked)}
              />
              {t(
                "I verified the layout, dimensions, coverage and piece counts.",
                "გადავამოწმე წყობა, ზომები, დაფარვა და დეტალების რაოდენობა.",
              )}
            </label>
            <button
              className="ds-main"
              disabled={
                busy ||
                !checked ||
                !name.trim() ||
                !net ||
                (!!vectors.trim() && !parsed) ||
                (!!scan && (!scan.unit || hasConflict(scan, groups)))
              }
              onClick={save}
            >
              {t("Save new design", "ახალი ორნამენტის შენახვა")}
            </button>
          </>
        )}
        {error && (
          <p role="alert" className="ds-alert">
            {error}
          </p>
        )}
        {busy && <p>…</p>}
      </div>
    </div>
  );
}
