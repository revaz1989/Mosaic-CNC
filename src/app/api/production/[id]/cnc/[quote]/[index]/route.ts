import { gunzipSync } from "node:zlib";
import { getProtectedUser } from "@/lib/auth/current-user";
import { getJob } from "@/server/services/production.service";
import { readWorkflow } from "@/lib/production/workflow";
import { canDownload } from "@/server/services/cnc";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; quote: string; index: string }> },
) {
  const user = await getProtectedUser();
  if (!user || !["ADMIN", "OPERATOR"].includes(user.role))
    return new Response(null, { status: 403 });
  const { id, quote, index } = await params;
  if (!/^\d{1,4}$/.test(index)) return new Response(null, { status: 404 });
  const job = await getJob(id);
  if (!job?.approved || job.quoteId !== quote || !job.stockReady)
    return new Response(null, { status: 409 });
  const flow = readWorkflow(job.workflow),
    files = flow.cnc ?? [],
    file = files[Number(index)];
  if (
    !file ||
    !canDownload(
      user.role,
      quote,
      job.pendingQuoteId,
      job.status,
      !!flow.archivedAt,
      files,
    )
  )
    return new Response(null, { status: 409 });
  const filename =
    [
      job.jobNumber,
      job.quote?.quoteNumber,
      "v" + job.quote?.revision,
      file.code,
      Number(index) + 1,
    ]
      .join("-")
      .replace(/[^a-zA-Z0-9_-]/g, "_") + ".dxf";
  return new Response(
    gunzipSync(Buffer.from(file.gzip, "base64")).toString("utf8"),
    {
      headers: {
        "Content-Type": "application/dxf",
        "Content-Disposition": 'attachment; filename="' + filename + '"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
