# Status og backlog

Prosjektets statusfil. Prosjektlederen holder den oppdatert. Les den først i hver økt.

## ⏳ Venter på eieren

Se `docs/OPPSETT.md`.

- [x] Neon koblet til (prefiks `DATABASE`), migrasjoner kjørt i produksjon 9. okt
- [x] `ALLOWED_EMAILS` = Kjetil + Miriam
- [x] `ANTHROPIC_API_KEY` lagt inn (Production, workspace-nøkkel)
- [ ] Fyll inn kjennetegn for Ada, Lea og dere selv (Innstillinger → Familien)
- [ ] Begge lager konto (Miriam via invitasjonslenke fra Innstillinger → Tilgang), legger appen på Hjem-skjermen og slår på Face ID og varsler

## 🔎 Venter på verifisering i praksis

Eieren 24. des etter oppgraderingen: «Jeg merka ingen problemer» (ikke spesifisert hva som er prøvd).

- [ ] **Opus 5.6 med ekte innhold** (24. des): les en ukeplan, legg inn et bilde i hurtigfeltet og sorter handlelista. Se etter `parse-weekly-plan`/`parse-events` med riktig modell i loggen
- [ ] **Etter oppgraderingen** (24. des): fortsatt innlogget på begge telefoner, Face ID, og last opp/åpne/slett en fil fra iPhone
Bekreftet av eieren 9. okt: hurtigfelt med tekst og skjermbilde (flybooking ble riktig), innliming på Mac, tilbakeknapp, kjennetegn, dokumentopplasting.

- [ ] Face ID (passkeys) i appen fra Hjem-skjermen på iPhone
- [ ] **Push-varsler på begge iPhoner** (eieren 24. des: «Jeg tror ikke vi får det nå»). Årsak ikke bekreftet. Slå på på begge telefoner og trykk «Send meg et prøvevarsel». Loggen viser `push {side, devices, delivered}` for hvert varsel: `devices: 0` = ikke slått på hos mottakeren
- [ ] **«I morgen»-varselet** kl. 19:45 (første kveld 24. des): se etter `i-morgen {…}` i loggen
- [ ] Middagsplan mot ekte Claude, og at skoleruta vises i kalenderen (vinterferie 22.–26. feb.)
- [ ] Opplasting av store bilder/PDF-er (> 20 MB) til Blob fra iPhone
- [ ] «Fra tekst»/hurtigfeltet på ekte meldinger fra Skolemelding/Spond og korte notiser («konsert i morgen kl. 20»)
- [ ] Bilde/PDF → hendelser på ekte iPhone (HEIC-bilder fra kamera/bilder, PDF fra Filer)
- [ ] «Gjentas hver uke» på ekte iPhone, og hurtigfeltet med «Ada fotball hver tirsdag 17:30» mot ekte Claude
- [ ] Lekser på ekte iPhone: to skjermbilder av samme plan, begge barnas planer samtidig (PDF og bilde), mot ekte Claude og Blob
- [ ] Bunnmenyen og ⋯-arket på iPhone, og at menyvalget huskes
- [ ] Uker-visningen på ekte iPhone (lesbarhet av stolper/emoji, trykk på dag)

## ✅ Gjort

- [x] **Værkortet tåler streng kulde 24. des:** med tosifrede minusgrader gikk tallene inn i hverandre. Nå legger symbolet seg over tallene når det er trangt. Den falske met.no-tjenesten i e2e gir −14/−22 °C, så testen måler dette på 390 og 360 px.
- [x] **Varsler, middag og skolerute 24. des** (eieren: «Alt bortsett fra 2 er genialt», og varsling av beskjeder):
  - **Varsler:** Hjem tilbyr å slå på varsler der de er av, Innstillinger viser om den andre har dem på og kan sende prøvevarsel. Hver beskjed får eget varsel (før erstattet en ny beskjed den forrige, kanskje uten lyd). Leveringen logges.
  - **«I morgen» kl. 19:45:** avtaler, «ta med», lekser som gjenstår, frister, middag og vær. Av/på per voksen. Ingenting i morgen → ikke noe varsel. Ferier nevnes bare første og siste dag. Vercel Schedules (`vercel.json`) → `api/cron/i-morgen`, beskyttet av `CRON_SECRET`.
  - **Middag (`/middag`, under Mer og fra Hjem):** sju dager (+ én uke til), forslag fra egne tidligere middager, AI foreslår varer som godkjennes før de havner på handlelista. Varene huskes per rett, også hva dere har hjemme.
  - **Migrasjoner tar en lås** (`scripts/migrate.mjs`): produksjon og forhåndsvisning bygges samtidig mot samme database, og den ene feilet. Gjenskapt mot ekte Postgres (6 av 6 runder feilet uten lås, 0 med).
  - **Oslos skolerute** ut skoleåret 2027/28 som vanlige hendelser (`0007_skolerute`). Sommerferien vises som siste og første skoledag. Må fylles på for 2028/29.
