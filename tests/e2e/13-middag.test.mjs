// Middagsplanen: velg middag, godkjenn varer, legg dem på handlelista. Og skoleruta fra migrasjonen.

import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, test } from "node:test";

import { alert, aiRequests, launch, loggedIn, nextAiResponse, osloDay, resetAi, sql, trackErrors, waitUntil } from "./helpers.mjs";

let browser;
let page;
let errors;

const cleanup = async () => {
  await sql("delete from dinners");
  await sql("delete from shopping_items where name in ('M-Lefser', 'M-Mais', 'M-Olje', 'M-Rømme', 'M-Laks')");
};

before(async () => {
  browser = await launch();
  await cleanup();
  await resetAi();
  ({ page } = await loggedIn(browser));
  errors = trackErrors(page);
});

after(async () => {
  try {
    assert.deepEqual(errors, [], "ingen JavaScript-feil i siden");
  } finally {
    await cleanup();
    await browser?.close();
  }
});

const row = (label) => page.getByRole("main").getByRole("listitem").filter({ hasText: label });
const names = async () => (await sql("select name from shopping_items where name like 'M-%' order by name")).map((r) => r.name);

test("fra Hjem til planen, og middagen vises på Hjem", async () => {
  await page.goto("/hjem");
  await page.getByRole("link", { name: /Middag i (dag|morgen)/ }).click();
  await page.waitForURL(/\/middag/);
  for (const label of ["I dag", "I morgen"]) {
    await row(label).getByRole("button", { name: /Velg middag/ }).click();
    await page.getByLabel("Hva skal dere ha?").fill("Taco");
    await page.getByRole("button", { name: "Lagre" }).click();
    await row(label).getByText("Taco").waitFor();
  }
  await waitUntil(async () => (await sql("select 1 from dinners where title = 'Taco'")).length === 2, "to middager lagret");
  await page.goto("/hjem");
  await page.getByRole("link", { name: /Middag i (dag|morgen): Taco/ }).waitFor();
});

