"use client";
import { useState } from "react";
import { Mosaic, ViewControls, type View } from "./preview";
import { formatCurrency } from "@/lib/format";
import type { PublicOption } from "@/lib/studio/price";
import "./studio.css";
export function Presentation({
  options,
  base,
  ka,
}: {
  options: PublicOption[];
  base: number;
  ka: boolean;
}) {
  const [views, setViews] = useState<View[]>(options);
  const [focus, setFocus] = useState<number[]>([]);
  const fmt = (v: number) =>
    formatCurrency(String(v), options[0].currency, ka ? "ka" : "en");
  function csv() {
    const cell = (s: string | number) =>
      '"' +
      String(s)
        .replace(/^\s*[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const rows = [
      [
        ka ? "ორნამენტი" : "Design",
        ka ? "მასალები" : "Materials",
        "mm",
        ka ? "მოთხოვნა m²" : "Requested m²",
        ka ? "მიწოდება m²" : "Supplied m²",
        ka ? "რაოდენობა" : "Qty",
        ka ? "ფილა" : "Tile",
        "/ m²",
        ka ? "სულ" : "Total",
        "Δ",
        ka ? "ვალუტა" : "Currency",
      ],
      ...options.map((o) => [
        o.title,
        o.parts.map((p) => p.name).join(" / "),
        o.mm,
        o.requested,
        o.actual,
        o.quantity,
        o.tile,
        o.square,
        o.total,
        +(o.total - options[base].total).toFixed(2),
        o.currency,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        ["\uFEFF", rows.map((r) => r.map(cell).join(",")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.download = "Pietra-Dura.csv";
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <main className="ds ds-show">
      <header className="ds-head">
        <h1>Pietra Dura</h1>
        <div className="ds-tools no-print">
          <button onClick={csv}>CSV</button>
          <button className="ds-main" onClick={() => window.print()}>
            {ka ? "ბეჭდვა / PDF" : "Print / PDF"}
          </button>
        </div>
      </header>
      <div className="ds-comparison">
        {options.map((o, i) => (
          <section key={i} className="ds-panel">
            <small>
              {o.code} · {o.name}
            </small>
            <h2>{o.title}</h2>
            <div className="no-print">
              <ViewControls
                ka={ka}
                v={views[i]}
                change={(update) =>
                  setViews((old) =>
                    old.map((v, j) => (j === i ? { ...v, ...update } : v)),
                  )
                }
              />
            </div>
            <Mosaic
              view={views[i]}
              ka={ka}
              active={focus[i]}
              onSelect={(j) =>
                setFocus((old) => options.map((_, k) => (k === i ? j : old[k])))
              }
            />
            <p>
              {+o.width.toFixed(2)} × {+o.height.toFixed(2)} × {o.mm} mm
            </p>
            {o.parts.map((p, j) => (
              <p key={j} style={{ fontWeight: focus[i] === j ? 700 : 400 }}>
                {p.key} · {p.name}
              </p>
            ))}
            <hr />
            <p>
              {ka ? "მოთხოვნა" : "Requested"} {+o.requested.toFixed(5)} m² ·{" "}
              {o.quantity} {ka ? "ფილა" : o.quantity === 1 ? "tile" : "tiles"} ·{" "}
              {o.actual.toFixed(4)} m²
            </p>
            <p>
              {fmt(o.tile)} / {ka ? "ფილა" : "tile"} · {fmt(o.square)} / m²
            </p>
            <h2>{fmt(o.total)}</h2>
            {i !== base && (
              <p>
                Δ {fmt(o.total - options[base].total)} (
                {((o.total / options[base].total - 1) * 100).toFixed(1)}%)
              </p>
            )}
          </section>
        ))}
      </div>
    </main>
  );
}
