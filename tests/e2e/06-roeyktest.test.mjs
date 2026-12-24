// Røyktest for handleliste, gjøremål og beskjeder — og live-synk mellom to telefoner.

import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { PARTNER } from "./fixtures.mjs";
import { aiRequests, alert, launch, loggedIn, nextAiResponse, oslo, osloDay, resetAi, sql, trackErrors, waitUntil } from "./helpers.mjs";

/** Venter til server-actionen er lagret, så en reload ikke avbryter den. */
const saved = (query, params, what) => waitUntil(async () => (await sql(query, params)).length > 0, what);

let browser;
let context;
let page;
let errors;

before(async () => {
  browser = await launch();
  ({ context, page } = await loggedIn(browser));
  errors = trackErrors(page);
  await resetAi();
});

after(async () => {
  try {
    assert.deepEqual(errors, [], "ingen JavaScript-feil i siden");
  } finally {
    await browser?.close();
  }
});

test("værkortet: tosifrede minusgrader går ikke inn i hverandre", async () => {
  const size = page.viewportSize();
  try {
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/hjem");
      const table = page.getByRole("table", { name: "Værmelding" });
      await table.getByText("-14°").first().waitFor();
      const outside = await table.evaluate((t) =>
        [...t.querySelectorAll("td, tbody th")].flatMap((cell) => {
          const box = cell.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(cell);
          const text = range.getBoundingClientRect();
          return text.left < box.left - 0.5 || text.right > box.right + 0.5 ? [`${cell.textContent}: ${Math.round(text.width)} av ${Math.round(box.width)} px`] : [];
        })
      );
      assert.deepEqual(outside, [], `alt får plass i sin egen rute på ${width} px`);
    }
  } finally {
    await page.setViewportSize(size);
  }
});

test("handleliste: legg til, sorter med (falsk) AI, kryss av og rydd", async () => {
  await page.goto("/handleliste");
  for (const name of ["Kaffe", "Melk", "Brød"]) {
    await page.getByLabel("Ny vare").fill(name);
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: `Rediger ${name}` }).waitFor();
  }

  await page.getByRole("button", { name: "Sorter som i butikken" }).click();
  await waitUntil(async () => (await aiRequests()).some((r) => r.kind === "ordered"), "sorteringskall til Claude");
  const sort = (await aiRequests()).find((r) => r.kind === "ordered");
  for (const name of ["Kaffe", "Melk", "Brød"]) assert.match(sort.text, new RegExp(`\\d+\\. ${name}`));
  await page.getByRole("button", { name: "Sorter som i butikken" }).waitFor(); // ferdig («Sorterer …» borte)

  await page.getByRole("button", { name: "Melk: marker som kjøpt" }).click();
  await page.getByRole("button", { name: "Melk: marker som ikke kjøpt" }).waitFor();
  await page.getByRole("button", { name: /Rydd bort kjøpte \(1\)/ }).click();
  await page.getByRole("button", { name: "Rediger Melk" }).waitFor({ state: "detached" });
  await waitUntil(async () => (await sql("select 1 from shopping_items where name = 'Melk'")).length === 0, "Melk ryddet bort i databasen");
  await page.reload();
  await page.getByRole("button", { name: "Rediger Kaffe" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Rediger Melk" }).count(), 0);
});

test("handleliste: avkrysning lagres mens AI-en fortsatt sorterer", async () => {
  await nextAiResponse({ kind: "ordered", output: { ordered: [2, 1] }, delayMs: 4000 });
  await page.getByRole("button", { name: "Sorter som i butikken" }).click();
  const sorting = page.getByRole("button", { name: "Sorterer …" });
  await sorting.waitFor();
  await page.getByRole("button", { name: "Kaffe: marker som kjøpt" }).click();
  await saved("select 1 from shopping_items where name = 'Kaffe' and status = 'kjopt'", [], "avkrysningen lagret");
  await page.getByLabel("Ny vare").fill("Te");
  await page.keyboard.press("Enter");
  await saved("select 1 from shopping_items where name = 'Te'", [], "ny vare lagret");
  assert.equal(await sorting.count(), 1, "sorteringen er ikke ferdig ennå");
  await page.getByRole("button", { name: "Sorter som i butikken" }).waitFor();
  // Te kom til mens AI-en sorterte: plasseres én gang da, og på nytt i den ferdige rekkefølgen.
  const placed = async () => (await aiRequests()).filter((r) => r.kind === "place_after" && r.text.endsWith("Ny vare: Te"));
  await waitUntil(async () => (await placed()).length === 2, "Te plassert på nytt");
  assert.match((await placed())[1].text, /1\. Brød\n2\. Kaffe/);
  await saved("select 1 from shopping_items where name = 'Te' and sort_order is not null", [], "Te har fått plass");
  await sql("delete from shopping_items where name = 'Te'");
  assert.deepEqual(
    (await sql("select name, status from shopping_items where category = 'dagligvare' order by sort_order")).map((r) => `${r.name} ${r.status}`),
    ["Brød ma_kjopes", "Kaffe kjopt"]
  );
  await page.getByRole("button", { name: "Kaffe: marker som ikke kjøpt" }).click();
  await saved("select 1 from shopping_items where name = 'Kaffe' and status = 'ma_kjopes'", [], "avkrysningen fjernet");
});

