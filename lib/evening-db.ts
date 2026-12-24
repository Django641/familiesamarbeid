import "server-only";

import { and, asc, eq, isNotNull } from "drizzle-orm";

import { WEATHER_LOCATIONS } from "@/lib/config";
import { db } from "@/lib/db";
import { dinners, evening_runs, homework_items, homework_weeks, people, tasks } from "@/lib/db/schema";
import { eveningMessage } from "@/lib/evening";
import { eventsInRange } from "@/lib/events-db";
import { type PushPayload, pushToUsers } from "@/lib/push";
import { addDays, osloDateKey } from "@/lib/utils";
import { getForecast } from "@/lib/weather";

/** Morgendagens varsel ut fra det som står i appen nå. Null når det ikke er noe å melde. */
export async function eveningPayload(): Promise<PushPayload | null> {
  const tomorrow = addDays(osloDateKey(new Date()), 1);
  const [home] = WEATHER_LOCATIONS;
  const [family, events, homework, due, [dinner], forecast] = await Promise.all([
    db.select({ id: people.id, name: people.name }).from(people).orderBy(asc(people.position)),
    eventsInRange(tomorrow, tomorrow, 50),
    db
      .selectDistinct({ name: people.name, position: people.position })
      .from(homework_items)
      .innerJoin(homework_weeks, eq(homework_weeks.id, homework_items.week_id))
      .innerJoin(people, eq(people.id, homework_weeks.person_id))
      .where(and(eq(homework_items.due_date, tomorrow), eq(homework_items.kind, "lekse"), eq(homework_items.done, false)))
      .orderBy(asc(people.position)),
    db.select({ title: tasks.title }).from(tasks).where(and(eq(tasks.done, false), eq(tasks.due_date, tomorrow))).limit(5),
    db.select({ title: dinners.title }).from(dinners).where(eq(dinners.day, tomorrow)),
    getForecast(home.lat, home.lng),
  ]);
  const message = eveningMessage({
    tomorrow,
    events,
    people: family,
    homework: homework.map((h) => h.name),
    tasks: due,
    dinner: dinner?.title ?? null,
    weather: forecast?.find((d) => d.label === "I morgen") ?? null,
  });
  return message && { ...message, url: "/hjem", tag: "i-morgen" };
}

/** Sender kveldens varsel til de voksne som vil ha det, høyst én gang per kveld. */
export async function sendEveningPush() {
  const payload = await eveningPayload(); // først, så en feil her ikke merker kvelden som sendt
  if (!payload) return { skipped: "ingenting i morgen" };
  // Vercel kan i sjeldne tilfeller starte samme kjøring to ganger.
  const [first] = await db.insert(evening_runs).values({ day: osloDateKey(new Date()) }).onConflictDoNothing().returning();
  if (!first) return { skipped: "allerede sendt i kveld" };
  const adults = await db
    .select({ user_id: people.user_id })
    .from(people)
    .where(and(eq(people.evening_push, true), isNotNull(people.user_id)));
  return pushToUsers(adults.flatMap((a) => a.user_id ?? []), payload);
}
