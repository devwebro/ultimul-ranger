# Ultimul Ranger

Joc de acțiune open world văzut de sus, în junglă. Ești ultimul ranger dintr-o echipă căzută pe insula Valea Tăcerii, ocupată de armata privată a Colonelului Draven (personaje și locuri fictive).

**Joacă online:** https://devwebro.github.io/ultimul-ranger/

## Ce are

- O insulă mare (200 x 200 dale) cu junglă, râu, lac, plaje, sat de pescari, tabără de prizonieri, depozit de combustibil, bază pe deal, plantație și aerodrom.
- Stealth: conuri de vedere, ascundere în tufișuri, iarbă înaltă și junglă, lumină și întuneric, zgomot, cadavre care dau de bănuit, eliminări cu cuțitul din spate.
- Alarme: soldații fug la sirene, ofițerii cer întăriri prin radio, vin camioane și jeepuri cu mitraliere.
- Arsenal: cuțit, pistol cu amortizor, pistol, pistol-mitralieră, pușcă de asalt, pușcă cu alice, lunetă, arc, mitralieră, lansator de rachete, grenade, explozivi. Armele se iau și de la inamicii doborâți.
- Vehicule: jeep cu mitralieră montată, ATV, camion, barcă.
- 3 niveluri de dificultate: Recrut (inamici lenți și impreciși, viața se reface parțial), Soldat și Veteran.
- 6 misiuni: ziua, la amurg, noaptea cu ploaie și în zori, cu obiective bonus și note.
- Grafică și sunet generate integral din cod (Canvas 2D și WebAudio), fără imagini.

## Comenzi

| Tastă | Acțiune |
|---|---|
| W A S D | mers / condus |
| Mouse, clic | țintire, foc |
| Clic dreapta | privești mai departe |
| Shift | sprint |
| C | ghemuit |
| F | cuțit |
| G | grenadă |
| R | reîncărcare |
| H | trusă medicală |
| 1 2 3, rotița | arma |
| E | interacțiune (armă, vehicul, prizonier, exploziv) |
| Spațiu | frâna de mână |
| M | harta |
| V | conurile de vedere |
| Esc | pauză |

## Controller (Xbox)

Jocul merge și cu controllerul, de exemplu în Edge pe Xbox: deschizi link-ul și apeși orice buton pe controller.

| Buton | Acțiune |
|---|---|
| Maneta stângă (clic: sprint) | mers |
| Maneta dreaptă | țintire, cu ajutor ușor spre inamicul cel mai aliniat |
| RT / LT | foc / privești departe (în vehicul: accelerezi / frânezi) |
| A | interacțiune, alegere în meniu |
| B | ghemuit, înapoi în meniu (în vehicul: frâna de mână) |
| X / Y | reîncarci / cuțitul |
| RB / LB | grenadă (în jeep: mitraliera) / schimbi arma |
| Săgeata sus / jos | trusă medicală / conurile de vedere |
| Vizualizare / Meniu | harta / pauză |

## Dezvoltare

```
npm install
npm run dev
npm run check
```

`npm run check` rulează TypeScript, testele (vitest) și build-ul. Testele includ un bot care termină toate cele 6 misiuni, teste de stealth și teste pentru generarea hărții. La fiecare push pe `main`, GitHub Actions publică jocul pe GitHub Pages.
