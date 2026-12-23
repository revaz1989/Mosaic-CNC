import { prisma } from "@/lib/db";
import { canDownload } from "@/server/services/cnc";
import type { CncFile } from "@/lib/production/workflow";
import { CncBind } from "./cnc-bind";
import { Download } from "lucide-react";

export async function CncFiles({
  job,
  files,
  role,
  ka,
  archived,
}: {
  job: {
    id: string;
    version: number;
    approved: boolean;
    quoteId: string | null;
    pendingQuoteId: string | null;
    status: string;
    stockReady: boolean;
  };
  files: CncFile[];
  role: string;
  ka: boolean;
  archived: boolean;
}) {
  if (
    !files.length ||
    !job.approved ||
    !["ADMIN", "OPERATOR"].includes(role) ||
    archived ||
    job.status === "CANCELLED"
  )
    return null;
  const t = (e: string, k: string) => (ka ? k : e);
  const open =
    canDownload(
      role,
      job.quoteId,
      job.pendingQuoteId,
      job.status,
      archived,
      files,
    ) && job.stockReady;
  const unbound = files.filter((f) => !f.code);
  const bind =
    role === "ADMIN" && !job.pendingQuoteId && job.status === "PLANNED";
  const stock =
    bind && unbound.length
      ? await prisma.slab.findMany({
          where: {
            materialId: { in: unbound.map((f) => f.materialId) },
            reservedJobId: null,
            status: { in: ["IN_STOCK", "PARTLY_USED"] },
          },
          select: {
            materialId: true,
            slabCode: true,
            widthMm: true,
            heightMm: true,
            thicknessMm: true,
            remainingUsableAreaM2: true,
          },
          orderBy: { slabCode: "asc" },
        })
      : [];
  return (
    <section className="grid gap-3 rounded-xl border bg-white p-5">
      <h2 className="font-semibold">
        {t("CNC nesting files", "CNC ნესტინგის ფაილები")} · {files.length}
      </h2>
      {files.some((f) => f.legacy) && (
        <p role="alert">
          {t(
            "Earlier quote. Only the automatic layout was saved. Verify it before CAM.",
            "ძველი შეთავაზება. შენახულია მხოლოდ ავტომატური წყობა. გადაამოწმე CAM-მდე.",
          )}
        </p>
      )}
      <p className="text-sm">
        {open
          ? t(
              "Check slab code, orientation and CAM before cutting. DXF units are mm.",
              "ჭრამდე გადაამოწმე ფილის კოდი, მიმართულება და CAM. DXF მილიმეტრებშია.",
            )
          : job.pendingQuoteId
            ? t("Paused for revision.", "შეჩერებულია ცვლილების განხილვამდე.")
            : t(
                "Cutting and download locked until all slabs are linked and reserved.",
                "ჭრა და ჩამოტვირთვა დაბლოკილია ყველა ფილის მიბმამდე და დაჯავშნამდე.",
              )}
      </p>
      {files.map((f, i) => (
        <div
          key={i}
          className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-sm"
        >
          <span>
            #{i + 1} · {f.name} ·{" "}
            <b>{f.code ?? t("Custom slab", "მისაბმელი ფილა")}</b> · {f.width} ×{" "}
            {f.height} × {f.mm} mm · {f.pieces} {t("pieces", "დეტალი")}
          </span>
          {open && (
            <a
              download
              className="inline-flex items-center gap-2 rounded-lg border px-3 py-2"
              href={"/api/production/" + job.id + "/cnc/" + f.quoteId + "/" + i}
            >
              <Download size={16} />
              {t("Download DXF", "DXF ჩამოტვირთვა")}
            </a>
          )}
          {!f.code && bind && (
            <CncBind
              id={job.id}
              version={job.version}
              index={i}
              ka={ka}
              options={stock
                .filter(
                  (s) =>
                    s.materialId === f.materialId &&
                    Number(s.thicknessMm) === f.mm &&
                    Number(s.widthMm) >= f.width &&
                    Number(s.heightMm) >= f.height &&
                    Number(s.remainingUsableAreaM2) + 0.00005 >=
                      (f.width * f.height) / 1e6,
                )
                .map((s) => ({
                  code: s.slabCode,
                  label: [
                    s.slabCode,
                    Number(s.widthMm) + " × " + Number(s.heightMm) + " mm",
                    Number(s.remainingUsableAreaM2) + " m²",
                  ].join(" · "),
                }))}
            />
          )}
        </div>
      ))}
    </section>
  );
}
