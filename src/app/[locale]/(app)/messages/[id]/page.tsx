import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getConversation } from "@/server/services/message.service";
import { isAppError } from "@/lib/errors";
import { MessageThread } from "@/components/messages/message-thread";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);

  let convo;
  try {
    convo = await getConversation(id, user.id);
  } catch (error) {
    if (isAppError(error) && error.status === 404) notFound();
    throw error;
  }

  const t = await getTranslations();

  return (
    <div className="flex h-[calc(100vh-8rem)] max-w-3xl flex-col gap-3">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/messages">
            <ArrowLeft className="size-4" />
            {t("common.back")}
          </Link>
        </Button>
        <h1 className="text-xl font-bold">
          {convo.other?.name ?? t("messages.unknownUser")}
        </h1>
        {convo.other ? (
          <span className="text-sm text-[var(--color-muted-foreground)]">
            {t(`roles.${convo.other.role}`)}
          </span>
        ) : null}
      </div>

      <Card className="flex-1 overflow-hidden p-0">
        <MessageThread
          conversationId={convo.id}
          initialMessages={convo.messages}
          locale={locale}
        />
      </Card>
    </div>
  );
}
