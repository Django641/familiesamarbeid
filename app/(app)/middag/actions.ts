"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { dinners, shopping_items } from "@/lib/db/schema";
import { MAX_INGREDIENTS, MAX_TITLE, uniqueNames } from "@/lib/dinners";
import { notifyOthers } from "@/lib/push";
import { requireUser } from "@/lib/session";
import { sortGroceries } from "@/lib/shopping-ai";

type Result = { error?: string };

const Day = z.iso.date();
const Names = z.array(z.string().trim().min(1).max(120)).max(MAX_INGREDIENTS);
const DinnerInput = z.object({ title: z.string().trim().min(1).max(MAX_TITLE), ingredients: Names.optional(), at_home: Names.optional() });

/** Setter eller bytter middagen en dag. Varene følger bare med når en fjernet middag angres. */
export async function setDinner(day: string, input: z.input<typeof DinnerInput>): Promise<Result> {
  const user = await requireUser();
  const key = Day.safeParse(day);
  const parsed = DinnerInput.safeParse(input);
  if (!key.success || !parsed.success) return { error: "Skriv hva dere skal ha." };
  const { title, ingredients = [], at_home = [] } = parsed.data;
  await db
    .insert(dinners)
    .values({ day: key.data, title, ingredients, at_home, created_by: user.id })
    .onConflictDoUpdate({ target: dinners.day, set: { title, ingredients, at_home, updated_at: new Date() } });
  revalidatePath("/", "layout");
  return {};
}

export async function removeDinner(day: string): Promise<Result> {
  await requireUser();
  await db.delete(dinners).where(eq(dinners.day, Day.parse(day)));
  revalidatePath("/", "layout");
  return {};
}

const ShopInput = z.object({
  day: Day,
  /** Retten arket ble åpnet for. Har den andre byttet middag imens, stoppes det her. */
  title: z.string().max(MAX_TITLE),
  /** Varene som skal på handlelista. */
  buy: Names,
  /** Alle varene i arket, også dem dere har hjemme. Huskes til neste gang retten planlegges. */
  all: Names,
  at_home: Names,
});

/** Legger godkjente ingredienser på handlelista. Varer som alt står der, legges ikke til på nytt. */
export async function shopForDinner(input: z.input<typeof ShopInput>): Promise<Result & { added?: number }> {
  const user = await requireUser();
  const parsed = ShopInput.safeParse(input);
  if (!parsed.success) return { error: "Ugyldige varer." };
  const { day, title } = parsed.data;

  const result = await db.transaction(async (tx) => {
    const [dinner] = await tx
      .update(dinners)
      .set({ ingredients: uniqueNames(parsed.data.all), at_home: uniqueNames(parsed.data.at_home) })
      .where(and(eq(dinners.day, day), eq(dinners.title, title)))
      .returning({ title: dinners.title });
    if (!dinner) return null;
    const wanted = uniqueNames(parsed.data.buy);
    if (wanted.length === 0) return { title: dinner.title, added: 0 };
    const existing = await tx
      .select({ name: shopping_items.name })
      .from(shopping_items)
      .where(eq(shopping_items.status, "ma_kjopes"));
    const names = uniqueNames(wanted, existing.map((e) => e.name));
    if (names.length > 0) {
      await tx.insert(shopping_items).values(names.map((name) => ({ name, category: "dagligvare" as const, created_by: user.id })));
    }
    return { title: dinner.title, added: names.length };
  });
  if (!result) return { error: "Middagen er endret i mellomtiden. Lukk og åpne på nytt." };

  if (result.added > 0) {
    after(async () => {
      await Promise.all([
        notifyOthers(
          user.id,
          `la ${result.added === 1 ? "1 vare" : `${result.added} varer`} til «${result.title}» på handlelista`,
          "/handleliste",
          "shopping"
        ),
        resortIfSorted(),
      ]);
    });
  }
  revalidatePath("/", "layout");
  return { added: result.added };
}

/** Er lista AI-sortert, sorteres den på nytt i ett kall, i stedet for ett kall per ny vare. */
async function resortIfSorted() {
  const [sorted] = await db.select({ id: shopping_items.id }).from(shopping_items).where(isNotNull(shopping_items.sort_order)).limit(1);
  if (!sorted) return;
  try {
    const { error } = await sortGroceries();
    if (error) console.error("sort-shopping etter middag feilet", error);
  } catch (error) {
    console.error("sort-shopping etter middag feilet", error);
  }
}
