// Push-varsler: telefonens abonnement skal finnes på serveren, og feil skal kunne ses i loggen.
// Nettleserens eget abonnement er etterlignet — ekte levering via Apple testes av eieren.

import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, test } from "node:test";

import { OWNER, PARTNER } from "./fixtures.mjs";
import { alert, launch, loggedIn, sql, waitUntil } from "./helpers.mjs";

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
