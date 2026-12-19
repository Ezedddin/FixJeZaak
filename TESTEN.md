# De app laten testen op een andere telefoon (Expo Go via een tunnel)

Met deze werkwijze opent iemand anders de app in **Expo Go** op hun eigen
telefoon, ook buiten jouw wifi. Alles draait op jouw computer: zet je die uit,
of stop je een van de twee terminals, dan werkt de app voor de tester niet meer.

Je hebt twee tunnels nodig:

1. een tunnel naar de **backend** (de server in `server/`), zodat de app op de
   telefoon de server kan bereiken;
2. een tunnel naar de **Expo-ontwikkelserver**, zodat de telefoon de app zelf
   kan laden.

## Eenmalig installeren

- **cloudflared** (de tunnel voor de backend, geen account nodig):
  - Mac: `brew install cloudflared`
  - Windows: `winget install --id Cloudflare.cloudflared`
- **@expo/ngrok** (de tunnel voor Expo): `npm i -g @expo/ngrok`

## Elke keer dat je wilt laten testen

Gebruik drie terminals.

**Terminal 1 – backend starten** (in de map `server`):

```bash
npm run dev
```

**Terminal 2 – tunnel naar de backend** (in de map `server`):

```bash
npm run tunnel
```

Er verschijnt een adres zoals `https://iets-willekeurigs.trycloudflare.com`.
Dit adres is elke keer anders.

**Zet dat adres in de app.** Maak in de hoofdmap van het project (niet in
`server`) een bestand `.env.local` met:

```
EXPO_PUBLIC_BACKEND_URL=https://iets-willekeurigs.trycloudflare.com
```

Controleer het in je browser: `https://iets-willekeurigs.trycloudflare.com/health`
moet `{"ok":true,...}` laten zien.

**Terminal 3 – de app starten met een tunnel** (in de hoofdmap):

```bash
npm run tunnel
```

Er verschijnt een QR-code. Stuur die (of de `exp://…`-link eronder) naar de
tester.

Veranderd het backend-adres terwijl Expo al draait? Herstart dan terminal 3, of
laat de tester de app helemaal herladen.

## Wat de tester moet doen

De app gebruikt **Expo SDK 57**. De Expo Go-app in de App Store en Play Store
ondersteunt alleen de nieuwste SDK (nu SDK 58), dus die opent dit project niet.

- **Android:** ga op de telefoon naar [expo.dev/go](https://expo.dev/go), kies
  **SDK 57** en Android, en installeer die versie van Expo Go. Open daarna de
  link of scan de QR-code in Expo Go.
- **iPhone:** dit werkt nu niet zonder extra stappen. Een iPhone kan alleen een
  oudere Expo Go krijgen via TestFlight (`eas go`, daarvoor is een Apple
  Developer-account nodig), en Expo Go op een iPhone opent een project van een
  ontwikkelserver alleen als Expo Go en jouw computer op **hetzelfde
  Expo-account** zijn ingelogd. Voor iPhone-testers is een eigen testversie
  (EAS Build met TestFlight) de betere weg.

## Wat werkt in Expo Go en wat niet

- Alles in de app werkt, behalve **pushmeldingen**. De herinneringen voor
  deadlines zijn lokale meldingen en werken wel.
- Elke zaak die een tester doorloopt, gebruikt jouw Anthropic-tegoed.

## Let op

- Iedereen die het backend-adres kent, kan de server bereiken. Het adres is
  willekeurig en verandert elke keer, maar deel het alleen met testers en stop
  de tunnel als het testen klaar is.
- Vul `ADMIN_TOKEN` in `server/.env` in, anders staat het juristenscherm uit;
  met een token kan alleen wie het token heeft erin.
