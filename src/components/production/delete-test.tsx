"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteTestAction } from "@/server/actions/production";
export function DeleteTest({
  id,
  version,
  number,
  ka,
}: {
  id: string;
  version: number;
  number: string;
  ka: boolean;
}) {
  const [busy, set] = useState(false);
  const label = ka ? "სატესტო პროექტის წაშლა" : "Delete test project";
  async function remove() {
    const code = window.prompt(
      (ka
        ? "დაადასტურეთ, რომ პროექტი სატესტოა. პროექტი და ეტაპები სამუდამოდ წაიშლება. შეკვეთა დარჩება. შეიყვანეთ ნომერი"
        : "Confirm this is a test. The project and its stages will be permanently deleted. The order stays. Type the job number") +
        " — " +
        number,
    );
    if (code === null) return;
    if (code.trim() !== number)
      return alert(ka ? "ნომერი არ ემთხვევა" : "Job number does not match");
    set(true);
    try {
      const result = await deleteTestAction(id, version, code.trim());
      if (result === "deleted") {
        window.location.reload();
        return;
      }
      if (result === "blocked")
        return alert(
          ka
            ? "წაშლა დაბლოკილია მარაგის, ფინანსური ჩანაწერის ან მიმდინარე ცვლილების გამო."
            : "Stock, financial records or a pending revision prevent deletion.",
        );
    } catch {
    } finally {
      set(false);
    }
    alert(
      ka
        ? "ვერ წაიშალა. განაახლეთ გვერდი."
        : "Could not delete. Refresh the page.",
    );
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={remove}
      className="no-print inline-flex items-center gap-2 rounded-lg border border-rose-200 p-2 text-sm text-rose-800 hover:bg-rose-50"
    >
      <Trash2 size={16} />
      {label}
    </button>
  );
}
