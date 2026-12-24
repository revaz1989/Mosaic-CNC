import { Layers3 } from "lucide-react";
import type { listJobs } from "@/server/services/production.service";
export type Art = Pick<
  Awaited<ReturnType<typeof listJobs>>[number],
  "drawing" | "legacy"
>;
export function ProjectMini({ art }: { art: Art }) {
  return (
    <span className="project-mini" aria-hidden>
      {art.drawing ? (
        <svg viewBox={art.drawing.box}>
          {art.drawing.paths.map((p, i) => (
            <path
              key={i}
              d={p.d}
              fill={p.fill}
              fillRule="evenodd"
              stroke="white"
              strokeWidth={0.5}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      ) : art.legacy ? (
        <svg>
          <image
            width="100%"
            height="100%"
            href={
              "data:image/svg+xml;charset=utf-8," +
              encodeURIComponent(art.legacy)
            }
          />
        </svg>
      ) : (
        <Layers3 size={19} />
      )}
    </span>
  );
}