test("varene godkjennes før de havner på handlelista: basisvarer og det som står der, er ikke huket av", async () => {
  await sql("insert into shopping_items (name) values ('M-Mais')");
  await nextAiResponse({
    kind: "ingredients",
    output: {
      ingredients: [
        { name: "M-Lefser", basis: false },
        { name: "M-Mais", basis: false },
        { name: "M-Olje", basis: true },
      ],
    },
  });
  await page.goto("/middag");
  await row("I dag").getByRole("button", { name: "Legg varene til Taco på handlelista" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("checkbox", { name: "M-Lefser", checked: true }).waitFor();
  await sheet.getByRole("checkbox", { name: /M-Mais.*Står på lista/, checked: false }).waitFor();
  await sheet.getByRole("checkbox", { name: "M-Olje", checked: false }).waitFor();
  assert.deepEqual(await names(), ["M-Mais"], "ingenting er lagt til ennå");

  await sheet.getByLabel("Legg til en vare til").fill("M-Rømme");
  await page.keyboard.press("Enter");
  await sheet.getByRole("button", { name: "Legg 2 varer på handlelista" }).click();
  await page.getByText("2 varer lagt på handlelista.").waitFor();
  assert.deepEqual(await names(), ["M-Lefser", "M-Mais", "M-Rømme"]);
});

test("samme rett igjen: varene huskes, uten nytt AI-kall", async () => {
  const before = (await aiRequests()).filter((r) => r.kind === "ingredients").length;
  await page.goto("/middag");
  await row("I morgen").getByRole("button", { name: "Legg varene til Taco på handlelista" }).click();
  await page.getByRole("dialog").getByRole("checkbox", { name: "M-Olje", checked: false }).waitFor(); // hadde dere hjemme sist
  assert.equal((await aiRequests()).filter((r) => r.kind === "ingredients").length, before);
  await page.getByRole("dialog").getByRole("button", { name: "Lukk" }).click();
});

test("AI nede: varene kan skrives inn for hånd", async () => {
  await sql("update dinners set title = 'Laks', ingredients = '{}', at_home = '{}' where day = $1", [osloDay(1)]);
  // SDK-en prøver på nytt ved 5xx; 400 gir feilen med en gang.
  await nextAiResponse({ kind: "ingredients", status: 400, errorType: "invalid_request_error" });
  await page.goto("/middag");
  await row("I morgen").getByRole("button", { name: "Legg varene til Laks på handlelista" }).click();
  await alert(page).filter({ hasText: "Klarte ikke å foreslå varer" }).waitFor();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Legg til en vare til").fill("M-Laks");
  await page.keyboard.press("Enter");
  await sheet.getByRole("button", { name: "Legg 1 vare på handlelista" }).click();
  await page.getByText("1 vare lagt på handlelista.").waitFor();
  assert.ok((await names()).includes("M-Laks"));
});

test("egen vare skrevet mens AI-en tenker, beholdes, og knappen venter på svaret", async () => {
  await sql("insert into dinners (day, title) values ($1, 'Suppe')", [osloDay(2)]);
  await nextAiResponse({ kind: "ingredients", delayMs: 1500, output: { ingredients: [{ name: "M-Lefser", basis: true }] } });
  await page.goto("/middag");
  await page.getByRole("button", { name: "Legg varene til Suppe på handlelista" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Legg til en vare til").fill("M-Egen");
  await page.keyboard.press("Enter");
  assert.equal(await sheet.getByRole("button", { name: "Legg 1 vare på handlelista" }).isDisabled(), true);
  await sheet.getByRole("checkbox", { name: "M-Lefser" }).waitFor();
  await sheet.getByRole("checkbox", { name: "M-Egen", checked: true }).waitFor();
  assert.equal(await sheet.getByRole("button", { name: "Legg 1 vare på handlelista" }).isDisabled(), false);
  await sheet.getByRole("button", { name: "Lukk" }).click();
});

test("angre uten nett viser ikke en middag som ikke er lagret", async () => {
  await row("I morgen").getByRole("button", { name: /Laks/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Fjern" }).click();
  await waitUntil(async () => (await sql("select 1 from dinners where title = 'Laks'")).length === 0, "fjernet");
  const fail = (route) => (route.request().method() === "POST" ? route.abort() : route.fallback());
  await page.route("**/middag", fail);
  await page.getByRole("button", { name: "Angre" }).click();
  await alert(page).filter({ hasText: "Klarte ikke å lagre" }).waitFor();
  assert.equal(await page.getByRole("main").getByText("Laks").count(), 0);
  await page.unroute("**/middag", fail);
  await sql("insert into dinners (day, title, ingredients) values ($1, 'Laks', $2)", [osloDay(1), ["M-Laks"]]);
  await page.reload();
});

test("fjern middag og angre", async () => {
  await row("I morgen").getByRole("button", { name: /Laks/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Fjern" }).click();
  await waitUntil(async () => (await sql("select 1 from dinners where title = 'Laks'")).length === 0, "fjernet");
  await page.getByRole("button", { name: "Angre" }).click();
  await waitUntil(async () => (await sql("select ingredients from dinners where title = 'Laks'"))[0]?.ingredients[0] === "M-Laks", "tilbake med varene");
});

test("skoleruta legges inn med riktige datoer, og hopper over ferier dere har skrevet inn selv", async () => {
  const seed = fs.readFileSync("drizzle/0007_skolerute.sql", "utf8");
  const mark = "Fra Oslo kommunes skolerute%";
  try {
    await sql(
      "insert into events (title, category, all_day, starts_at, ends_at) values ('Vinterferie i Hemsedal', 'reise', true, '2027-02-20T00:00+01', '2027-02-27T00:00+01')"
    );
    await sql(seed);
    const rows = await sql(
      `select title, to_char(starts_at at time zone 'Europe/Oslo', 'YYYY-MM-DD HH24:MI') as first,
              to_char(ends_at at time zone 'Europe/Oslo', 'YYYY-MM-DD HH24:MI') as last, cardinality(person_ids) as kids
       from events where description like $1 order by starts_at`,
      [mark]
    );
    assert.equal(rows.length, 18);
    assert.ok(!rows.some((r) => r.title === "Vinterferie" && r.first.startsWith("2027")));
    // Påsken går over sommertidsskiftet 28. mars.
    const easter = rows.find((r) => r.title === "Påskeferie");
    assert.deepEqual(easter, { title: "Påskeferie", first: "2027-03-22 00:00", last: "2027-03-30 00:00", kids: 2 });
    await sql(seed);
    assert.equal((await sql("select 1 from events where description like $1", [mark])).length, 18, "ingen dobbeltrader");
  } finally {
    await sql("delete from events where description like $1 or title = 'Vinterferie i Hemsedal'", [mark]);
  }
});
