import { redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  listConversations,
  messageableUsers,
} from "@/server/services/message.service";
import { NewChat } from "@/components/messages/new-chat";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";

export default async function MessagesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);

  const [t, conversations, users] = await Promise.all([
    getTranslations(),
    listConversations(user.id),
    messageableUsers(user.id),
  ]);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{t("messages.title")}</h1>

      <Card>
        <CardHeader>
          <CardTitle>{t("messages.newMessage")}</CardTitle>
        </CardHeader>
        <CardContent>
          <NewChat locale={locale} users={users} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          {conversations.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {t("messages.noConversations")}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {conversations.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/messages/${c.id}`}
                    className="flex items-center gap-3 py-3 hover:bg-[var(--color-accent)]"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-muted)] text-sm font-semibold uppercase">
                      {(c.other?.name ?? "?").slice(0, 2)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          {c.other?.name ?? t("messages.unknownUser")}
                        </span>
                        {c.lastMessage ? (
                          <span className="shrink-0 text-xs text-[var(--color-muted-foreground)]">
                            {formatDateTime(new Date(c.lastMessage.createdAt), locale)}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm text-[var(--color-muted-foreground)]">
                          {c.lastMessage
                            ? `${c.lastMessage.fromMe ? `${t("messages.you")}: ` : ""}${c.lastMessage.body}`
                            : t("messages.noMessages")}
                        </span>
                        {c.unread > 0 ? (
                          <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] px-1.5 text-xs font-semibold text-[var(--color-primary-foreground)]">
                            {c.unread}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