- [x] **Gjennomgang 23.–24. des:** Next 16.5.3 (sikkerhet), Anthropic SDK 1.x, Blob 3 og appens AI til Opus 5.6. Rettet, med tester: dato bakover ga flerdagshendelse (AI-kortet viser nå «Til dato»), ny vare forsvant uten nett (nå «Ikke lagret … Prøv igjen»), «I dag» og været viste gårsdagen om morgenen, lagring av slettet hendelse så vellykket ut, AI-sortering holdt igjen avkrysninger (nå egen rute `api/ai/sort-shopping`), push kunne stå på uten at serveren visste om det (feil logges nå som «push feilet»), dobbeltrad ved rask «Angre»
- [x] **Stack byttet til Vercel-integrerte tjenester** (eierens ønske): Neon Postgres + Drizzle, Better Auth (e-post/passord + Face ID, kun `ALLOWED_EMAILS`), Vercel Blob (privat), live-synk via databasetriggere + 5-sekunders spørring. Supabase er fjernet.
- [x] Vercel-prosjekt, Blob-lagring og miljøvariabler satt opp av Claude
- [x] **Kalender:** agenda per dag, filter per person, kategorier, flerdagsreiser, gjenta ukentlig/annenhver uke, rediger/slett (også hele serien)
- [x] **Kalender pakke 1** (etter agentdrøfting, se `docs/KALENDER.md`): «Uker»-visning med mange uker under hverandre (ukenummer, reiser/ferier som stolper, aktiviteter som emoji, dagsark ved trykk), bryter Uker/Liste i toppfeltet (huskes per telefon), hurtigfelt «Skriv eller lim inn en avtale» øverst i Kalender med AI-forslag som bekreftes før lagring, «＋» per dag i Liste
- [x] **Gjentakende hendelser lettere å finne** (eieren 10. okt: «huke av for trening hver tirsdag»): avkrysning «Gjentas hver uke» rett under dato/tid (før lå valget som nedtrekksliste nederst og bare ved ny hendelse). Hver uke/annenhver uke, «til og med» foreslås til skoleslutt før jul/sommer, og en linje viser «Hver tirsdag kl. 17:30 · 11 ganger, siste 18. des.». Virker også når man redigerer en enkelthendelse (blir serie fra den datoen), og på AI-forslagene i hurtigfeltet — Claude huker av selv når teksten sier «hver tirsdag». Ingen migrasjon.
- [x] **Lekser (ukeplan fra skolen)** (eieren 13. okt, spesifikasjon i `docs/UKEPLAN.md`): last opp ukeplan (PDF eller skjermbilder, begge barna på én gang) → Claude sorterer: datoer og «ta med» (gymtøy, bibliotekbok) → kalenderen, lekser → Lekser med avkrysning, ukens mål → «Mål:»-linje. Godkjenningsark per barn, alt forhåndshuket unntatt dubletter/passerte datoer. `/lekser`: Begge/barn, uke ‹ ›, dager, avkrysning, rediger/slett med angre, originalen ett trykk unna (skjult fra Filer). Lite Hjem-kort «Lekser i dag / til i morgen». Migrasjon `0003_lekser` + `0004_lekser_sync` (kjøres automatisk).
- [x] **Bunnmeny med ⋯** (eieren 13. okt): `Hjem · Kalender · Handle · Lekser · Beskjeder · ⋯`; Gjøremål og Filer bak ⋯ (Innstillinger via tannhjulet øverst). Innstillinger → Bunnmeny velger fem punkter per telefon. Cookies (også kalendervisning) settes nå fra serveren, så iPhone ikke glemmer dem etter 7 dager.
- [x] **Rettet 8. des (meldt av eieren):** åpnet PDF (f.eks. ukeplan) tok over hele Hjem-skjerm-appen på iPhone uten vei tilbake. Nå åpnes dokumenter i appens egen visning `/dokumenter/[id]` med tilbakeknapp: PDF tegnes side for side med pdf.js, bilder vises direkte, og «Del / lagre» (iPhone-delingsark) og «Last ned» blir i appen. Gjelder Dokumenter og originalene under Lekser. Test i `05-dokumenter` og `10-lekser`. Bekreftet på iPhone av eieren samme dag.
- [x] **Rettet 11. okt (meldt av eieren):** AI-forslagskortet viste «Hele dagen» bare som tekst — nå avkrysning, og klokkeslett kan settes. Test i `03-hurtigfelt`.
- [x] **Testoppsett i repoet** (retro 9. okt): `npm test` (40 enhetstester) og `npm run e2e` (47 nettlesertester, ~50 s) mot lokal PGlite og falske Claude- og Blob-tjenester som viser hva appen faktisk sender. Dekker innlogging/invitasjon, kalender, hurtigfelt (tekst, bilde, PDF, innliming), Fra tekst-siden, navigasjon, dokumenter (privat Blob, opplasting/visning/sletting), handleliste, gjøremål, beskjeder og live-synk. Ikke dekket: Safari/iPhone, ekte Claude/Blob, push. Se `tests/README.md`.
- [x] **Innleggingsfeltet delt opp** (`fra-tekst/`: hook, forslagskort, ren logikk) uten endret oppførsel.
- [x] **Kjennetegn per person** (Innstillinger → Familien): f.eks. «født 2017, 4B på Tøyen skole, fotball J2017». Claude bruker dem til å koble beskjeder til riktig person; klassetrinn regnes fra fødselsår så det stemmer neste skoleår. Migrasjon `0002_person_hints` (kjøres automatisk).
- [x] **Bilde/PDF → kalender:** bildeknapp i hurtigfeltet og på «Fra tekst» — ta bilde av et skriv, velg skjermbilde eller PDF; bildet skaleres ned i nettleseren (maks 2000 px JPEG, også HEIC), PDF maks 4 MB; Claude leser og foreslår hendelser som bekreftes før lagring. Ingenting lagres av fila. AI-feil vises som norske meldinger.
- [x] **«Fra tekst»:** lim inn melding → AI foreslår hendelser → rediger → lagre. Kan også startes fra en beskjed.
- [x] **Handleliste:** alle funksjonene fra Hyttekompis (dagligvare/annet, butikkgruppering, AI-sortering, auto-innsortering, rydd med angre) med nytt utseende — trykk på vare for å redigere, angre ved sletting
- [x] **Gjøremål:** gruppert etter frist (Forfalt/I dag/I morgen/Denne uka/Senere), raske «hvem/når»-valg, rediger i bunnark, angre, «Mine og felles»
- [x] **Beskjeder:** chat med dag-skiller og grupperte bobler; trykk på beskjed → fest, gjør om til gjøremål, legg i kalenderen, kopier, slett
- [x] **Dokumenter:** privat Blob, søk, kategorier med antall, miniatyrbilder, fremdrift ved opplasting, gi nytt navn/flytt/last ned/slett
- [x] **Hjem:** vær Helsfyr + Hedalen, festede beskjeder, frister, neste sju dager
- [x] **Innstillinger:** familien (navn/farge), Face ID, push, tilgang (nytt passord for den andre voksne), logg ut
- [x] Ende-til-ende-test med to brukere (PGlite lokalt): oppstart, alle skjermer, live-synk på ~5 s, mørk modus
- [x] Claude Code-oppsett: agenter med modellvalg, skills, regler, hooks
- [x] Første `kvalitetskontroll`- og `produktutvikler`-runde
- [x] Andre `kvalitetskontroll`-runde (etter Neon-byttet): opplastede HTML/SVG-filer kan ikke kjøre script, invitasjonskode kreves etter første konto, Face ID-registrering virker også etter første døgn, raske avkrysninger hopper ikke tilbake, angre-data valideres, låsrekkefølge ved AI-sortering

