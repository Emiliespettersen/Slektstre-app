# Emilies Slektstre 🌳

En slektstre-app der du kan legge inn familien din med navn, datoer, bilder,
ektefeller og barn, og dele en kode så resten av familien kan bidra.

Bygget på: **Vite + React + Tailwind + Supabase**.

### 1. Lag databasen i Supabase (én gang)

1. Gå til supabase.comog lag et nytt prosjekt
2. Åpner SQL Editor → New query
3. Gå til **Authentication → Sign In / Providers → Email** og skru av
   **Confirm email** hvis du vil slippe å bekrefte e-post når folk lager konto.
4. Gå til **Project Settings → API** og kopier *Project URL* og *anon public key*.

### 2. Koble appen til databasen

Lim inn verdiene 
```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```
inn i `.env.local`

### 3. Start appen i VSCode for testing

```bash
npm install
npm run dev
```

## Legg ut på nett 

Vi bruker GitHub og Vercel, som er gratis. `.env.local` med nøklene dine blir **ikke**
lagt på GitHub, fordi `.gitignore` holder den unna.

### 1. Legg ut på GitHub

### 2. Publiser på Vercel

1. Gå til vercel.com logg inn med GitHub og trykk **Add New → Project**.
2. Velg `Slektstre-app` og trykk **Import**. 
3. Åpne **Environment Variables** og legg inn de to verdiene fra `.env.local`:
   `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY`.
4. Trykk **Deploy**. Du får en adresse som `https://Slektstre-app.vercel.app`.

### 3. Fortell Supabase om den nye adressen

I Supabase: **Authentication → URL Configuration**

- **Site URL**: `https://emilies-slektstre.vercel.app` (din adresse)
- **Redirect URLs**: legg til `https://emilies-slektstre.vercel.app/**`, og gjerne
  `http://localhost:5173/**` så det fortsatt virker når du koder lokalt.

### 4. Del med familien

Åpne treet på den nye adressen og trykk del-knappen øverst. Da får du en lenke med
koden i, f.eks. `https://emilies-slektstre.vercel.app/?kode=QQ8EUQ`.

Når du senere endrer koden: `git add .`, `git commit -m "hva du endret"` og `git push`.
Vercel legger ut den nye versjonen av seg selv etter et minutt.

## Slik bruker du den

- **Lag konto / logg inn** med e-post og passord. Er **Confirm email** på i Supabase, får man beskjed
  om å åpne e-posten og trykke på lenken før man kan logge inn.
- **Lag et tre**. Det får en kode på 6 tegn, f.eks. `K7MPQ2`.
- **Del koden** (eller del-knappen øverst, som lager en lenke med `?kode=...`).
  Familien lager konto, skriver inn koden, og kan legge til og endre personer.
- Trykk på en person for å se detaljer, og bruk **+ Parent**, **+ Partner**,
  **+ Child** og **+ Sibling** for å bygge treet videre. Søsken kobles sammen gjennom felles
  foreldre, så har personen ingen foreldre ennå, blir du bedt om å fylle inn minst én.
- **Skilt**: trykk **Edit** på en av de to og velg **Divorced** under Relationship. Da blir
  partnerfeltet ledig for en ny partner. Tidligere ektefeller kan også legges til under
  **Divorced from**. I treet får skilte en grå strek med to skråstreker (//).
- Endringer fra andre dukker opp med en gang (sanntid).

## Hvor ligger hva?

```
src/
  App.jsx               Velger skjerm: innlogging, velg tre, eller treet
  supabase.js           Kobler til Supabase (leser .env.local)
  index.css             Tailwind + egne klasser (.knapp-hoved, .felt, .kort ...)
  lib/
    db.js               ALT som snakker med databasen (hent, lagre, slette)
    treeLayout.js       Regner ut generasjoner og rekkefølge i treet
    people.js           Små hjelpere: fullt navn, alder, datoformat
    images.js           Gjør bilder mindre før de lagres
  components/
    Login.jsx           Innlogging / ny konto
    TreePicker.jsx      Liste over trærne dine, lag nytt, bli med med kode
    TreePage.jsx        Hovedsiden for ett tre (faner, del-knapp, +-knapp)
    FamilyTree.jsx      Tegner selve treet med streker
    ZoomPan.jsx         Zoom og flytting i treet (knapper, klyp, dra)
    PersonList.jsx      Listevisning med søk
    PersonDetails.jsx   Detaljvindu for én person
    PersonForm.jsx      Skjema for å legge til / endre en person
    Members.jsx         Hvem som er med i treet, og delingskoden
    Avatar.jsx, Modal.jsx  Små gjenbrukbare biter
supabase/
  schema.sql            Tabeller, sikkerhetsregler og funksjoner
```

### Databasen kort fortalt

- `trees` – et slektstre med navn og `share_code`.
- `tree_members` – hvem som har tilgang til hvilket tre (`owner` eller `editor`).
- `persons` – personene. `parent1_id` og `parent2_id` peker på foreldrene,
  `spouse_id` på ektefellen, og `ex_partner_ids` er en liste over dem personen er skilt fra. Barn finner vi ved å lete etter personer som har
  deg som forelder.
- Sikkerhet (Row Level Security): du ser og endrer bare trær du er medlem av.

## Ideer hvis du vil kode videre

- Legg til et nytt felt (f.eks. `occupation` / yrke): legg kolonnen til i
  `schema.sql` (`alter table persons add column occupation text;`), legg den i
  `EMPTY` i `PersonForm.jsx`, lag et input-felt, og vis den i `PersonDetails.jsx`.
- Flere bilder per person (galleri) med Supabase Storage.
- Årstall for når et par giftet seg eller ble skilt.
- Gi eieren mulighet til å lage en ny delingskode.
- Publiser på Vercel eller Netlify som promillekalkulatoren.
