import { eq, inArray } from "drizzle-orm";
import { cookies } from "next/headers";

import { TopBar } from "@/components/top-bar";
import { allowedEmails } from "@/lib/auth";
import { BOTTOM_NAV_COOKIE } from "@/lib/config";
import { parseNavCookie } from "@/lib/nav-items";
import { inviteCode } from "@/lib/invite";
import { db } from "@/lib/db";
import { push_subscriptions, user as userTable } from "@/lib/db/schema";
import { getFamily } from "@/lib/session";

import { AccessCard } from "./access-card";
import { AccountCard } from "./account-card";
import { FamilyEditor } from "./family-editor";
import { NavCard } from "./nav-card";
import { PasskeyCard } from "./passkey-card";
import { PushToggle } from "./push-toggle";

export const metadata = { title: "Innstillinger" };

export default async function SettingsPage() {
  const [{ people, me, userId }, cookieStore] = await Promise.all([getFamily(), cookies()]);
  const nav = parseNavCookie(cookieStore.get(BOTTOM_NAV_COOKIE)?.value);
  const emails = allowedEmails();
  const registered = emails.length
    ? await db.select({ id: userTable.id, email: userTable.email }).from(userTable).where(inArray(userTable.email, emails))
    : [];
  const myEmail = registered.find((u) => u.id === userId)?.email ?? null;
  const partner = people.find((p) => p.kind === "voksen" && p.user_id && p.user_id !== userId) ?? null;
  const partnerSubs = partner?.user_id
    ? await db.select({ id: push_subscriptions.id }).from(push_subscriptions).where(eq(push_subscriptions.user_id, partner.user_id)).limit(1)
    : [];
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? "";

  return (
    <>
      <TopBar title="Innstillinger" back="/hjem" />
      <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-4">
        <FamilyEditor people={people} meId={me.id} />
        <NavCard initial={nav} />
        <PasskeyCard />
        <PushToggle evening={me.evening_push} partner={partner ? { name: partner.name, on: partnerSubs.length > 0 } : null} />
        <AccessCard
          invites={emails
            .filter((e) => !registered.some((r) => r.email.toLowerCase() === e))
            .map((email) => ({
              email,
              url: `${appUrl}/login?${new URLSearchParams({ epost: email, invitasjon: inviteCode(email) })}`,
            }))}
          partner={partner ? { id: partner.id, name: partner.name } : null}
        />
        <AccountCard email={myEmail} />
      </main>
    </>
  );
}