## 🧭 Beslutninger

- **Retro 9. okt (prosjektleder):** feilene som nådde eieren kom fra manglende testing mot virkeligheten. Tiltak: tester i repoet (`npm test`, `npm run e2e` med lokal PGlite og falske Claude/Blob-tjenester), ny agent `testansvarlig`, skill `/sjekk-produksjon` etter hver push, regel om metadata-logging og «dokumentasjon først» for integrasjoner. Små rettelser gjør prosjektlederen selv. Modellvalgene beholdes. Ingen egen testkonto i produksjon (ville sett alt). Se `docs/AGENTER.md`.
- **Kalender (eieren 9. okt):** alt må med — jobbreiser, fritidsaktiviteter og egne avtaler (f.eks. konsert). Alt legges inn manuelt foreløpig, så rask innlegging er viktigst. «Hvem kjører?» (ansvarlig voksen) er ikke ønsket nå. Innlegging fra fritekst skjer i Kalender, ikke i Beskjeder.
- **Database:** Neon via Vercel Marketplace (eierens valg), Drizzle ORM. Migrasjoner kjøres automatisk i builden — ingen manuell SQL.
- **Innlogging:** Better Auth i egen database (gratis, passkeys/Face ID). Vurdert: Neon Auth (beta, ingen passkeys) og Clerk (betalt for passkeys/allowlist).
- **Live-synk:** spørring hvert 5. s mens appen er synlig, mot en teller som databasetriggere øker. Enkelt, ingen ekstra tjeneste, og databasen sover når appen er lukket. Oppgraderingsvei hvis det trengs: Upstash Realtime.
- **Én familie, ingen husstand-modell:** tilgang styres av `ALLOWED_EMAILS` + innlogging.
- **Glemt passord uten e-post:** Face ID, eller den andre voksne setter nytt passord i Innstillinger.
- **AI:** Anthropic (samme nøkkel som Hyttekompis), Claude Opus 5.6 (byttet fra 5.5 24. des, samme pris; krever 30 dagers datalagring hos Anthropic) med lav effort for tekst og middels for bilder/PDF. Agentene følger nyeste versjon automatisk. OpenAI trengs ikke nå.
- **Git:** én branch som deployes rett til produksjon, ingen PR-er.
- **Handleliste:** to statuser (må kjøpes / kjøpt) — «pakket» var hytte-spesifikt.
- **Gjentakelse:** «gjenta ukentlig» lager enkeltkopier med felles `series_id` (enkelt, redigerbart per gang).
- **Skolemelding:** ingen API/eksport. Dekkes av «Fra tekst».

