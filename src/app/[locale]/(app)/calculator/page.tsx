import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getProtectedUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import {
  studioCatalog,
  canReviseStudioQuote,
  previewDraft,
  designs,
  boards,
  variants,
} from "@/server/services/studio.service";
import { customerOptions } from "@/server/services/customer.service";
import { getQuote } from "@/server/services/quote.service";
import { snapshotInfo, matchesStudioQuote } from "@/lib/studio/price";
import { configSchema } from "@/lib/studio/model";
import { z } from "zod";
import {
  Studio,
  StudioUnavailable,
  type StudioProps,
} from "@/components/studio/studio";

export default async function CalculatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    customer?: string;
    patternId?: string;
    quote?: string;
    copy?: string;
    board?: string;
    preview?: string;
  }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getProtectedUser();
  if (!user || !hasPermission(user.role, "QUOTES_CREATE"))
    redirect("/" + locale + "/dashboard");
  const sp = await searchParams;
  const sourceId = sp.quote ?? sp.copy;
  if (
    (sp.customer !== undefined && sourceId !== undefined) ||
    (sp.quote !== undefined && sp.copy !== undefined) ||
    (sourceId !== undefined &&
      (sp.patternId !== undefined ||
        (sp.board !== undefined && !sp.preview))) ||
    (sp.patternId !== undefined &&
      (sp.board !== undefined || sp.preview !== undefined))
  ) {
    return <StudioUnavailable locale={locale} />;
  }
  let previous: StudioProps["previous"];
  let ownJobId: string | undefined;
  if (sourceId !== undefined) {
    const old = await getQuote(sourceId);
    const source = old && snapshotInfo(old.calculationInput);
    const config = configSchema.safeParse(source?.config);
    const price = z
      .object({ order: z.object({ sale: z.number().positive() }) })
      .safeParse(old?.calculationOutput);
    if (
      !old ||
      !config.success ||
      source?.patternId !== config.data.design ||
      source?.version !== config.data.version ||
      !price.success ||
      !matchesStudioQuote(old) ||
      (sp.quote !== undefined && !canReviseStudioQuote(old))
    ) {
      return <StudioUnavailable locale={locale} quoteId={old?.id} />;
    }
    if (sp.quote !== undefined) ownJobId = old.orderJobId;
    previous = {
      id: old.id,
      quoteNumber: old.quoteNumber,
      revision: old.revision,
      customerId: old.customerId,
      config: { ...config.data, title: old.title?.trim() || config.data.title },
      total: price.data.order.sale,
      currency: old.currency,
      copy: sp.copy !== undefined,
      amendment: !!old.orderId,
    };
  }
  const [catalog, library, saved, customers, preview] = await Promise.all([
    studioCatalog(ownJobId),
    designs(),
    boards(user.id),
    customerOptions(),
    sp.preview ? previewDraft(user.id, sp.preview) : null,
  ]);
  if (sp.preview !== undefined && !preview)
    return <StudioUnavailable locale={locale} quoteId={sourceId} />;
  if (
    previous &&
    !previous.copy &&
    previous.currency !== catalog.rates.currency
  )
    return (
      <StudioUnavailable locale={locale} quoteId={sourceId} currencyChanged />
    );
  if (sp.customer !== undefined && !customers.some((c) => c.id === sp.customer))
    return <StudioUnavailable locale={locale} />;
  const existing = await variants(library, catalog);
  return (
    <Studio
      key={JSON.stringify([
        sp.customer,
        sp.patternId,
        sp.board,
        sp.quote,
        sp.copy,
        sp.preview,
      ])}
      locale={locale}
      catalog={catalog}
      designs={library}
      customers={customers}
      initialCustomer={sp.customer}
      manage={hasPermission(user.role, "PATTERNS_MANAGE")}
      saved={saved}
      variants={existing}
      initial={sp.patternId}
      previous={previous}
      preview={preview ?? undefined}
      boardId={sp.board}
    />
  );
}
