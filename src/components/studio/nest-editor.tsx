"use client";
import { useRef, useState } from "react";
import { move, type Plan } from "@/lib/studio/placement";
import type { PointerEvent } from "react";
function point(e: PointerEvent<SVGSVGElement>) {
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(
    e.currentTarget.getScreenCTM()!.inverse(),
  );
}
export function NestEditor({
  plan,
  update,
  gap,
  rotate,
  ka,
}: {
  plan: Plan;
  update: (p: Plan) => void;
  gap: number;
  rotate: boolean;
  ka: boolean;
}) {
  const t = (a: string, b: string) => (ka ? b : a);
  const [index, select] = useState(0),
    [blocked, warn] = useState(false);
  const [delta, shift] = useState([0, 0]);
  const origin = useRef<DOMPoint | null>(null);
  const [history, save] = useState<Plan[]>([]);
  const [step, setStep] = useState("1");
  function apply(x: number, y: number, turn = false) {
    const next = move(plan, index, x, y, turn, gap);
    warn(!next);
    if (next) {
      save((h) => [...h.slice(-19), plan]);
      update(next);
    }
  }
  return (
    <>
      <p>
        {t(
          "Manual • Drag a piece or select it and use the arrows.",
          "ხელით • გადაათრიე დეტალი ან მონიშნე და ისრებით გადააადგილე.",
        )}
      </p>
      <svg
        viewBox={`0 0 ${plan.width} ${plan.height}`}
        style={{ width: "100%", maxHeight: 420, touchAction: "none" }}
        onPointerDown={(e) => {
          const id = (e.target as SVGElement).getAttribute("data-piece");
          if (id === null || origin.current) return;
          select(Number(id));
          origin.current = point(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          warn(false);
        }}
        onPointerMove={(e) => {
          if (origin.current) {
            const p = point(e);
            shift([p.x - origin.current.x, p.y - origin.current.y]);
          }
        }}
        onPointerCancel={() => {
          origin.current = null;
          shift([0, 0]);
        }}
        onPointerUp={(e) => {
          if (!origin.current) return;
          const p = point(e);
          const x = p.x - origin.current.x,
            y = p.y - origin.current.y;
          origin.current = null;
          shift([0, 0]);
          if (x || y) apply(x, y);
        }}
      >
        <rect width={plan.width} height={plan.height} fill="#e2dbcd" />
        {plan.holes.map((ring, i) => (
          <polygon
            key={"cut" + i}
            fill="#fff"
            stroke="#a7907a"
            vectorEffect="non-scaling-stroke"
            strokeWidth={0.7}
            points={ring.map((p) => p.join(",")).join(" ")}
          />
        ))}
        {plan.placed.map((r, i) => (
          <polygon
            key={i}
            data-piece={i}
            style={{ cursor: "grab" }}
            transform={
              i === index ? "translate(" + delta.join(" ") + ")" : undefined
            }
            points={r.map((p) => p.join(",")).join(" ")}
            fill={i === index ? "#5988aa" : "#38695f"}
            stroke="#fff"
            vectorEffect="non-scaling-stroke"
            strokeWidth=".6"
          />
        ))}
      </svg>
      {!!plan.placed.length && (
        <div className="ds-tools">
          <label>
            {t("Step", "ბიჯი")} mm
            <input
              type="number"
              min="0.01"
              step="any"
              style={{ width: 76 }}
              value={step}
              onChange={(e) => setStep(e.target.value)}
            />
          </label>
          {["←", "↑", "→", "↓"].map((label, i) => (
            <button
              type="button"
              key={label}
              disabled={!(+step > 0)}
              onClick={() =>
                apply([-1, 0, 1, 0][i] * +step, [0, -1, 0, 1][i] * +step)
              }
            >
              {label}
            </button>
          ))}
          {rotate && (
            <button type="button" onClick={() => apply(0, 0, true)}>
              ↻ 90°
            </button>
          )}
          <button
            type="button"
            disabled={!history.length}
            onClick={() => {
              update(history.at(-1)!);
              save(history.slice(0, -1));
              warn(false);
            }}
          >
            {t("Undo", "უკან")}
          </button>
        </div>
      )}
      {blocked && (
        <p role="alert">
          {t(
            "Outside the slab or too close to another piece.",
            "დეტალი ფილის საზღვარს სცდება ან სხვა დეტალთან ზედმეტად ახლოსაა.",
          )}
        </p>
      )}
    </>
  );
}
