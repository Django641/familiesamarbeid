"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type Ingredient, MAX_INGREDIENTS, nameKey, uniqueNames } from "@/lib/dinners";
import { cn } from "@/lib/utils";

import { shopForDinner } from "./actions";

type Row = { name: string; checked: boolean; onList: boolean };

/** Varene til en middag: fra sist gang, ellers forslag fra AI. Ingenting havner på handlelista uten trykk på knappen. */
export function IngredientForm({
  day,
  title,
  known,
  onList,
  onDone,
}: {
  day: string;
  title: string;
  known: Ingredient[] | null;
  onList: string[];
  onDone: (added: number, items: { ingredients: string[]; at_home: string[] }) => void;
}) {
  const listed = new Set(onList.map(nameKey));
  const toRow = ({ name, basis }: Ingredient): Row => {
    const there = listed.has(nameKey(name));
    return { name, checked: !basis && !there, onList: there };
  };

  const [rows, setRows] = useState<Row[]>(known?.map(toRow) ?? []);
  const [extra, setExtra] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const toRowRef = useRef(toRow);
  toRowRef.current = toRow;

  // Låst ved åpning: legger den andre inn varene imens, skal ikke arket bytte innhold.
  const [fetchNeeded] = useState(known === null);
  const [loading, setLoading] = useState(fetchNeeded);
  useEffect(() => {
    if (!fetchNeeded) return;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/ai/dinner-ingredients", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title }),
          signal: controller.signal,
        });
        const data = (await res.json()) as { ingredients?: Ingredient[]; error?: string };
        if (!res.ok || !data.ingredients) throw new Error(data.error);
        const found = data.ingredients.map((i) => toRowRef.current(i));
        // Behold det som er skrevet inn for hånd mens AI-en tenkte.
        setRows((prev) => {
          const own = new Set(prev.map((r) => nameKey(r.name)));
          return [...found.filter((r) => !own.has(nameKey(r.name))), ...prev];
        });
      } catch (e) {
        if (controller.signal.aborted) return;
        setError(e instanceof Error && e.message && !(e instanceof TypeError) ? e.message : "Fikk ikke hentet forslag. Sjekk nettet.");
      }
      if (!controller.signal.aborted) setLoading(false);
    }
    void load();
    return () => controller.abort();
  }, [fetchNeeded, title, attempt]);

  const chosen = rows.filter((r) => r.checked).map((r) => r.name);

  function addOwn(e: React.FormEvent) {
    e.preventDefault();
    const [name] = uniqueNames([extra], rows.map((r) => r.name));
    setExtra("");
    if (name) setRows((prev) => [...prev, { name, checked: true, onList: false }]);
  }

  async function submit() {
    setSaving(true);
    setError(null);
    const ingredients = rows.map((r) => r.name);
    const at_home = rows.filter((r) => !r.checked && !r.onList).map((r) => r.name);
    try {
      const res = await shopForDinner({ day, title, buy: chosen, all: ingredients, at_home });
      if (res.error) {
        setSaving(false);
        setError(res.error);
        return;
      }
      onDone(res.added ?? 0, { ingredients, at_home });
    } catch {
      setSaving(false);
      setError("Klarte ikke å legge varene på handlelista. Prøv igjen.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {loading ? (
        <p role="status" className="flex items-center gap-2 py-4 text-sm text-[var(--color-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Finner varene …
        </p>
      ) : rows.length === 0 && !error ? (
        <p className="text-sm text-[var(--color-muted)]">Ingen forslag til denne. Skriv varene selv.</p>
      ) : null}
      {rows.length > 0 ? (
        <ul className="flex flex-col" aria-label="Varer">
          {rows.map((row) => (
            <li key={row.name}>
              <button
                type="button"
                role="checkbox"
                aria-checked={row.checked}
                onClick={() => setRows((prev) => prev.map((r) => (r.name === row.name ? { ...r, checked: !r.checked } : r)))}
                className="flex min-h-12 w-full items-center gap-3 text-left"
              >
                <span
                  aria-hidden
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2",
                    row.checked
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                      : "border-[var(--color-border)]"
                  )}
                >
                  {row.checked ? <Check className="h-4 w-4" /> : null}
                </span>
                <span className="min-w-0 flex-1 break-words">{row.name}</span>
                {row.onList ? <span className="shrink-0 text-xs text-[var(--color-muted)]">Står på lista</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <div className="flex items-center gap-3">
          <p role="alert" className="min-w-0 flex-1 text-sm text-[var(--color-danger)]">
            {error}
          </p>
          {fetchNeeded && rows.length === 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Prøv igjen
            </Button>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={addOwn} className="flex gap-2">
        <Input
          aria-label="Legg til en vare til"
          placeholder="En vare til …"
          value={extra}
          onChange={(e) => setExtra(e.target.value)}
          maxLength={120}
          autoComplete="off"
          enterKeyHint="done"
        />
        <Button
          type="submit"
          size="icon"
          variant="secondary"
          className="h-12 w-12 shrink-0"
          aria-label="Legg til"
          disabled={!extra.trim() || rows.length >= MAX_INGREDIENTS}
        >
          <Plus className="h-5 w-5" aria-hidden />
        </Button>
      </form>

      <Button type="button" size="lg" onClick={submit} disabled={loading || saving || chosen.length === 0}>
        {saving ? "Legger til …" : chosen.length === 1 ? "Legg 1 vare på handlelista" : `Legg ${chosen.length} varer på handlelista`}
      </Button>
    </div>
  );
}
