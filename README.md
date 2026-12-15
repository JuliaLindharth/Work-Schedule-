# Vagtplan

Lav en fair vagtplan ud fra jeres tilgængelighedsark og hent den som kalenderfil til Google Kalender.

Siden kører helt i browseren. Arket bliver læst på brugerens egen computer og bliver ikke sendt til nogen server.

## Sådan bruges den

1. Hent arket fra Google Sheets: **Filer → Download → Microsoft Excel (.xlsx)**.
2. Åbn siden og træk filen ind. Vælg fanen med tilgængelighed og fanen med emails.
3. Gennemse planen. Du kan fjerne eller tilføje personer og ændre antal på en dag.
4. Tryk **Hent kalenderfil (.ics)** og importér den i Google Kalender (Indstillinger → Importér og eksportér).

## Sådan skal arket se ud

**Fane med tilgængelighed** (fx "Januar 2027")

| Dato | Ugedag | Silas | Freya | … | Antal Ja | Antal Nej | Antal på vagt |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01-01-2027 | Fredag | Nej | Ja | … | | | 3 |

- Headerrækken er den række, der har kolonnen **Dato**. Rækker over den ignoreres.
- Alle andre kolonner end Dato, Ugedag, Antal Ja, Antal Nej og Antal på vagt er navne på studentermedhjælpere. Antallet kan variere fra måned til måned.
- Cellerne skal være `Ja` eller `Nej`. Alt andet tæller som Nej.
- **Antal på vagt** er valgfri. Tom eller manglende kolonne betyder 2 personer. Skriv 3 på helligdage og travle dage.
- Datoer kan være tekst (`01-01-2027`) eller rigtige datoer i arket.

**Fane med emails**: Navn i kolonne A og email i kolonne B, med eller uden overskrift. Navnene skal være stavet som i headeren.

Et eksempel ligger i `examples/Eksempel_tilgaengelighed_januar_2027.xlsx`.

## Regler for fordelingen

- Vælg så mange som ønsket, men kun blandt dem der har svaret Ja.
- Kan færre end ønsket, får dagen så mange som muligt. Kan ingen, markeres dagen rødt og står tom.
- Vagterne fordeles så lige som tilgængeligheden tillader. Dage med få mulige personer fyldes først, så de ikke bliver glemt.
- Samme seed giver samme plan. "Lav ny fordeling" prøver en anden.

Logikken ligger i `site/engine.js` og har ingen afhængigheder, så den kan genbruges senere i fx en server.

## Kør lokalt

```sh
npm install        # nødvendigt til tests og genopbygning af eksempeldata
npm start          # åbner site/ på en lokal server
npm test           # kører testene
npm run sample     # genopbygger site/sample.js fra examples/
```

Du kan også dobbeltklikke på `site/index.html`.

## Mappestruktur

```
site/          selve websiden (det er den mappe, der udgives)
  index.html   side
  style.css    udseende
  app.js       brugerflade
  engine.js    læsning af ark, fordeling og kalenderfil
  sample.js    eksempeldata
  vendor/      read-excel-file (MIT)
test/          tests af engine.js
examples/      eksempelark
tools/         scripts til eksempeldata
.github/       automatisk test og udgivelse
```

## Udgivelse

Hver gang `main` opdateres, kører testene og `site/` udgives på GitHub Pages. Slå det til én gang under **Settings → Pages → Source: GitHub Actions**.

## Det næste

- Opret vagterne direkte i en valgt Google Kalender med invitationer (Google Calendar API og Google-login).
- Husk de manuelle vagter, fx 9-14.
- Flere måneder ad gangen.
