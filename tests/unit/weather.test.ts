import assert from "node:assert/strict";
import { test } from "node:test";

import { osloToIso } from "@/lib/utils";
import { type MetTimeseriesEntry, toDays } from "@/lib/weather";

const at = (date: string, temp: number): MetTimeseriesEntry => ({
  time: osloToIso(date, "12:00"),
  data: { instant: { details: { air_temperature: temp } }, next_6_hours: { summary: { symbol_code: "cloudy" } } },
});

// Svaret mellomlagres: første åpning om morgenen kan få det som ble hentet i går kveld.
test("gårsdagen i et gammelt svar droppes, og «I dag» følger klokka", () => {
  const series = [at("2026-12-22", 1), at("2026-12-23", 2), at("2026-12-24", 3), at("2026-12-25", 4)];
  const days = toDays(series, new Date(osloToIso("2026-12-23", "07:00")));
  assert.deepEqual(
    days.map((d) => [d.label, d.max]),
    [
      ["I dag", 2],
      ["I morgen", 3],
      ["Fredag", 4],
    ]
  );
});

test("svar med bare gamle dager gir ingen værmelding", () => {
  assert.deepEqual(toDays([at("2026-12-20", 1)], new Date(osloToIso("2026-12-23", "07:00"))), []);
});
