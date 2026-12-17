"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export interface DesignMeasure {
  dxf:string;
  figureAreaM2: number;
  cutLengthMm: number;
  pieceCount: number;
}

interface Shape {
  type: "rect" | "circle";
  x: number;
  y: number;
  w: number;
  h: number;
  areaCm2: number;
  perimeterMm: number;
}

const PX_PER_CM = 22;
const COLORS = ["#c9b89a", "#8a6d4a", "#d98b4a", "#9aa7b0", "#6b7d6a"];

export function DesignCanvas({
  onMeasure,
}: {
  onMeasure: (m: DesignMeasure) => void;
}) {
  const t = useTranslations();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hasReportedMeasure = useRef(false);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [tool, setTool] = useState<"rect" | "circle">("rect");
  const draft = useRef({ drawing: false, sx: 0, sy: 0, cx: 0, cy: 0 });

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(120,120,120,.18)";
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += PX_PER_CM) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += PX_PER_CM) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    shapes.forEach((s, i) => {
      ctx.fillStyle = COLORS[i % COLORS.length] + "66";
      ctx.strokeStyle = "#d98b4a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (s.type === "rect") ctx.rect(s.x, s.y, s.w, s.h);
      else ctx.arc(s.x + s.w / 2, s.y + s.h / 2, Math.abs(s.w) / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    const d = draft.current;
    if (d.drawing) {
      ctx.strokeStyle = "#e8a86a";
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (tool === "rect") ctx.rect(d.sx, d.sy, d.cx - d.sx, d.cy - d.sy);
      else
        ctx.arc(
          (d.sx + d.cx) / 2,
          (d.sy + d.cy) / 2,
          Math.hypot(d.cx - d.sx, d.cy - d.sy) / 2,
          0,
          Math.PI * 2,
        );
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [shapes, tool]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvas.getBoundingClientRect().width;
    canvas.height = 280;
    redraw();
    const observer=new ResizeObserver(([entry])=>{
      const w=Math.round(entry.contentRect.width);
      if(w>0&&canvas.width!==w){canvas.width=w;redraw()}
    });
    observer.observe(canvas);
    return ()=>observer.disconnect();
  }, [redraw]);

  useEffect(() => {
    if (!hasReportedMeasure.current && shapes.length === 0) {
      hasReportedMeasure.current = true;
      return;
    }
    hasReportedMeasure.current = true;
    let area = 0;
    let cut = 0;
    shapes.forEach((s) => {
      area += s.areaCm2;
      cut += s.perimeterMm;
    });
    onMeasure({
      dxf: ["0","SECTION","2","HEADER","9","$INSUNITS","70","4","0","ENDSEC","0","SECTION","2","ENTITIES",...shapes.flatMap((s,i)=>{
        const k=10/PX_PER_CM,x=s.x*k,y=-s.y*k,w=s.w*k,h=s.h*k;
        const tag="Part "+(i+1);
        return s.type==="circle"?[0,"CIRCLE",8,tag,10,x+w/2,20,y-h/2,40,w/2]:
          [0,"LWPOLYLINE",8,tag,90,4,70,1,10,x,20,y,10,x+w,20,y,10,x+w,20,y-h,10,x,20,y-h];
      }),0,"ENDSEC",0,"EOF"].join("\n"),
      figureAreaM2: area / 10000,
      cutLengthMm: cut,
      pieceCount: shapes.length,
    });
  }, [shapes, onMeasure]);

  function pos(e: React.PointerEvent) {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function down(e: React.PointerEvent) {
    const p = pos(e);
    draft.current = { drawing: true, sx: p.x, sy: p.y, cx: p.x, cy: p.y };
  }
  function move(e: React.PointerEvent) {
    if (!draft.current.drawing) return;
    const p = pos(e);
    draft.current.cx = p.x;
    draft.current.cy = p.y;
    redraw();
  }
  function up() {
    const d = draft.current;
    if (!d.drawing) return;
    d.drawing = false;
    const dx = d.cx - d.sx;
    const dy = d.cy - d.sy;
    if (Math.abs(dx) < 6 || Math.abs(dy) < 6) {
      redraw();
      return;
    }
    const x = Math.min(d.sx, d.cx);
    const y = Math.min(d.sy, d.cy);
    const w = Math.abs(dx);
    const h = Math.abs(dy);
    const wCm = w / PX_PER_CM;
    const hCm = h / PX_PER_CM;
    let shape: Shape;
    if (tool === "rect") {
      shape = { type: "rect", x, y, w, h, areaCm2: wCm * hCm, perimeterMm: 2 * (wCm + hCm) * 10 };
    } else {
      const rCm = Math.hypot(dx, dy) / 2 / PX_PER_CM;
      const size = Math.hypot(dx, dy);
      shape = {
        type: "circle",
        x: (d.sx + d.cx) / 2 - size / 2,
        y: (d.sy + d.cy) / 2 - size / 2,
        w: size,
        h: size,
        areaCm2: Math.PI * rCm * rCm,
        perimeterMm: 2 * Math.PI * rCm * 10,
      };
    }
    setShapes((prev) => [...prev, shape]);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[#16120f]">
        <canvas
          ref={canvasRef}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={up}
          className="block h-[280px] w-full touch-none"
          style={{ cursor: "crosshair" }}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={tool === "rect" ? "default" : "outline"}
          onClick={() => setTool("rect")}
        >
          {t("costing.rectangle")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tool === "circle" ? "default" : "outline"}
          onClick={() => setTool("circle")}
        >
          {t("costing.circle")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setShapes((p) => p.slice(0, -1))}
        >
          {t("costing.undo")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setShapes([])}
        >
          {t("costing.clear")}
        </Button>
        <span className="ml-auto self-center text-xs text-[var(--color-muted-foreground)]">
          {t("costing.gridHint")}
        </span>
      </div>
    </div>
  );
}
