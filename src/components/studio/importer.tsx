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
} from "@/lib/studio/model";
import { inspectStudio, importStudio } from "@/server/actions/studio";
import { Num, Warnings } from "./controls";
import {
  DesignCanvas,
  type DesignMeasure,
} from "@/components/costing/design-canvas";
import { Mosaic } from "./preview";
type FileSource = Extract<Source, { kind: "dxf" }>;
type Manual = Extract<Source, { kind: "manual" }>;
function totals(parts: Component[]) {
  return parts.reduce((a, b) => a + b.area, 0);
}
export function Importer({
  initial,
  ka,
  close,
  created,
}: {
  initial?: Design;
  ka: boolean;
  close: () => void;
  created: (d: Design) => void;
}) {
  const t = (en: string, k: string) => (ka ? k : en);
  const [width, setWidth] = useState(initial?.width ?? 0),
    [height, setHeight] = useState(initial?.height ?? 0);
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(initial?.category ?? "Mosaic");
  const [description, describe] = useState(initial?.description ?? "");
  const [source, setSource] = useState<Source | undefined>(
    initial ? { kind: "copy", id: initial.id } : undefined,
  );
  const [manual, setManual] = useState<Manual>({
    kind: "manual",
    width: 0,
    height: 0,
    area: 0,
    cut: 0,
    count: 1,
    pierces: 1,
  });
  const [drawing, draw] = useState<DesignMeasure>();
  const [scan, setScan] = useState<Scan>();
  const [groups, assign] = useState<string[]>([]);
  const [selected, select] = useState(-1);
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
  const net = totals(adjusted);
  const box =
    initial?.box ??
    (parts.length ? boxOf(parts) : ([0, 0, 1, 1] as Design["box"]));
  const message = t(
    "Check units, groups, dimensions and contours. Use a layered DXF under 5 MB.",
    "შეამოწმე ერთეულები, ჯგუფები, ზომები და კონტურები. გამოიყენე 5 მბ-ზე მცირე ფენებიანი DXF.",
  );
  async function parse(s: Manual | FileSource) {
    pending(true);
    fail("");
    confirmReview(false);
    setSource(s);
    setScan(undefined);
    correct([]);
    cover(undefined);
    select(-1);
    repeat("");
    try {
      if (s.kind === "dxf" && new Blob([s.text]).size > 5000000)
        throw Error("size");
      const data = await inspectStudio(s);
      const g = groupNames(data);
      setScan(data);
      assign(g);
      const parts = assemble(data.pieces, g);
      if (isChevron(parts)) repeat(reference().repeat!.join(", "));
      if (s.kind === "dxf") setName(s.filename.replace(/\.dxf$/i, ""));
      if (s.kind === "manual")
        correct([
          {
            key: "A",
            area: s.area,
            cut: s.cut,
            count: s.count,
            pierces: s.pierces,
          },
        ]);
    } catch {
      fail(message);
    } finally {
      pending(false);
    }
  }
  function reassign(index: number, key: string, layer = false) {
    if (!scan) return;
    assign(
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
    confirmReview(false);
    correct([]);
    cover(undefined);
    repeat("");
  }
  async function save() {
    if (!source || !checked) return;
    const values = vectors.trim()
      ? vectors.split(/[,;\s]+/).map(Number)
      : undefined;
    pending(true);
    fail("");
    try {
      const result = await importStudio(source, {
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
        {!initial && (
          <>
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
            <details>
              <summary>
                {t(
                  "Draw or enter verified measurements",
                  "ხატვა ან შემოწმებული ზომების შეტანა",
                )}
              </summary>
              <DesignCanvas onMeasure={draw} />
              <button
                disabled={busy || !drawing?.pieceCount}
                onClick={() =>
                  drawing &&
                  parse({
                    kind: "dxf",
                    text: drawing.dxf,
                    unit: "mm",
                    filename: "Sketch.dxf",
                  })
                }
              >
                {t("Use sketch", "ნახატის გამოყენება")}
              </button>
              <div className="ds-fields">
                {(
                  [
                    "width",
                    "height",
                    "area",
                    "cut",
                    "count",
                    "pierces",
                  ] as const
                ).map((k, i) => (
                  <Num
                    key={k}
                    name={
                      (ka
                        ? [
                            "სიგანე · mm",
                            "სიმაღლე · mm",
                            "ქვა · m²",
                            "ჭრა · mm",
                            "დეტალები",
                            "გახვრეტები",
                          ]
                        : [
                            "Width · mm",
                            "Height · mm",
                            "Stone · m²",
                            "Cut · mm",
                            "Pieces",
                            "Piercings",
                          ])[i]
                    }
                    value={manual[k]}
                    set={(v) => setManual({ ...manual, [k]: v })}
                  />
                ))}
              </div>
              <button disabled={busy} onClick={() => parse(manual)}>
                {t("Review measurements", "ზომების შემოწმება")}
              </button>
            </details>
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
              <Mosaic
                ka={ka}
                active={selected}
                onSelect={select}
                view={{
                  width: box[2],
                  height: box[3],
                  box,
                  repeat: undefined,
                  legacyImage: initial?.legacyImage,
                  installed: false,
                  dimensions: true,
                  gap: true,
                  labels: true,
                  grout,
                  parts: parts.map((p) => ({
                    ...p,
                    name: "",
                    color: "",
                    photo: null,
                    rotation: 0,
                    zoom: 1,
                  })),
                }}
              />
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
                set={gap}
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
                  onChange={(e) => repeat(e.target.value)}
                />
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
