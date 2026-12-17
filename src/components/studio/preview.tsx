"use client";
import { memo, useId, useRef, useState } from "react";
import { Minus, Plus, Scan, Layers, Grid2X2, Tags, Ruler } from "lucide-react";
import type { Design, Config, Catalog } from "@/lib/studio/model";
import { stoneInfo, type PublicOption } from "@/lib/studio/price";

export type View = Pick<
  PublicOption,
  | "parts"
  | "box"
  | "repeat"
  | "grout"
  | "width"
  | "height"
  | "installed"
  | "gap"
  | "dimensions"
  | "labels"
> & { legacyImage?: string };
export function viewOf(d: Design, c: Config, cat: Catalog): View {
  return {
    box: d.box,
    repeat: d.repeat,
    grout: d.grout,
    width: d.width * c.scale,
    height: d.height * c.scale,
    legacyImage: d.legacyImage,
    installed: c.installed,
    gap: c.gap,
    dimensions: c.dimensions,
    labels: c.labels,
    parts: d.parts.map((p, i) => {
      const a = c.items[i],
        s = cat.stones.find((t) => t.id === a?.id);
      return {
        key: p.key,
        paths: p.paths,
        center: p.center,
        name: s?.name ?? "",
        color: s?.color ?? "",
        photo: stoneInfo(s, c.mm, a?.remnant).photo,
        rotation: a?.rotation ?? 0,
        zoom: a?.zoom ?? 1,
      };
    }),
  };
}
const palette = [
  "#977158",
  "#30333a",
  "#efebe2",
  "#718574",
  "#b38374",
  "#576578",
  "#cfb997",
];
export function tint(name: string, color: string, i: number) {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  const k = (name + " " + color).toLowerCase();
  if (/nero|black|შავი|marquina/.test(k)) return "#272729";
  if (/white|carrara|თეთრი|calacatta/.test(k)) return "#eeeae4";
  if (/emperador|brown|ყავისფერი/.test(k)) return "#80604e";
  if (/travert|beige|cream/.test(k)) return "#d8bf9c";
  if (/green|verde|მწვანე/.test(k)) return "#446458";
  if (/grey|gray|ნაცრისფერი/.test(k)) return "#848889";
  return palette[
    name
      ? Array.from(name).reduce(
          (x, c) => (x * 31 + c.charCodeAt(0)) % palette.length,
          1,
        )
      : i % palette.length
  ];
}
const Vein = memo(function Vein({
  id,
  fill,
  photo,
  size,
  rotate,
}: {
  id: string;
  fill: string;
  photo: string | null;
  size: number;
  rotate: number;
}) {
  return (
    <pattern
      id={id}
      patternUnits="userSpaceOnUse"
      patternTransform={"rotate(" + rotate + ")"}
      width={size}
      height={size}
      viewBox="0 0 120 120"
    >
      <rect width="120" height="120" fill={fill} />
      <g stroke="none" filter={"url(#" + id + "-grain)"}>
        <path
          fill="#fff"
          opacity=".14"
          d="M-12 92L30 58 49 60 96 18 132 2V-10H-10Z"
        />
        <path
          fill="#412b22"
          opacity=".1"
          d="M-12 110L32 64 49 69 96 21 132 9 132 43 59 105Z"
        />
        <g fill="none" stroke="#fff" strokeWidth=".68" opacity=".69">
          <path d="M-8 85L26 58 39 56 52 60 69 41 74 41 97 20 129 3M10 123L24 94 38 79 39 56M-3 32L20 21 38 20 64 -7" />
          <path
            opacity=".48"
            strokeWidth=".32"
            d="M38 79L58 72 68 59 86 57 117 32 124 33M99 20L101 34 94 63 67 85 55 124M0 88L27 60 38 59M37 54L53 41 64 41 70 36"
          />
        </g>
      </g>
      {photo && (
        <image
          href={"/api/v1/slabs/" + encodeURIComponent(photo) + "/image"}
          width="120"
          height="120"
          preserveAspectRatio="xMidYMid slice"
        />
      )}
    </pattern>
  );
});
export const Mosaic = memo(function Mosaic({
  view: v,
  active = -1,
  onSelect,
  mini = false,
  ka = false,
}: {
  view: View;
  active?: number;
  onSelect?: (index: number) => void;
  mini?: boolean;
  ka?: boolean;
}) {
  const uid = "stone" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const start = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const [zoom, setZoom] = useState(1),
    [pan, setPan] = useState([0, 0]);
  const [x, y, w, h] = v.box;
  const repeat = v.installed && v.repeat && !mini ? v.repeat : null;
  const span = Math.max(w, h, 1);
  const factor = (repeat ? 2.55 : 1.19) / zoom;
  const offsets: number[][] = [[0, 0]];
  if (repeat) {
    const [a, b, c, d] = repeat;
    for (let i = -5; i <= 5; i++)
      for (let j = -5; j <= 5; j++) {
        const dx = a * i + c * j,
          dy = b * i + d * j;
        if ((i || j) && Math.abs(dx) < span * 3.5 && Math.abs(dy) < span * 3.5)
          offsets.push([dx, dy]);
      }
  }
  const vector = v.parts.some((p) => p.paths.length > 0);
  if (!vector && !v.legacyImage)
    return (
      <div className="ds-empty">{ka ? "ვექტორი არ არის" : "No vector"}</div>
    );
  const scale = span / 300;
  const pad = repeat ? span * 1.5 : 0;
  const dim = ka ? "ზომა" : "Size";
  return (
    <div className={mini ? "ds-mini" : "ds-canvas"}>
      <svg
        ref={svg}
        role="img"
        aria-label={ka ? "მოზაიკა" : "Mosaic"}
        viewBox={[
          x + w / 2 - (span * factor) / 2 - pan[0],
          y + h / 2 - (span * factor) / 2 - pan[1],
          span * factor,
          span * factor,
        ].join(" ")}
        style={{
          touchAction: mini ? "auto" : "none",
          width: "100%",
          height: "100%",
        }}
        onPointerDown={(e) => {
          if (!mini)
            start.current = {
              x: e.clientX,
              y: e.clientY,
              left: pan[0],
              top: pan[1],
            };
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s || !e.buttons) return;
          const rect = svg.current!.getBoundingClientRect(),
            ratio = (span * factor) / Math.min(rect.width, rect.height);
          setPan([
            s.left + (e.clientX - s.x) * ratio,
            s.top + (e.clientY - s.y) * ratio,
          ]);
        }}
        onPointerUp={() => {
          start.current = null;
        }}
        onPointerLeave={() => {
          start.current = null;
        }}
      >
        {vector ? (
          <>
            <defs>
              {v.parts.map((p, i) => {
                const id = uid + i;
                return (
                  <g key={id}>
                    {!mini && (
                      <filter
                        id={id + "-grain"}
                        x="-12%"
                        y="-12%"
                        width="124%"
                        height="124%"
                        colorInterpolationFilters="sRGB"
                      >
                        <feTurbulence
                          type="fractalNoise"
                          baseFrequency=".064 .11"
                          numOctaves="4"
                          seed={i + 4}
                          result="noise"
                        />
                        <feDisplacementMap
                          in="SourceGraphic"
                          in2="noise"
                          scale="17"
                          xChannelSelector="R"
                          yChannelSelector="B"
                        />
                      </filter>
                    )}
                    <Vein
                      id={id}
                      size={span * p.zoom}
                      fill={tint(p.name, p.color, i)}
                      photo={mini ? null : p.photo}
                      rotate={p.rotation}
                    />
                    <g
                      id={id + "-shape"}
                      fill={"url(#" + id + ")"}
                      fillRule="evenodd"
                      stroke={i === active && !mini ? "#d6a553" : "#ebe6db"}
                      strokeLinejoin="round"
                      strokeWidth={Math.max(
                        i === active && !mini ? 2 * scale : 0.15 * scale,
                        v.gap && !mini ? v.grout || 0.9 * scale : 0,
                      )}
                    >
                      {p.paths.map((d, j) => (
                        <path key={j} d={d} />
                      ))}
                    </g>
                  </g>
                );
              })}
            </defs>
            {offsets.map(([dx, dy], offset) => (
              <g key={offset} transform={"translate(" + dx + " " + dy + ")"}>
                {v.parts.map((p, i) => (
                  <use
                    key={i}
                    href={"#" + uid + i + "-shape"}
                    onClick={() => onSelect?.(i)}
                    style={{ cursor: onSelect ? "pointer" : "inherit" }}
                  >
                    <title>{p.key + " · " + p.name}</title>
                  </use>
                ))}
              </g>
            ))}
            {v.labels &&
              !mini &&
              v.parts.map((p, i) => (
                <g
                  key={i}
                  transform={
                    "translate(" + p.center.join(" ") + ") scale(" + scale + ")"
                  }
                  onClick={() => onSelect?.(i)}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x={-Math.max(11, p.key.length * 3.6)}
                    y="-10"
                    rx="10"
                    width={Math.max(22, p.key.length * 7.2)}
                    height="20"
                    fill={i === active ? "#a16128" : "#182c2b"}
                    stroke="#faf8ef"
                    strokeWidth="1"
                  />
                  <text
                    textAnchor="middle"
                    y="3.6"
                    fontSize="10.5"
                    fontWeight="600"
                    fill="white"
                  >
                    {p.key}
                  </text>
                </g>
              ))}
          </>
        ) : (
          <image
            x={x}
            y={y}
            width={w || 1}
            height={h || 1}
            href={
              "data:image/svg+xml;charset=utf-8," +
              encodeURIComponent(v.legacyImage ?? "")
            }
          />
        )}
      </svg>
      {!mini && (
        <>
          <div className="ds-zoom">
            <button
              type="button"
              aria-label="−"
              onClick={() => setZoom((z) => Math.max(0.5, z / 1.25))}
            >
              <Minus size={15} />
            </button>
            <button
              type="button"
              aria-label={ka ? "ჩატევა" : "Fit"}
              onClick={() => {
                setZoom(1);
                setPan([0, 0]);
              }}
            >
              <Scan size={15} />
            </button>
            <button
              type="button"
              aria-label="+"
              onClick={() => setZoom((z) => Math.min(6, z * 1.25))}
            >
              <Plus size={15} />
            </button>
          </div>
          {v.dimensions && !pad && (
            <span aria-label={dim} className="ds-dim">
              {+v.width.toFixed(2)} × {+v.height.toFixed(2)} mm
            </span>
          )}
        </>
      )}
    </div>
  );
});
export function ViewControls({
  v,
  change,
  ka,
}: {
  v: View;
  change: (
    patch: Partial<Pick<Config, "installed" | "gap" | "dimensions" | "labels">>,
  ) => void;
  ka: boolean;
}) {
  return (
    <div className="ds-tools">
      <button
        type="button"
        aria-pressed={!v.installed}
        onClick={() => change({ installed: false })}
      >
        <Layers size={15} />
        {ka ? "ფილა" : "Tile"}
      </button>
      <button
        type="button"
        disabled={!v.repeat}
        title={
          !v.repeat
            ? ka
              ? "მიუთითე გამეორების ვექტორები"
              : "Define repeat vectors first"
            : ""
        }
        aria-pressed={v.installed}
        onClick={() => change({ installed: true })}
      >
        <Grid2X2 size={15} />
        {ka ? "წყობა" : "Surface"}
      </button>
      <button
        type="button"
        aria-pressed={v.labels}
        title={ka ? "ჯგუფები" : "Labels"}
        onClick={() => change({ labels: !v.labels })}
      >
        <Tags size={15} />
      </button>
      <button
        type="button"
        aria-pressed={v.dimensions}
        title={ka ? "ზომები" : "Dimensions"}
        onClick={() => change({ dimensions: !v.dimensions })}
      >
        <Ruler size={15} />
      </button>
      <button
        type="button"
        aria-pressed={v.gap}
        onClick={() => change({ gap: !v.gap })}
      >
        {ka ? "ნაკერი" : "Grout"}
      </button>
    </div>
  );
}
