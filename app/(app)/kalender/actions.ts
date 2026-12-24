"use server";

import { and, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { CALENDAR_VIEW_COOKIE } from "@/lib/config";
import { db } from "@/lib/db";
import { events } from "@/lib/db/schema";
import { EventRow, type EventRowInput, eventRowToDb } from "@/lib/event-schema";
import { notifyOthers } from "@/lib/push";
import { requireUser } from "@/lib/session";

type Result = { error?: string };

const toDb = eventRowToDb;

export async function createEvents(rows: EventRowInput[]): Promise<Result> {
  const user = await requireUser();
  // Flere AI-forslag kan hver være en serie (maks 60 ganger hver).
  const parsed = z
    .array(EventRow)
    .min(1)
    .max(300, "For mange hendelser på én gang. Del opp, eller velg en tidligere «til og med».")
    .safeParse(rows);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ugyldig hendelse." };

  await db.insert(events).values(parsed.data.map((e) => ({ ...toDb(e), created_by: user.id })));

  const first = parsed.data[0];
  const message =
    parsed.data.length === 1 || first.series_id
      ? `la inn «${first.title}» i kalenderen`
      : `la inn ${parsed.data.length} hendelser i kalenderen`;
  after(() => notifyOthers(user.id, message, "/kalender", "calendar"));
  revalidatePath("/", "layout");
  return {};
}

/** Lagrer endringer. `repeats` = senere ganger når en enkelthendelse gjøres om til en serie. */
export async function updateEvent(id: string, row: EventRowInput, repeats: EventRowInput[] = []): Promise<Result> {
  const user = await requireUser();
  const parsed = z.object({ row: EventRow, repeats: z.array(EventRow).max(59, "For mange ganger i serien.") }).safeParse({ row, repeats });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ugyldig hendelse." };
  const eventId = z.uuid().parse(id);
  const ok = await db.transaction(async (tx) => {
    const toSeries = parsed.data.repeats.length > 0;
    const updated = await tx
      .update(events)
      .set(toDb(parsed.data.row))
      // Den andre kan ha gjort den om til serie fra sin telefon i mellomtiden → ikke lag en serie til.
      .where(toSeries ? and(eq(events.id, eventId), isNull(events.series_id)) : eq(events.id, eventId))
      .returning({ id: events.id });
    // Slettet på den andre telefonen, eller alt en serie → si fra, og ikke lag kopier.
    if (updated.length === 0) return false;
    if (!toSeries) return true;
    await tx.insert(events).values(parsed.data.repeats.map((e) => ({ ...toDb(e), created_by: user.id })));
    return true;
  });
  if (!ok) return { error: "Hendelsen er endret eller slettet på den andre telefonen. Gå tilbake og prøv igjen." };
  revalidatePath("/", "layout");
  return {};
}

export async function deleteEvent(id: string, wholeSeries: boolean): Promise<Result> {
  await requireUser();
  const [event] = await db.select().from(events).where(eq(events.id, z.uuid().parse(id)));
  if (!event) return {};
  if (wholeSeries && event.series_id) await db.delete(events).where(eq(events.series_id, event.series_id));
  else await db.delete(events).where(eq(events.id, event.id));
  revalidatePath("/", "layout");
  return {};
}

/** Valgt visning huskes i en cookie satt fra serveren (Safari kapper cookies satt fra skript til 7 dager). */
export async function setCalendarView(mode: string): Promise<Result> {
  await requireUser();
  if (mode !== "uker" && mode !== "liste") return { error: "Ugyldig visning." };
  (await cookies()).set(CALENDAR_VIEW_COOKIE, mode, { maxAge: 31536000, httpOnly: false, sameSite: "lax", path: "/" });
  return {};
}
