// «I morgen»-varselet på kvelden: ren tekstlogikk (testes i tests/unit/evening.test.ts).

import { buildAgenda, eventEndKey } from "@/lib/events";
import type { CalendarEvent, Person, Task } from "@/lib/types";
import { osloDateKey } from "@/lib/utils";
import type { DayForecast } from "@/lib/weather";

/** Flere hendelser enn dette blir «+ 2 til», så varselet får plass på låst skjerm. */
const MAX_EVENTS = 5;

/** Kjører oppgaven sent, sendes varselet likevel — men ikke om natta. */
export function inEveningWindow(time: string): boolean {
  return time >= "19:30" && time < "22:00";
}

export type EveningInput = {
  /** Dagen varselet handler om («YYYY-MM-DD»). */
  tomorrow: string;
  events: CalendarEvent[];
  people: Pick<Person, "id" | "name">[];
  /** Barna som har lekser igjen til i morgen. */
  homework: string[];
  tasks: Pick<Task, "title">[];
  dinner: string | null;
  weather: DayForecast | null;
};

/** Teksten i varselet, eller null når det ikke er noe å minne om (været alene er ikke nok). */
export function eveningMessage(input: EveningInput): { title: string; body: string } | null {
  const { tomorrow } = input;
  const names = new Map(input.people.map((p) => [p.id, p.name]));
  const entries = buildAgenda(input.events, tomorrow, tomorrow)[0]?.entries ?? [];

  const eventLines = entries.flatMap(({ event, timeLabel }) => {
    const starts = osloDateKey(event.starts_at) === tomorrow;
    const ends = eventEndKey(event) === tomorrow;
    // Midt i en ferie eller reise: ikke samme linje hver kveld.
    if (!starts && !ends) return [];
    const who = event.person_ids.length < input.people.length ? event.person_ids.flatMap((id) => names.get(id) ?? []) : [];
    const time = event.all_day ? "" : `${timeLabel} `;
    return [`${time}${event.title}${who.length > 0 ? ` (${who.join(", ")})` : ""}${starts ? "" : " – siste dag"}`];
  });

  const lines = eventLines.slice(0, MAX_EVENTS);
  if (eventLines.length > MAX_EVENTS) lines.push(`+ ${eventLines.length - MAX_EVENTS} til i kalenderen`);
  if (input.homework.length > 0) lines.push(`Lekser igjen: ${input.homework.join(", ")}`);
  if (input.tasks.length > 0) lines.push(`Frist: ${input.tasks.map((t) => t.title).join(", ")}`);
  if (input.dinner) lines.push(`Middag: ${input.dinner}`);
  if (lines.length === 0) return null;

  if (input.weather) {
    const { emoji, min, max, precipitation } = input.weather;
    lines.push(`${emoji} ${min} til ${max}°${precipitation >= 1 ? `, ${Math.round(precipitation)} mm nedbør` : ""}`);
  }
  const weekday = new Date(`${tomorrow}T12:00:00Z`).toLocaleDateString("nb-NO", { weekday: "long", timeZone: "UTC" });
  return { title: `I morgen, ${weekday}`, body: lines.join("\n") };
}
