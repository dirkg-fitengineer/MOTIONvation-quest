# Motionvation Quest

Vite + React + TypeScript + Tailwind. Daten werden lokal in `localStorage`/`sessionStorage` gespeichert.
Login-Demo-Passwort: `hero` (nur benötigt zum Bearbeiten/Löschen).

## Entwicklung
```bash
npm i
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## Deploy auf Vercel
- Repo zu GitHub pushen
- Vercel: New Project -> Repo -> Framework: Vite (autodetect) -> build `npm run build`, output `dist`
