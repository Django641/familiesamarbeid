// Push-varsler: telefonens abonnement skal finnes på serveren, og feil skal kunne ses i loggen.
// Nettleserens eget abonnement er etterlignet — ekte levering via Apple testes av eieren.

import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, test } from "node:test";

import { OWNER, PARTNER, TEST_CRON_SECRET } from "./fixtures.mjs";
import { alert, BASE, insertEvent, launch, loggedIn, oslo, osloDay, sql, waitUntil } from "./helpers.mjs";

const ENDPOINT = "https://127.0.0.1:9/hemmelig-adresse"; // ingen svarer her

let browser;
let context;
let page;

before(async () => {
  browser = await launch();
  ({ context, page } = await loggedIn(browser, OWNER));
  await context.addInitScript((endpoint) => {
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
    PushManager.prototype.getSubscription = async () => ({
      endpoint,
      // Gyldig offentlig nøkkel (P-256) og 16 byte «auth», så web-push kan kryptere.
      toJSON: () => ({ endpoint, keys: { p256dh: window.__p256dh, auth: "AAAAAAAAAAAAAAAAAAAAAA" } }),
    });
  }, ENDPOINT);
  const { publicKey } = (await import("web-push")).default.generateVAPIDKeys();
  await context.addInitScript((key) => (window.__p256dh = key), publicKey);
});

after(async () => {
  await sql("delete from push_subscriptions where endpoint = $1", [ENDPOINT]);
  await sql("delete from shopping_items where name = 'Varselvare'");
  await browser?.close();
});

const onServer = async () => (await sql("select 1 from push_subscriptions where endpoint = $1", [ENDPOINT])).length > 0;

test("abonnement serveren mangler, sendes på nytt når appen åpnes", async () => {
  assert.equal(await onServer(), false);
  await page.goto("/hjem");
  await waitUntil(onServer, "abonnementet lagret på serveren");
});

test("bryteren sier ikke «på» når serveren ikke kan bekrefte det", async () => {
  // Server Actions er POST til siden selv.
  const failActions = (route) => (route.request().method() === "POST" ? route.abort() : route.fallback());
  await page.route("**/innstillinger", failActions);
  await page.goto("/innstillinger");
  await alert(page).filter({ hasText: "Fikk ikke bekreftet at varsler virker" }).waitFor();
  assert.equal(await page.getByText("Varsler er på for denne enheten").count(), 0);
  await page.unroute("**/innstillinger", failActions);
  await page.reload();
  await page.getByText("Varsler er på for denne enheten").waitFor();
});

test("varsel som ikke kan leveres, logges med vert, men uten den hemmelige adressen", async () => {
  const other = await loggedIn(browser, PARTNER);
  await other.page.goto("/handleliste");
  await other.page.getByLabel("Ny vare").fill("Varselvare");
  await other.page.keyboard.press("Enter");
  const appLog = () => fs.readFileSync(process.env.E2E_APP_LOG, "utf8");
  await waitUntil(() => appLog().includes("push feilet"), "feilen i loggen");
  assert.match(appLog(), /host: '127\.0\.0\.1:9'/);
  assert.doesNotMatch(appLog(), /hemmelig-adresse/);
  await other.context.close();
});

const appLog = () => fs.readFileSync(process.env.E2E_APP_LOG, "utf8");

test("ny beskjed sendes til den andres telefon (meldt av eieren 24. des)", async () => {
  const other = await loggedIn(browser, PARTNER);
  await other.page.goto("/beskjeder");
  await other.page.getByLabel("Ny beskjed").fill("Varselbeskjed");
  await other.page.getByRole("button", { name: "Send" }).click();
  await waitUntil(() => appLog().includes('push {"side":"/beskjeder","devices":1,"delivered":0}'), "forsøk på levering i loggen");
  assert.doesNotMatch(appLog(), /Varselbeskjed/, "aldri innhold i loggen");
  await other.context.close();
  await sql("delete from messages where body = 'Varselbeskjed'");
});

test("Innstillinger viser om den andre har varsler på", async () => {
  await page.goto("/innstillinger");
  await page.getByText(`${PARTNER.name} har ikke slått på varsler ennå`).waitFor();
  const other = await loggedIn(browser, PARTNER);
  await other.page.goto("/innstillinger");
  await other.page.getByText(`${OWNER.name} har varsler på`).waitFor();
  await other.context.close();
});

test("prøvevarsel som ikke kommer fram, gir beskjed om det", async () => {
  await page.goto("/innstillinger");
  await page.getByRole("button", { name: "Send meg et prøvevarsel" }).click();
  await alert(page).filter({ hasText: "Varselet kom ikke fram" }).waitFor();
});

test("«I morgen» kan skrus av, og bare for den det gjelder", async () => {
  await page.goto("/innstillinger");
  const box = page.getByRole("checkbox", { name: /«I morgen» hver kveld/ });
  await box.click();
  const off = async () => (await sql("select name from people where not evening_push")).map((r) => r.name);
  await waitUntil(async () => (await off()).length === 1, "lagret");
  assert.deepEqual(await off(), [OWNER.name]);
  await box.click();
  await waitUntil(async () => (await off()).length === 0, "slått på igjen");
});

test("kveldsvarselet krever nøkkelen, og sendes én gang per kveld", async () => {
  const run = (secret) =>
    fetch(`${BASE}/api/cron/i-morgen`, { redirect: "manual", headers: secret ? { authorization: `Bearer ${secret}` } : {} });
  assert.equal((await run()).status, 401);
  assert.equal((await run("feil")).status, 401);

  const id = await insertEvent({ title: "Kveldstest", start: oslo(osloDay(1), "10:00") });
  assert.deepEqual(await (await run(TEST_CRON_SECRET)).json(), { devices: 1, delivered: 0 });
  assert.deepEqual(await (await run(TEST_CRON_SECRET)).json(), { skipped: "allerede sendt i kveld" });
  await sql("delete from events where id = $1", [id]);
  await sql("delete from evening_runs");
});

test("Hjem tilbyr varsler når telefonen ikke har dem, og godtar «Ikke nå»", async () => {
  const other = await loggedIn(browser, PARTNER);
  await other.context.addInitScript(() => {
    Object.defineProperty(Notification, "permission", { get: () => "default" });
    PushManager.prototype.getSubscription = async () => null;
  });
  await other.page.goto("/hjem");
  const prompt = other.page.getByRole("region", { name: "Varsler" });
  await prompt.getByRole("button", { name: "Slå på varsler" }).waitFor();
  await prompt.getByRole("button", { name: "Ikke nå" }).click();
  await other.page.reload();
  await other.page.getByRole("link", { name: /Middag i/ }).waitFor();
  assert.equal(await prompt.count(), 0);
  await other.context.close();
});
