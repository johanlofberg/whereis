# Where Is — AI-fotoinventering för hem, garage & förråd

Gå runt och fota garage, förråd, uthus och lådor med mobilen. **Gemini AI** identifierar alla synliga prylar med svenska synonymer, placering och exakta bildkoordinater (`box2d`). Senare frågar du bara *"Var är min fogsvans?"* och ser var och när den **senast syntes** — med en markering direkt på fotot.

## Teknikstack (Allt under ett Google-konto)
- **Frontend & PWA:** Vite + React + TypeScript + Tailwind CSS
- **Inloggning:** Firebase Authentication (Google Sign-In)
- **Databas:** Cloud Firestore (hushållsdelning via Google-e-post)
- **Bildlagring:** Firebase Storage (automatisk komprimering i webbläsaren)
- **AI:** Firebase AI Logic (`gemini-3.8-flash` via Gemini Developer API)
- **Hosting:** Firebase Hosting (`https://<projekt-id>.web.app`)

## Lokal utveckling

```bash
npm install
cp .env.example .env.local   # Fyll i dina Firebase-nycklar
npm run dev
```

## Driftsättning till Firebase (publik HTTPS-länk till mobilen)

```bash
npm run build
npx -y firebase-tools@latest deploy
```

Appen skyddas av Google-inloggning + Firestore/Storage-säkerhetsregler, så endast du och de familjemedlemmars Google-adresser du lägger till under **Konto → Hushåll & Familjedelning** kan se era bilder och prylar.
