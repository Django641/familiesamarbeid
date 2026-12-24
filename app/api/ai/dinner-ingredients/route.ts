import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { aiErrorMessage } from "@/lib/ai-route";
import { isAiConfigured, structuredCall } from "@/lib/anthropic";
import { db } from "@/lib/db";
import { people } from "@/lib/db/schema";
import { type Ingredient, MAX_INGREDIENTS, MAX_TITLE, uniqueNames } from "@/lib/dinners";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 60;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ingredients"],
  properties: {
    ingredients: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "basis"],
        properties: {
          name: { type: "string", description: "Varen slik den skrives på en handleliste, f.eks. «Kjøttdeig 400 g»" },
          basis: { type: "boolean", description: "true for basisvarer de fleste har hjemme (salt, pepper, olje, smør, mel, sukker)" },
        },
      },
    },
  },
} as const;

const Output = z.object({ ingredients: z.array(z.object({ name: z.string(), basis: z.boolean() })) });

/** Foreslår varer til en middag. Ingenting lagres: forslaget godkjennes i arket først. */
export async function POST(request: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: "Ikke autentisert" }, { status: 401 });
  if (!isAiConfigured()) return NextResponse.json({ error: "AI er ikke satt opp ennå (ANTHROPIC_API_KEY mangler)." }, { status: 503 });

  const input = z.object({ title: z.string().trim().min(1).max(MAX_TITLE) }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Skriv hva dere skal ha til middag." }, { status: 400 });

  try {
    const family = await db.select({ kind: people.kind }).from(people);
    const adults = family.filter((p) => p.kind === "voksen").length;
    const kids = family.length - adults;
    const raw = await structuredCall({
      system: `Du lager handleliste til en norsk hverdagsmiddag for ${adults} voksne og ${kids} barn. Du får navnet på retten og svarer med varene som trengs, slik de heter i en norsk dagligvarebutikk.

- Bruk vanlige norske snarveier (tacokrydder på pose, ferdig pizzadeig, pesto på glass) fremfor å lage alt fra bunnen.
- Ta med vanlig tilbehør til retten. Hold lista kort: som regel 4–10 varer.
- Ta bare med mengde når den er nyttig i butikken («Laksefilet 600 g»). Korte varenavn, én vare per linje.
- Er teksten ikke en matrett (f.eks. «ute» eller «hos mormor»), svar med tom liste.`,
      user: `Middag: ${input.data.title}`,
      schema: SCHEMA,
      onMeta: (meta) => console.log("dinner-ingredients", JSON.stringify(meta)),
    });
    const parsed = Output.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "AI-en klarte ikke å foreslå varer. Prøv igjen." }, { status: 502 });

    const basis = new Map(parsed.data.ingredients.map((i) => [i.name.trim().replace(/\s+/g, " "), i.basis]));
    const ingredients: Ingredient[] = uniqueNames([...basis.keys()].map((n) => n.slice(0, 120)))
      .slice(0, MAX_INGREDIENTS)
      .map((name) => ({ name, basis: basis.get(name) ?? false }));
    return NextResponse.json({ ingredients });
  } catch (error) {
    console.error("dinner-ingredients feilet", error);
    return NextResponse.json({ error: aiErrorMessage(error, "Klarte ikke å foreslå varer.") }, { status: 502 });
  }
}
