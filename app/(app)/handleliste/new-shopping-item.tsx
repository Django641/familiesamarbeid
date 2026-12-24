"use client";

import { useRef, useState } from "react";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";

import { addShoppingItem } from "./actions";

type Category = "dagligvare" | "annet";
type NewItem = { id: string; name: string; category: Category; store: string };

/** Legg til vare: ett felt + Enter. Feltet tømmes med en gang, så man kan skrive neste vare. */
export function NewShoppingItem() {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<Category>("dagligvare");
  const [store, setStore] = useState("");
  /** Varer som ikke ble lagret (f.eks. uten dekning i butikken). Blir stående så lenge siden er åpen. */
  const [failed, setFailed] = useState<NewItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setName("");
    inputRef.current?.focus();
    await add({ id: crypto.randomUUID(), name: trimmed, category, store });
  }

  async function add(item: NewItem) {
    try {
      const result = await addShoppingItem(item); // kaster uten nett
      if (!result.error) return;
    } catch {}
    setFailed((prev) => [...prev, item]);
  }

  function retry() {
    setFailed([]);
    for (const item of failed) add(item);
  }

  return (
    <form onSubmit={submit} className="mb-5 flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          aria-label="Ny vare"
          placeholder={category === "dagligvare" ? "Melk, brød, bananer …" : "Lyspærer, gave, maling …"}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          enterKeyHint="send"
          autoComplete="off"
        />
        <Button type="submit" size="icon" className="h-12 w-12 shrink-0" aria-label="Legg til vare" disabled={!name.trim()}>
          <Plus className="h-6 w-6" aria-hidden />
        </Button>
      </div>
      <Segmented
        label="Kategori"
        value={category}
        onChange={setCategory}
        options={[
          { value: "dagligvare", label: "Dagligvare" },
          { value: "annet", label: "Annet" },
        ]}
      />
      {category === "annet" ? (
        <Input
          aria-label="Butikk"
          placeholder="Butikk (valgfritt), f.eks. Clas Ohlson"
          value={store}
          onChange={(e) => setStore(e.target.value)}
          maxLength={60}
          autoComplete="off"
        />
      ) : null}
      {failed.length > 0 ? (
        <div className="flex items-center gap-3">
          <p role="alert" className="min-w-0 flex-1 text-sm break-words text-[var(--color-danger)]">
            Ikke lagret: {failed.map((i) => i.name).join(", ")}. Sjekk nettet.
          </p>
          <Button type="button" variant="outline" onClick={retry}>
            Prøv igjen
          </Button>
        </div>
      ) : null}
    </form>
  );
}
