"use client";
import { useState, useTransition } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { History, RotateCcw, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { ReferenceDrawing } from "@/lib/production/workflow";
import type { HistorySide } from "@/lib/production/restore-design";
import { designLinkAction } from "@/server/actions/production";
import { ReferenceImage } from "./design-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function RestoreDesign({
  ka,
  jobId,
  number,
  version,
  current,
  sourceId,
  side,
  design,
}: {
  ka: boolean;
  jobId: string;
  number: string;
  version: number;
  current: string | null;
  sourceId: string;
  side: HistorySide;
  design: ReferenceDrawing;
}) {
  const l = (en: string, kaText: string) => (ka ? kaText : en);
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmed, check] = useState(false);
  const [error, fail] = useState("");
  const [pending, start] = useTransition();
  const target = [design.code, design.name, "v" + design.version].join(" · ");
  const title = l("Restore design", "დიზაინის აღდგენა");
  function restore() {
    if (!confirmed || pending) return;
    fail("");
    start(async () => {
      const result = await designLinkAction({
        jobId,
        version,
        action: "restore",
        sourceId,
        side,
        patternId: design.id,
        patternVersion: design.version,
        reason,
        confirmed: true,
      });
      if (!result.success) {
        fail(t(result.error ?? "errors.internalError"));
        return;
      }
      setOpen(false);
      toast.success(l("Design restored", "დიზაინი აღდგა"));
    });
  }
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (!pending) {
          setOpen(v);
          check(false);
          fail("");
          setReason("");
        }
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          title={l(
            "Preview this saved version before restoring",
            "აღდგენამდე ნახეთ შენახული ვერსია",
          )}
          aria-label={title + " · " + target}
          className="flex max-w-full items-center gap-1.5 justify-self-start rounded-md border bg-background px-2.5 py-1.5 text-left text-xs font-semibold text-primary hover:bg-muted"
        >
          <RotateCcw className="size-3.5 shrink-0" />
          <span>
            {l("Restore", "აღდგენა")} · {design.code} · v{design.version}
          </span>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 grid max-h-[92dvh] w-[min(31rem,94vw)] -translate-x-1/2 -translate-y-1/2 gap-3 overflow-y-auto rounded-2xl border bg-background p-4 text-sm shadow-xl sm:p-5">
          <header className="flex items-center gap-2">
            <History size={18} />
            <Dialog.Title className="text-base font-semibold">
              {title}
            </Dialog.Title>
            <Dialog.Close
              disabled={pending}
              className="ml-auto rounded-md border p-1.5"
              aria-label={l("Close", "დახურვა")}
            >
              <X size={16} />
            </Dialog.Close>
          </header>
          <Dialog.Description className="break-words text-muted-foreground">
            {number} · {l("Current design", "მიმდინარე დიზაინი")} ·{" "}
            {current ?? l("No design", "დიზაინის გარეშე")}
          </Dialog.Description>
          <div className="grid min-w-0 gap-2">
            <strong className="[overflow-wrap:anywhere]">{target}</strong>
            <ReferenceImage drawing={design} />
          </div>
          <p>
            {l(
              "Restoring creates a history entry. The order, quantities and CAM file stay unchanged. Check CAM before cutting.",
              "აღდგენა ისტორიაში ჩაიწერება. შეკვეთა, რაოდენობა და CAM ფაილი უცვლელი დარჩება. ჭრამდე გადაამოწმეთ CAM.",
            )}
          </p>
          <label className="grid gap-1">
            {l("Reason (optional)", "მიზეზი (არასავალდებულო)")}
            <Input
              maxLength={400}
              disabled={pending}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <label className="flex gap-2 rounded-lg border bg-muted/40 p-3">
            <input
              className="mt-0.5 size-4 shrink-0 accent-primary"
              type="checkbox"
              checked={confirmed}
              disabled={pending}
              onChange={(e) => check(e.target.checked)}
            />
            {l(
              "I verified this version for",
              "ეს ვერსია გადავამოწმე პროექტისთვის",
            )}{" "}
            {number}
          </label>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <footer className="flex flex-wrap justify-end gap-2">
            <Dialog.Close asChild>
              <Button type="button" variant="outline" disabled={pending}>
                {l("Cancel", "გაუქმება")}
              </Button>
            </Dialog.Close>
            <Button
              type="button"
              disabled={!confirmed || pending}
              onClick={restore}
            >
              <RotateCcw />
              {l("Confirm restoration", "აღდგენის დადასტურება")}
            </Button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
