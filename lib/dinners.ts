// Middagsplan: ren logikk (testes i tests/unit/dinners.test.ts).

import type { Dinner } from "@/lib/types";
import { addDays } from "@/lib/utils";

export const MAX_TITLE = 80;
export const MAX_INGREDIENTS = 40;

/** Én vare i arket «Ingredienser». */
export type Ingredient = { name: string; /** Har dere som regel hjemme (salt, olje …): ikke huket av. */ basis: boolean };

/** Retter og varer sammenlignes uten hensyn til store bokstaver og mellomrom. */
export function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("nb-NO");
}

export function weekDays(from: string, count = 7): string[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

/** Egne tidligere middager som forslag: oftest brukt først, så sist brukt. De som alt er planlagt, utelates. */
export function suggestDinners(history: Pick<Dinner, "day" | "title">[], planned: string[], max = 8): string[] {
  const skip = new Set(planned.map(nameKey));
  const seen = new Map<string, { title: string; last: string; count: number }>();
  for (const { day, title } of history) {
    const key = nameKey(title);
    if (skip.has(key)) continue;
    const prev = seen.get(key);
    if (!prev) seen.set(key, { title, last: day, count: 1 });
    else {
      prev.count += 1;
      if (day > prev.last) Object.assign(prev, { title, last: day });
    }
  }
  return [...seen.values()]
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
    .slice(0, max)
    .map((d) => d.title);
}

/** Varene sist gang retten ble handlet inn, hvis den har vært det. */
export function knownIngredients(
  history: Pick<Dinner, "day" | "title" | "ingredients" | "at_home">[],
  title: string
): Ingredient[] | null {
  const key = nameKey(title);
  const hit = history
    .filter((d) => nameKey(d.title) === key && d.ingredients.length > 0)
    .sort((a, b) => b.day.localeCompare(a.day))[0];
  if (!hit) return null;
  const atHome = new Set(hit.at_home.map(nameKey));
  return hit.ingredients.map((name) => ({ name, basis: atHome.has(nameKey(name)) }));
}

/** Fjerner tomme og like varer (første skrivemåte beholdes), og varer i `except`. */
export function uniqueNames(names: string[], except: string[] = []): string[] {
  const seen = new Set(except.map(nameKey));
  return names.flatMap((n) => {
    const name = n.trim().replace(/\s+/g, " ");
    const key = nameKey(name);
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [name];
  });
}
