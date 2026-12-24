"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

import { Button, buttonClass } from "@/components/ui/button";
import { usePush } from "@/lib/use-push";

const DISMISSED = "varsler-ikke-na";

/** Tilbyr varsler på telefoner der de ikke er slått på. Ellers oppdager ingen at beskjeder kommer stille. */
export function PushPrompt() {
  const { state, error, enable } = usePush();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISSED) !== null);
    } catch {
      setDismissed(false);
    }
  }, []);

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {} // vises igjen neste gang
  }

  // Blokkert, eller åpnet i Safari i stedet for fra Hjem-skjermen: forklaringen står i Innstillinger.
  const needsHelp = state === "denied" || state === "ios_needs_install";
  if (dismissed || (state !== "off" && state !== "working" && !needsHelp)) return null;
  return (
    <section
      aria-label="Varsler"
      className="flex flex-col gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-sm"
    >
      <p className="flex items-start gap-2 text-sm">
        <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden />
        Du får ikke varsler om nye beskjeder på denne enheten.
      </p>
      <div className="flex gap-2">
        {needsHelp ? (
          <Link href="/innstillinger#varsler" className={buttonClass("default", "sm")}>
            Se hvordan
          </Link>
        ) : (
          <Button type="button" size="sm" onClick={enable} disabled={state === "working"}>
            Slå på varsler
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" onClick={dismiss}>
          Ikke nå
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-[var(--color-danger)]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
