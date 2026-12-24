import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { eveningMessage, type EveningInput, inEveningWindow } from "@/lib/evening";

import { event } from "./helpers";

const people = [
  { id: "mia", name: "Mia" },
  { id: "noa", name: "Noa" },
];
const base: EveningInput = { tomorrow: "2027-01-15", events: [], people, homework: [], tasks: [], dinner: null, weather: null };
const weather = { label: "I morgen", emoji: "🌧️", min: 2, max: 6, precipitation: 7.6 };

describe("eveningMessage", () => {
  test("samler avtaler, lekser, frister, middag og vær", () => {
    const message = eveningMessage({
      ...base,
      events: [
        event("Fotball", "2027-01-15T17:15", "2027-01-15T18:30", { people: ["noa"] }),
        event("🩳 Gymtøy", "2027-01-15", null, { people: ["mia"] }),
        event("Annen dag", "2027-01-16", null),
      ],
      homework: ["Mia"],
      tasks: [{ title: "Betal AKS" }],
      dinner: "Taco",
      weather,
    });
    assert.deepEqual(message, {
      title: "I morgen, fredag",
      body: "🩳 Gymtøy (Mia)\n17:15–18:30 Fotball (Noa)\nLekser igjen: Mia\nFrist: Betal AKS\nMiddag: Taco\n🌧️ 2 til 6°, 8 mm nedbør",
    });
  });

  test("ingenting i morgen → ikke noe varsel, selv om været er kjent", () => {
    assert.equal(eveningMessage({ ...base, weather }), null);
  });

  test("ferier nevnes når de starter og på siste dag, ikke hver kveld", () => {
    const events = [event("Vinterferie", "2027-02-22", "2027-02-26", { people: ["mia", "noa"] })];
    assert.equal(eveningMessage({ ...base, events, tomorrow: "2027-02-22" })?.body, "Vinterferie");
    assert.equal(eveningMessage({ ...base, events, tomorrow: "2027-02-24" }), null);
    assert.equal(eveningMessage({ ...base, events, tomorrow: "2027-02-26" })?.body, "Vinterferie – siste dag");
  });

  test("mange avtaler kortes ned", () => {
    const events = Array.from({ length: 7 }, (_, i) => event(`A${i}`, `2027-01-15T1${i}:00`, null));
    assert.match(eveningMessage({ ...base, events })!.body, /A4\n\+ 2 til i kalenderen$/);
  });
});

test("varselet sendes om kvelden, også litt forsinket, men aldri om natta", () => {
  assert.equal(inEveningWindow("19:45"), true);
  assert.equal(inEveningWindow("21:59"), true);
  assert.equal(inEveningWindow("18:45"), false);
  assert.equal(inEveningWindow("02:10"), false);
});