test("handleliste: varer skrevet uten nett blir stående og kan sendes på nytt", async () => {
  await context.setOffline(true);
  for (const name of ["Smør", "Ost"]) {
    await page.getByLabel("Ny vare").fill(name);
    await page.keyboard.press("Enter");
  }
  await alert(page).filter({ hasText: "Ikke lagret: Smør, Ost" }).waitFor();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Prøv igjen" }).click();
  for (const name of ["Smør", "Ost"]) await page.getByRole("button", { name: `Rediger ${name}` }).waitFor();
  assert.equal(await page.getByText("Ikke lagret").count(), 0);
  await sql("delete from shopping_items where name in ('Smør', 'Ost')");
});

test("handleliste: «Prøv igjen» gir ikke dobbel vare når bare svaret forsvant", async () => {
  const loseAnswer = async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await route.fetch(); // serveren lagrer …
    await route.abort(); // … men telefonen mister dekningen før svaret
  };
  await page.route("**/handleliste", loseAnswer);
  await page.getByLabel("Ny vare").fill("Rømme");
  await page.keyboard.press("Enter");
  await alert(page).filter({ hasText: "Ikke lagret: Rømme" }).waitFor();
  await page.unroute("**/handleliste", loseAnswer);
  await page.getByRole("button", { name: "Prøv igjen" }).click();
  await page.getByText("Ikke lagret").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Rediger Rømme" }).waitFor();
  await page.waitForLoadState("networkidle").catch(() => {});
  assert.equal((await sql("select 1 from shopping_items where name = 'Rømme'")).length, 1);
  await sql("delete from shopping_items where name = 'Rømme'");
});

test("handleliste: ny vare synes på den andre telefonen uten å laste på nytt", async () => {
  const other = await loggedIn(browser, PARTNER);
  const otherErrors = trackErrors(other.page);
  await other.page.goto("/handleliste");
  await other.page.getByRole("button", { name: "Rediger Kaffe" }).waitFor();

  await page.getByLabel("Ny vare").fill("Egg");
  await page.keyboard.press("Enter");
  // Live-synk spør hvert 5. sekund.
  await other.page.getByRole("button", { name: "Rediger Egg" }).waitFor({ timeout: 15_000 });
  assert.deepEqual(otherErrors, []);
  await other.context.close();
});

test("gjøremål: legg til med person og frist, gjort, angre, gjort", async () => {
  const title = "Signere skjema for skoletur";
  await page.goto("/gjoremal");
  await page.getByLabel("Nytt gjøremål").fill(title);
  await page.getByRole("group", { name: "Hvem tar det?" }).getByRole("button", { name: "Mia" }).click();
  await page.getByRole("group", { name: "Frist" }).getByRole("button", { name: "I morgen" }).click();
  await page.getByRole("button", { name: "Legg til", exact: true }).click();
  const markDone = page.getByRole("button", { name: `Marker «${title}» som gjort` });
  await markDone.click();
  await page.getByRole("status").filter({ hasText: `«${title}» er gjort` }).waitFor();
  await page.getByRole("button", { name: "Angre" }).click();
  await markDone.waitFor();

  await markDone.click();
  await markDone.waitFor({ state: "detached" });
  await saved("select 1 from tasks where title = $1 and done", [title], "gjøremålet lagret som gjort");
  await page.reload();
  await page.getByRole("button", { name: /^Gjort/ }).click();
  await page.getByRole("button", { name: `Marker «${title}» som ikke gjort` }).waitFor();
});

test("beskjeder: send og se beskjeden etter reload", async () => {
  await page.goto("/beskjeder");
  await page.getByLabel("Ny beskjed").fill("Husk gymtøy til Noa på torsdag");
  await page.getByRole("button", { name: "Send" }).click();
  const list = page.getByRole("list", { name: "Beskjeder" });
  await list.getByText("Husk gymtøy til Noa på torsdag").waitFor();
  await saved("select 1 from messages where body = $1", ["Husk gymtøy til Noa på torsdag"], "beskjeden lagret");
  await page.reload();
  await list.getByText("Husk gymtøy til Noa på torsdag").waitFor();
});

test("hjem viser dagens oversikt uten feil (vær fra falsk met.no)", async () => {
  const response = await page.goto("/hjem");
  assert.equal(response.status(), 200);
  await page.getByRole("heading", { level: 1 }).waitFor();
});

test("nytt døgn: siden hentes på nytt selv om ingen har endret noe", async () => {
  const phone = await context.newPage();
  await phone.clock.install({ time: new Date(oslo(osloDay(0), "23:50")) });
  const firstSync = phone.waitForResponse("**/api/sync");
  await phone.goto("/hjem");
  await firstSync;
  const refreshes = [];
  phone.on("request", (r) => {
    // router.refresh() ber om hele siden på nytt («refetch» i rutetreet). Next henter også
    // metadata og forhåndslaster /hjem fra bunnmenyen — det er noe annet.
    const tree = decodeURIComponent(r.headers()["next-router-state-tree"] ?? "");
    if (tree.includes("refetch") && new URL(r.url()).pathname === "/hjem") refreshes.push(r.url());
  });

  const secondSync = phone.waitForResponse("**/api/sync");
  await phone.clock.fastForward("05:00");
  await secondSync;
  await phone.waitForTimeout(300);
  assert.equal(refreshes.length, 0, "samme dag, ingen endring: ingen ny henting");

  await phone.clock.fastForward("10:00"); // nå er klokka 00:05
  await waitUntil(() => refreshes.length > 0, "ny henting etter midnatt");
  await phone.close();
});
