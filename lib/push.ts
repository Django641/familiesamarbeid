import "server-only";

import { eq, inArray, ne } from "drizzle-orm";
import webpush from "web-push";

import { APP_NAME } from "@/lib/config";
import { db } from "@/lib/db";
import { people, push_subscriptions } from "@/lib/db/schema";

export type PushPayload = {
  title: string;
  body: string;
  /** Siden som åpnes når man trykker på varselet. */
  url: string;
  /** Varsler med samme merke erstatter hverandre på telefonen. Uten merke vises hvert varsel for seg. */
  tag?: string;
};

/** Hvor mange telefoner varselet var ment for, og hvor mange som tok imot. */
export type PushResult = { devices: number; delivered: number };

type Subscription = typeof push_subscriptions.$inferSelect;

/** Sender til telefonene til bestemte brukere. Kaster aldri for en telefon som ikke svarer. */
export async function pushToUsers(userIds: string[], payload: PushPayload): Promise<PushResult> {
  if (userIds.length === 0) return { devices: 0, delivered: 0 };
  return send(await db.select().from(push_subscriptions).where(inArray(push_subscriptions.user_id, userIds)), payload);
}

/**
 * Sender web push til de ANDRE voksne (alle enheter de har slått på varsler på).
 * Kalles i `after()` fra server actions, så den aldri forsinker eller feiler en mutasjon.
 */
export async function notifyOthers(senderUserId: string, message: string, url: string, tag?: string) {
  const [subs, [sender]] = await Promise.all([
    db.select().from(push_subscriptions).where(ne(push_subscriptions.user_id, senderUserId)),
    db.select({ name: people.name }).from(people).where(eq(people.user_id, senderUserId)),
  ]);
  await send(subs, { title: APP_NAME, body: `${sender?.name ?? "Noen"} ${message}`, url, tag });
}

async function send(subs: Subscription[], payload: PushPayload): Promise<PushResult> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    console.warn("push: VAPID-nøkler mangler");
    return { devices: 0, delivered: 0 };
  }

  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:post@example.com", publicKey, privateKey);
  const body = JSON.stringify(payload);

  const results = await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, body, {
          TTL: 86400,
          urgency: "high", // ellers kan telefonen vente med varselet for å spare strøm
          timeout: 10_000,
        });
        return true;
      } catch (error) {
        const { statusCode, body, message } = error as { statusCode?: number; body?: string; message?: string };
        // Bare vert og svar i loggen — resten av adressen er hemmelig (den kan brukes til å sende varsler).
        console.error("push feilet", {
          host: new URL(sub.endpoint).host,
          statusCode,
          reason: (body || message || "ukjent").slice(0, 200),
        });
        if (statusCode === 404 || statusCode === 410) {
          await db.delete(push_subscriptions).where(eq(push_subscriptions.id, sub.id));
        }
        return false;
      }
    })
  );
  const result = { devices: subs.length, delivered: results.filter(Boolean).length };
  // Alltid en linje (aldri innhold), så «jeg fikk ikke varsel» kan følges opp: 0 enheter = ikke slått på.
  console.log("push", JSON.stringify({ side: payload.url, ...result }));
  return result;
}
