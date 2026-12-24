import { and, desc, eq, gte, lt } from "drizzle-orm";

import { TopBar } from "@/components/top-bar";
import { db } from "@/lib/db";
import { dinners, shopping_items } from "@/lib/db/schema";
import { suggestDinners, weekDays } from "@/lib/dinners";
import { requireUser } from "@/lib/session";
import { addDays, osloDateKey } from "@/lib/utils";

import { DinnerPlan } from "./dinner-plan";

export const metadata = { title: "Middag" };

export default async function DinnerPage() {
  await requireUser();
  const todayKey = osloDateKey(new Date());
  const days = weekDays(todayKey, 14);
  const [rows, shopping] = await Promise.all([
    // Et halvt år tilbake: grunnlag for forslag og for varene fra sist.
    db
      .select()
      .from(dinners)
      .where(and(gte(dinners.day, addDays(todayKey, -180)), lt(dinners.day, addDays(todayKey, 14))))
      .orderBy(desc(dinners.day)),
    db.select({ name: shopping_items.name }).from(shopping_items).where(eq(shopping_items.status, "ma_kjopes")),
  ]);
  const planned = rows.filter((d) => d.day >= todayKey);

  return (
    <>
      <TopBar title="Middag" />
      <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-4">
        <DinnerPlan
          days={days}
          todayKey={todayKey}
          planned={planned}
          history={rows}
          suggestions={suggestDinners(rows, planned.map((d) => d.title))}
          onList={shopping.map((s) => s.name)}
        />
      </main>
    </>
  );
}
