// Radtyper avledet fra Drizzle-skjemaet (lib/db/app-schema.ts). Kun typer — trygt i klientkode.
import type {
  dinners,
  documents,
  events,
  homework_items,
  homework_weeks,
  messages,
  people,
  shopping_items,
  tasks,
} from "@/lib/db/app-schema";

export type Person = typeof people.$inferSelect;
export type CalendarEvent = typeof events.$inferSelect;
export type ShoppingItem = typeof shopping_items.$inferSelect;
export type ShoppingStatus = ShoppingItem["status"];
export type Task = typeof tasks.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
export type HomeworkWeek = typeof homework_weeks.$inferSelect;
export type HomeworkItem = typeof homework_items.$inferSelect;
export type Dinner = typeof dinners.$inferSelect;
export type HomeworkKind = HomeworkItem["kind"];
export type HomeworkSource = HomeworkItem["source"];
