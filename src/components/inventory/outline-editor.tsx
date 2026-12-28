"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { exclusions, readOutline } from "@/lib/studio/remnant-outline";
import { areaOf } from "@/lib/studio/lattice";
import type { Point } from "@/lib/studio/model";
import { confirmOutlineAction } from "@/server/actions/inventory";
import { Button } from "@/components/ui/button";
export function OutlineEditor({
  id,
  version,
  w,
  h,
  area,
  ka,
  replace,
}: {
  id: string;
  version: number;
  w: number;
  h: number;
  area: number;
  ka: boolean;
  replace: boolean;
}) {
  const t = (en: string, ge: string) => (ka ? ge : en);
  const [points, set] = useState<Point[]>([]),
    [x, X] = useState(""),
    [y, Y] = useState(""),
    [checked, check] = useState(false),
    [error, report] = useState(""),
    [busy, start] = useTransition();
  const router = useRouter();
  const net = areaOf(points) / 1e6;
  let valid = false;
  try {
    exclusions(points, w, h, area);
    valid = true;
  } catch {}
  function edit(next: Point[]) {
    set(next);
    check(false);
    report("");
  }
  function add(a: number, b: number) {
    if (!(a >= 0 && b >= 0 && a <= w && b <= h) || points.length >= 512)
      return report(
        t(
          "Check coordinates and point limit.",
          "შეამოწმეთ კოორდინატები და წერტილების ლიმიტი.",
        ),
      );
    edit([...points, [a, b]]);
    X("");
    Y("");
  }
  return (
    <details className="rounded-2xl border bg-white p-5 text-sm">
      <summary className="cursor-pointer font-semibold">
        {t(
          "Remnant outline · Draw or import DXF",
          "ნარჩენის კონტური · დახაზვა ან DXF-ის ატვირთვა",
        )}
      </summary>
      <fieldset disabled={busy} className="mt-4 grid min-w-0 gap-4">
        <p>
          {t(
            "Mark the usable perimeter in order. The last point closes automatically. Origin at top left, in mm. Or import one closed DXF contour in mm, aligned to the top left. No internal holes. Max 512 vertices.",
            "მონიშნეთ გამოსაყენებელი ნაწილის საზღვარი თანმიმდევრობით. კონტური ავტომატურად იკეტება. საწყისი წერტილი ზედა მარცხენა კუთხეა. ან ატვირთეთ ერთი დახურული DXF კონტური მმ-ში, შიდა ჭრილების გარეშე. ნახაზი ზედა მარცხენა კუთხეს მიებმება. მაქსიმუმ 512 წერტილი.",
          )}
        </p>
        <input
          type="file"
          aria-label="DXF"
          accept=".dxf"
          className="w-full rounded-lg border p-3"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            edit([]);
            start(async () => {
              try {
                if (
                  file.size > 5 * 1024 * 1024 ||
                  !file.name.toLowerCase().endsWith(".dxf")
                )
                  throw Error();
                edit(await readOutline(await file.text()));
              } catch {
                report(
                  t(
                    "Use one closed DXF contour up to 5 MB.",
                    "ატვირთეთ ერთი დახურული DXF კონტური, მაქსიმუმ 5 მბ.",
                  ),
                );
              }
            });
          }}
        />
        <div className="flex flex-wrap justify-between gap-2">
          <b>
            {w} × {h} mm · {points.length}/512
          </b>
          <b className={valid ? "text-green-800" : "text-amber-800"}>
            {t("Drawn", "ნახაზი")} {net.toFixed(6)} m² / {t("Stock", "ნაშთი")}{" "}
            {area.toFixed(4)} m²
          </b>
        </div>
        <svg
          className="mx-auto max-h-96 w-full cursor-crosshair"
          style={{ aspectRatio: w / h }}
          viewBox={`0 0 ${w} ${h}`}
          onClick={(e) => {
            if (busy) return;
            const m = e.currentTarget.getScreenCTM();
            if (!m) return;
            const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              m.inverse(),
            );
            add(Math.round(q.x), Math.round(q.y));
          }}
        >
          <defs>
            <pattern
              id="outline-grid"
              width="50"
              height="50"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M50 0H0V50"
                stroke="#b5b8a9"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </pattern>
          </defs>
          <rect width={w} height={h} fill="#f1efe6" />
          <rect
            width={w}
            height={h}
            fill="url(#outline-grid)"
            stroke="#647048"
          />
          <polygon
            points={points.map((p) => p.join(",")).join(" ")}
            fill="#587347"
            fillOpacity=".65"
            stroke="#254638"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
          {points.map(([a, b], i) => (
            <circle
              key={i}
              cx={a}
              cy={b}
              r={Math.max(w, h) / 160}
              fill="#19372e"
            >
              <title>
                {a}, {b}
              </title>
            </circle>
          ))}
        </svg>
        <div className="flex flex-wrap items-center gap-2">
          <label>
            X{" "}
            <input
              className="w-24 rounded border p-2"
              type="number"
              step="any"
              value={x}
              onChange={(e) => X(e.target.value)}
            />
          </label>
          <label>
            Y{" "}
            <input
              className="w-24 rounded border p-2"
              type="number"
              step="any"
              value={y}
              onChange={(e) => Y(e.target.value)}
            />
          </label>
          <Button disabled={!x || !y} onClick={() => add(+x, +y)}>
            {t("Add point", "დამატება")}
          </Button>
          <Button variant="outline" onClick={() => edit(points.slice(0, -1))}>
            {t("Undo", "უკან")}
          </Button>
          <Button variant="outline" onClick={() => edit([])}>
            {t("Clear", "გასუფთავება")}
          </Button>
        </div>
        {points.length >= 3 && !valid && (
          <p role="alert">
            {t(
              "Check bounds, intersecting edges and area. Match stock within 50 mm².",
              "შეამოწმეთ საზღვრები, გადაკვეთები და ფართობი. დასაშვები სხვაობა 50 მმ²-ია.",
            )}
          </p>
        )}
        <label>
          <input
            type="checkbox"
            disabled={!valid}
            checked={checked}
            onChange={(e) => check(e.target.checked)}
          />{" "}
          {t(
            "I verified scale, orientation and all usable edges against the physical remnant.",
            "რეალურ ნარჩენთან გადავამოწმე მასშტაბი, მიმართულება და გამოსაყენებელი საზღვრები.",
          )}
        </label>
        {error && <p role="alert">{error}</p>}
        <Button
          disabled={!checked || !valid || busy}
          onClick={() =>
            start(async () => {
              try {
                if (await confirmOutlineAction(id, version, points)) {
                  router.refresh();
                  return;
                }
              } catch {}
              report(
                t(
                  "Could not save. Refresh and check reservation and stock.",
                  "ვერ შეინახა. განაახლეთ გვერდი და შეამოწმეთ ჯავშანი და ნაშთი.",
                ),
              );
            })
          }
        >
          {replace
            ? t("Replace verified outline", "დადასტურებული კონტურის შეცვლა")
            : t("Confirm outline", "კონტურის დადასტურება")}
        </Button>
      </fieldset>
    </details>
  );
}
