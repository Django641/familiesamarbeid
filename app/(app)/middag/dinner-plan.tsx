"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, ShoppingCart, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { UndoToast } from "@/components/ui/undo-toast";
import { knownIngredients, MAX_TITLE } from "@/lib/dinners";
import type { Dinner } from "@/lib/types";
import { useServerState } from "@/lib/use-server-state";
import { cn, dayLabel } from "@/lib/utils";

import { removeDinner, setDinner } from "./actions";
import { IngredientForm } from "./ingredient-form";

type Open = { day: string; view: "rediger" | "varer" } | null;

const OFFLINE = "Klarte ikke å lagre. Sjekk nettet og prøv igjen.";

export function DinnerPlan({
  days,
  todayKey,
  planned,
  history,
  suggestions,
  onList,
}: {
  days: string[];
  todayKey: string;
  planned: Dinner[];
  history: Dinner[];
  suggestions: string[];
  /** Varer som alt står på handlelista. */
  onList: string[];
}) {
  const [local, setLocal, track] = useServerState(planned);
  const [open, setOpen] = useState<Open>(null);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ message: string; run: () => void } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    []
  );

  const byDay = new Map(local.map((d) => [d.day, d]));
  const shown = showAll ? days : days.slice(0, 7);
  const current = open ? byDay.get(open.day) : undefined;

  /** Bytter ut (eller fjerner) dagens middag lokalt. */
  function put(day: string, dinner: Dinner | undefined) {
    setLocal((prev) => [...prev.filter((d) => d.day !== day), ...(dinner ? [dinner] : [])]);
  }

  /** `before` er det som vises igjen hvis lagringen feiler. */
  async function save(day: string, title: string, before: Dinner | undefined, items: Pick<Dinner, "ingredients" | "at_home">) {
    setError(null);
    setNotice(null);
    const now = new Date();
    put(day, { day, title, ...items, created_by: null, created_at: now, updated_at: now });
    try {
      const res = await track(setDinner(day, { title, ...items }));
      if (res.error) throw new Error(res.error);
    } catch {
      put(day, before);
      setError(OFFLINE);
    }
  }

  async function remove(dinner: Dinner) {
    setOpen(null);
    setError(null);
    put(dinner.day, undefined);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo({
      message: `«${dinner.title}» er fjernet`,
      run: () => {
        setUndo(null);
        void save(dinner.day, dinner.title, undefined, { ingredients: dinner.ingredients, at_home: dinner.at_home });
      },
    });
    undoTimer.current = setTimeout(() => setUndo(null), 8000);
    try {
      await track(removeDinner(dinner.day));
    } catch {
      put(dinner.day, dinner);
      setUndo(null);
      setError(OFFLINE);
    }
  }

  return (
    <>
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-[var(--color-success)]">
          {notice}
        </p>
      ) : null}

      <ul className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-sm">
        {shown.map((day) => {
          const dinner = byDay.get(day);
          const label = dayLabel(day, todayKey);
          return (
            <li key={day} className="flex items-center border-b border-[var(--color-border)] last:border-b-0">
              <button
                type="button"
                onClick={() => setOpen({ day, view: "rediger" })}
                className="flex min-h-16 min-w-0 flex-1 flex-col justify-center px-4 py-2 text-left"
              >
                <span
                  className={cn("text-xs font-medium", day === todayKey ? "text-[var(--color-primary)]" : "text-[var(--color-muted)]")}
                >
                  {label}
                </span>
                {dinner ? (
                  <span className="break-words">{dinner.title}</span>
                ) : (
                  <span className="flex items-center gap-1 text-[var(--color-muted)]">
                    <Plus className="h-4 w-4" aria-hidden /> Velg middag
                  </span>
                )}
              </button>
              {dinner ? (
                <button
                  type="button"
                  aria-label={`Legg varene til ${dinner.title} på handlelista`}
                  onClick={() => setOpen({ day, view: "varer" })}
                  className={cn(
                    "flex h-14 w-14 shrink-0 items-center justify-center",
                    dinner.ingredients.length > 0 ? "text-[var(--color-success)]" : "text-[var(--color-primary)]"
                  )}
                >
                  <ShoppingCart className="h-5 w-5" aria-hidden />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!showAll ? (
        <Button type="button" variant="ghost" onClick={() => setShowAll(true)}>
          Vis en uke til
        </Button>
      ) : null}

      <Sheet
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open?.view === "varer" ? `Varer til ${current?.title ?? "middagen"}` : open ? `Middag ${dayLabel(open.day, todayKey).toLowerCase()}` : "Middag"}
      >
        {open?.view === "rediger" ? (
          <DinnerForm
            key={open.day}
            dinner={current ?? null}
            suggestions={suggestions}
            onSave={(title) => {
              const { day } = open;
              setOpen(null);
              if (title !== current?.title) void save(day, title, current, { ingredients: [], at_home: [] });
            }}
            onRemove={current ? () => remove(current) : undefined}
          />
        ) : null}
        {open?.view === "varer" && current ? (
          <IngredientForm
            key={`${open.day}-${current.title}`}
            day={open.day}
            title={current.title}
            known={knownIngredients([current, ...history], current.title)}
            onList={onList}
            onDone={(added, items) => {
              setOpen(null);
              setError(null);
              put(open.day, { ...current, ...items });
              setNotice(added === 0 ? "Alt sto på handlelista fra før." : `${added === 1 ? "1 vare" : `${added} varer`} lagt på handlelista.`);
            }}
          />
        ) : null}
      </Sheet>

      <UndoToast message={undo?.message ?? null} onUndo={() => undo?.run()} />
    </>
  );
}

function DinnerForm({
  dinner,
  suggestions,
  onSave,
  onRemove,
}: {
  dinner: Dinner | null;
  suggestions: string[];
  onSave: (title: string) => void;
  onRemove?: () => void;
}) {
  const [title, setTitle] = useState(dinner?.title ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onSave(title.trim());
      }}
      className="flex flex-col gap-4"
    >
      <Input
        aria-label="Hva skal dere ha?"
        placeholder="Taco, laks i ovn, rester …"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={MAX_TITLE}
        autoComplete="off"
        enterKeyHint="done"
      />
      {suggestions.length > 0 ? (
        <div role="group" aria-label="Tidligere middager" className="flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSave(s)}
              className="min-h-11 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-sm font-medium"
            >
              {s}
            </button>
          ))}
        </div>
      ) : null}
      <Button type="submit" size="lg" disabled={!title.trim()}>
        Lagre
      </Button>
      {onRemove ? (
        <Button type="button" variant="ghost" className="text-[var(--color-danger)]" onClick={onRemove}>
          <Trash2 className="h-4 w-4" aria-hidden /> Fjern
        </Button>
      ) : null}
    </form>
  );
}
