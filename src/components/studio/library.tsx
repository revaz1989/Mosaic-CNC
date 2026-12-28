"use client";

import { useState, type ReactNode } from "react";
import { FolderOpen, Plus, Trash2 } from "lucide-react";
import {
  builtInId,
  standard,
  type Catalog,
  type Design,
} from "@/lib/studio/model";
import { Mosaic, ViewControls, viewOf, type View } from "./preview";
import "./studio.css";

function patternView(d: Design): View {
  return {
    width: d.width,
    height: d.height,
    box: d.box,
    repeat: d.repeat,
    grout: d.grout,
    legacyImage: d.legacyImage,
    labels: true,
    installed: false,
    dimensions: true,
    gap: true,
    parts: d.parts.map((p) => ({
      key: p.key,
      paths: p.paths,
      center: p.center,
      name: "",
      color: "",
      photo: null,
      zoom: 1,
      rotation: 0,
    })),
  };
}

export function DesignLibrary({
  designs,
  active,
  ka,
  catalog,
  choose,
  compare,
  archive,
  children,
}: {
  designs: Design[];
  active: string;
  ka: boolean;
  catalog?: Catalog;
  choose: (design: Design) => void;
  compare?: (design: Design) => void;
  archive?: (d: Design) => void;
  children?: ReactNode;
}) {
  const t = (en: string, k: string) => (ka ? k : en);
  const [search, query] = useState("");
  const [category, filter] = useState("");
  const [onlyFiles, setOnlyFiles] = useState(false);
  const filtered = designs.filter(
    (d) =>
      (!category || d.category === category) &&
      (!onlyFiles || d.filename) &&
      [d.name, d.code, d.category, d.filename]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  return (
    <aside className="ds-panel ds-library">
      <h3>
        <FolderOpen size={16} />
        {t("Designs", "ორნამენტები")} · {designs.length}
      </h3>
      {!active && (
        <button
          aria-pressed={onlyFiles}
          onClick={() => setOnlyFiles(!onlyFiles)}
        >
          {t("DXF uploads", "ატვირთული DXF")} ·{" "}
          {designs.filter((d) => d.filename).length}
        </button>
      )}
      <input
        type="search"
        value={search}
        aria-label={t("Search name or code", "სახელი ან კოდი")}
        placeholder={t("Name, file or code", "სახელი, ფაილი ან კოდი")}
        onChange={(e) => query(e.target.value)}
      />
      <select
        aria-label={t("Category", "კატეგორია")}
        value={category}
        onChange={(e) => filter(e.target.value)}
      >
        <option value="">{t("All categories", "ყველა კატეგორია")}</option>
        {[...new Set(designs.map((d) => d.category))].map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      <div className="ds-list">
        {filtered.map((d) => (
          <div key={d.id} className="ds-card" data-active={d.id === active}>
            <button onClick={() => choose(d)} aria-pressed={d.id === active}>
              <Mosaic
                mini
                view={
                  catalog
                    ? viewOf(d, standard(d, catalog), catalog)
                    : patternView(d)
                }
                ka={ka}
              />
              <span>
                <b>{d.name}</b>
                <small>
                  {d.code} {d.legacy ? "· " + t("Review", "შემოწმება") : ""}
                </small>
                {!active && d.filename && <small>{d.filename}</small>}
                {!active && (
                  <small>
                    {d.parts.reduce((s, p) => s + p.count, 0)}{" "}
                    {t("pieces", "დეტალი")} · {d.parts.length}{" "}
                    {t(d.parts.length === 1 ? "group" : "groups", "ჯგუფი")}
                  </small>
                )}
              </span>
            </button>
            {(d.filename || d.id === builtInId) && archive && (
              <button
                className="ds-archive"
                aria-label={
                  t("Remove from library", "ბიბლიოთეკიდან ამოღება") +
                  " " +
                  d.code
                }
                title={t(
                  "Remove from library and keep in archive",
                  "ბიბლიოთეკიდან ამოღება და არქივში შენახვა",
                )}
                onClick={() => archive(d)}
              >
                <Trash2 size={16} />
              </button>
            )}
            {compare && (
              <button
                onClick={() => compare(d)}
                title={t("Add to compare", "შედარებაში დამატება")}
                aria-label={t("Compare", "შედარება") + " " + d.name}
              >
                <Plus size={15} />
              </button>
            )}
          </div>
        ))}
        {!filtered.length && <small>{t("No results", "ვერ მოიძებნა")}</small>}
      </div>
      {children}
    </aside>
  );
}

// Operators use the same library, without loading prices, clients or private drafts.
export function PatternLibrary({
  designs,
  ka,
}: {
  designs: Design[];
  ka: boolean;
}) {
  if (!designs.length)
    return (
      <div className="ds">
        <section className="ds-panel">
          {ka ? "ბიბლიოთეკა ცარიელია" : "The library is empty"}
        </section>
      </div>
    );
  return <AvailablePatterns designs={designs} ka={ka} />;
}
function AvailablePatterns({
  designs,
  ka,
}: {
  designs: Design[];
  ka: boolean;
}) {
  const [design, select] = useState(designs[0]);
  const [view, change] = useState(() => patternView(design));
  const t = (en: string, k: string) => (ka ? k : en);
  const total = (key: "area" | "cut" | "count") =>
    design.parts.reduce((sum, part) => sum + part[key], 0);
  return (
    <div className="ds">
      <header className="ds-head">
        <h1>{t("Design library", "ორნამენტების კატალოგი")}</h1>
      </header>
      <div className="ds-body">
        <DesignLibrary
          designs={designs}
          active={design.id}
          ka={ka}
          choose={(d) => {
            select(d);
            change(patternView(d));
          }}
        />
        <section className="ds-panel ds-picture">
          <small>
            {design.code} · v{design.version} · {design.category}
          </small>
          <h2>{design.name}</h2>
          <ViewControls
            v={view}
            change={(patch) => change({ ...view, ...patch })}
            ka={ka}
          />
          <Mosaic
            key={design.id + String(view.installed)}
            view={view}
            ka={ka}
          />
          <small>
            {t(
              "Illustrative colours. Check the approved job for stone assignments.",
              "ფერები პირობითია. ქვის განაწილება დამტკიცებულ დავალებაში გადაამოწმე.",
            )}
          </small>
          {design.description && <p>{design.description}</p>}
          <p>
            {t("Supported thicknesses", "დასაშვები სისქეები")} ·{" "}
            {design.thicknesses.join(", ")} mm
          </p>
          {design.legacy && (
            <p className="ds-alert">
              {t(
                "Legacy measurements require review.",
                "ძველი მონაცემები გადამოწმებას საჭიროებს.",
              )}
            </p>
          )}
          <table>
            <thead>
              <tr>
                <th>{t("Group", "ჯგუფი")}</th>
                <th>{t("Pieces", "დეტალები")}</th>
                <th>{t("Stone", "ქვა")} · m²</th>
                <th>{t("Cut", "ჭრა")} · mm</th>
              </tr>
            </thead>
            <tbody>
              {design.parts.map((p, i) => (
                <tr key={i}>
                  <td>{p.key}</td>
                  <td>{p.count || "—"}</td>
                  <td>{p.area.toFixed(6)}</td>
                  <td>{p.cut ? p.cut.toFixed(2) : "—"}</td>
                </tr>
              ))}
              <tr>
                <td>{t("Total", "სულ")}</td>
                <td>{total("count") || "—"}</td>
                <td>{total("area").toFixed(6)}</td>
                <td>{total("cut") ? total("cut").toFixed(2) : "—"}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
