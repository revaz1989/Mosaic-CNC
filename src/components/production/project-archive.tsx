"use client";
import { useState } from "react";
import { Archive, ArchiveRestore } from "lucide-react";
import { archiveProjectAction } from "@/server/actions/production";

export function ProjectArchive({
  id,
  version,
  archived,
  ka,
}: {
  id: string;
  version: number;
  archived: boolean;
  ka: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const label = archived
    ? ka
      ? "პროექტის აღდგენა"
      : "Restore project"
    : ka
      ? "სიიდან ამოღება"
      : "Remove from list";
  const hint = archived
    ? ka
      ? "პროექტი სიაში დაბრუნდება."
      : "Return this project to the list."
    : ka
      ? "პროექტი არქივში გადავა. ისტორია, სტატუსი, შეკვეთა და მასალის ჯავშანი შენარჩუნდება."
      : "Archive this project and keep its history, status, order and material reservations.";
  const Icon = archived ? ArchiveRestore : Archive;
  async function change() {
    if (!window.confirm(label + "?\n" + hint)) return;
    setBusy(true);
    try {
      const result = await archiveProjectAction(id, version, !archived);
      if (result.success) {
        window.location.assign(
          "/" +
            (ka ? "ka" : "en") +
            "/production/jobs" +
            (archived ? "/" + id : ""),
        );
        return;
      }
    } catch {
      /* Show the same retry prompt on network failure. */
    }
    setBusy(false);
    window.alert(
      ka
        ? "ცვლილება ვერ შეინახა. განაახლეთ გვერდი და სცადეთ თავიდან."
        : "Could not save. Refresh the page and try again.",
    );
  }
  return (
    <button
      type="button"
      title={hint}
      disabled={busy}
      onClick={change}
      className="no-print inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-stone-100 disabled:opacity-50"
    >
      <Icon size={16} />
      {label}
    </button>
  );
}
