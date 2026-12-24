"use client";

import { useState } from "react";
import { Bell, BellOff, Check, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_NAME } from "@/lib/config";
import { usePush } from "@/lib/use-push";
import { cn } from "@/lib/utils";

import { sendTestPush, setEveningPush } from "./actions";

export function PushToggle({
  evening,
  partner,
}: {
  /** Vil ha «I morgen»-varselet. */
  evening: boolean;
  /** Den andre voksne, og om varsler er på hos dem. Null før de har laget konto. */
  partner: { name: string; on: boolean } | null;
}) {
  const { state, error, enable, disable } = usePush();
  const [test, setTest] = useState<{ sending: boolean; message: string | null; failed: boolean }>({
    sending: false,
    message: null,
    failed: false,
  });

  async function sendTest() {
    setTest({ sending: true, message: null, failed: false });
    const res = await sendTestPush().catch(() => ({ error: "Klarte ikke å sende. Sjekk nettet og prøv igjen." }));
    setTest({ sending: false, message: res.error ?? "Sendt. Varselet skal dukke opp nå.", failed: Boolean(res.error) });
  }

  return (
    <Card id="varsler" className="scroll-mt-20">
      <CardHeader>
        <CardTitle className="text-base">Push-varsler</CardTitle>
        <p className="text-xs text-[var(--color-muted)]">
          Få beskjed på denne telefonen når den andre skriver en beskjed eller legger inn noe nytt. Må slås på én gang på hver
          telefon.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {state === "loading" ? (
          <p className="text-sm text-[var(--color-muted)]">Sjekker …</p>
        ) : state === "ios_needs_install" ? (
          <p className="text-sm text-[var(--color-muted)]">
            På iPhone må appen først legges på Hjem-skjermen: trykk <strong>Del</strong> i Safari →{" "}
            <strong>Legg til på Hjem-skjerm</strong>, og åpne appen derfra.
          </p>
        ) : state === "unsupported" ? (
          <p className="text-sm text-[var(--color-muted)]">Denne nettleseren støtter ikke push-varsler.</p>
        ) : state === "denied" ? (
          <p className="text-sm text-[var(--color-muted)]">
            Varsler er blokkert for appen. På iPhone: åpne <strong>Innstillinger</strong> → <strong>Varslinger</strong> →{" "}
            <strong>{APP_NAME}</strong> og slå på <strong>Tillat varslinger</strong>. Åpne så appen på nytt.
          </p>
        ) : (
          <button
            type="button"
            onClick={state === "on" ? disable : enable}
            disabled={state === "working"}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] px-4 text-sm font-medium text-[var(--color-primary)] transition-colors hover:border-[var(--color-primary)] disabled:opacity-60"
          >
            {state === "working" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : state === "on" ? (
              <BellOff className="h-4 w-4" aria-hidden />
            ) : (
              <Bell className="h-4 w-4" aria-hidden />
            )}
            {state === "on" ? "Skru av varsler på denne enheten" : "Aktiver varsler på denne enheten"}
          </button>
        )}
        {state === "on" ? (
          <>
            <p className="text-xs text-[var(--color-success)]">✓ Varsler er på for denne enheten.</p>
            <Button type="button" variant="ghost" size="sm" onClick={sendTest} disabled={test.sending}>
              {test.sending ? "Sender …" : "Send meg et prøvevarsel"}
            </Button>
            {test.message ? (
              <p
                role={test.failed ? "alert" : "status"}
                className={cn("text-xs", test.failed ? "text-[var(--color-danger)]" : "text-[var(--color-muted)]")}
              >
                {test.message}
              </p>
            ) : null}
          </>
        ) : null}
        {error ? (
          <p role="alert" className="text-xs text-[var(--color-danger)]">
            {error}
          </p>
        ) : null}

        {partner ? (
          <p className="text-sm">
            {partner.on
              ? `✓ ${partner.name} har varsler på.`
              : `${partner.name} har ikke slått på varsler ennå, og får derfor ingen. Det gjøres her, på telefonen til ${partner.name}.`}
          </p>
        ) : null}

        <EveningToggle initial={evening} />
      </CardContent>
    </Card>
  );
}

function EveningToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    const next = !on;
    setOn(next);
    setError(null);
    try {
      const res = await setEveningPush(next);
      if (res.error) throw new Error(res.error);
    } catch {
      setOn(!next);
      setError("Klarte ikke å lagre. Sjekk nettet og prøv igjen.");
    }
  }

  return (
    <>
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        onClick={toggle}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl text-left"
      >
        <span
          aria-hidden
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2",
            on
              ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
              : "border-[var(--color-border)]"
          )}
        >
          {on ? <Check className="h-4 w-4" /> : null}
        </span>
        <span>
          <span className="block text-base font-medium">«I morgen» hver kveld kl. 19:45</span>
          <span className="block text-xs text-[var(--color-muted)]">
            Avtaler, ting som skal med, lekser, middag og vær. Gjelder bare deg.
          </span>
        </span>
      </button>
      {error ? (
        <p role="alert" className="text-xs text-[var(--color-danger)]">
          {error}
        </p>
      ) : null}
    </>
  );
}