- **Lekser og meny (eieren 13. okt):** «ta med» hører hjemme i kalenderen; Lekser er lekser og ting barna skal gjøre, mål som «Mål:»-linje. Lekser i bunnmenyen (ikke fane i Kalender); Gjøremål og Filer bak ⋯, valgbart per telefon. Hjem-kortet er et tillegg, ikke hovedsak.

## ❌ Vurdert og droppet

- **Del-snarvei fra Spond/Skolemelding** (Apple Snarveier) — eieren sa nei 24. des.
- **Uoffisiell Spond-API med brukernavn/passord** — skjør og krever lagring av passord.
- **Supabase** — byttet ut med Vercel-integrerte tjenester etter eierens ønske.
- **GitHub Actions CI** — unødvendig så lenge alt går via Claude-økter som kjører `npm run check`.

## 📋 Backlog (prioritert)

Se også `docs/IDEER.md` for forslag som venter på eierens vurdering.

### På vent (eieren vil ha dem senere — ikke glem)
- [ ] **Familiekalenderen i Outlook/Google/iPhone** (ICS-abonnement med hemmelig token per bruker). Ferdig bygget og testet tidligere — se `lib/ics.ts` og `app/api/ics/[token]/route.ts` i commit `50e5387`. Må tilpasses Drizzle/Neon (token-tabell + `api/ics`-rute utenfor innlogging).
- [ ] **Spond inn i kalenderen** (Spond → Google-kalender «Barna» → iCal-import med Vercel Cron). Bygget i `lib/ics-import.ts`, `app/api/cron/sync-calendars` og `innstillinger/external-calendars.tsx` i commit `50e5387`.

### Fra gjennomgangen 23. des (mindre ting, ikke bestilt ennå)
- [ ] Angre kan feile stille, og notatgrensene er ulike (4000 i beskjeder, 2000 i gjøremål)
- [ ] «Erstatt» på ukeplan kan gi doble kalenderhendelser (`lekser/actions.ts`)
- [ ] Festet beskjed eldre enn de 200 siste kan ikke løsnes (`beskjeder/page.tsx`)
- [ ] Anthropic-kall mangler egen tidsgrense under Vercels (`lib/anthropic.ts`), så et tidsavbrudd gir ingen metadata i loggen

### P1
- [ ] Ta stilling til idéene i `docs/IDEER.md` (produktutviklerens første runde)
- [ ] Kalenderen: Pakke 2 (som sist, dato-chips, rediger serie, angre, ny/endret) og 3 (borte-chip, kontinuerlig rulling) — se `docs/KALENDER.md`
- [ ] Angre ved sletting av hendelse

### P2
- [ ] Videresend e-post til appen → hendelsesutkast (inbound e-post, f.eks. Resend) — se `docs/IDEER.md`
- [ ] Passord-reset på e-post (Resend) hvis Face ID-løsningen ikke holder
- [ ] Ukentlig e-postoppsummering til begge (privat og/eller jobb)
- [ ] Bilder/vedlegg på hendelser (f.eks. invitasjon til bursdag)

### P3
- [ ] Offline-lesing (cache siste data)
