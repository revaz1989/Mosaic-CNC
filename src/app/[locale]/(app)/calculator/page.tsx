import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  studioCatalog,
  designs,
  boards,
  variants,
} from "@/server/services/studio.service";
import { customerOptions } from "@/server/services/customer.service";
import { getQuote } from "@/server/services/quote.service";
import { snapshotInfo } from "@/lib/studio/price";
import { Studio } from "@/components/studio/studio";

export default async function CalculatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ patternId?: string; quote?: string; board?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getProtectedUser();
  if (!user || !hasPermission(user.role, "QUOTES_CREATE"))
    redirect("/" + locale + "/dashboard");
  const sp = await searchParams;
  const [catalog, library, saved, customers, old] = await Promise.all([
    studioCatalog(),
    designs(),
    boards(user.id),
    customerOptions(),
    sp.quote ? getQuote(sp.quote) : null,
  ]);
  const existing = await variants(library, catalog);
  return (
    <Studio
      key={sp.patternId ?? sp.board ?? sp.quote ?? "studio"}
      locale={locale}
      catalog={catalog}
      designs={library}
      customers={customers}
      manage={hasPermission(user.role, "PATTERNS_MANAGE")}
      saved={saved}
      variants={existing}
      initial={sp.patternId}
      previous={snapshotInfo(old?.calculationInput)?.config}
      boardId={sp.board}
    />
  );
}
