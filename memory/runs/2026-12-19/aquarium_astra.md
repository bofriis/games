# Rio Negro · baggrundsagent aquarium_astra · 19. december 2026

## Confirmed

- [Ny, selvstændig HTML](../../../aquarium-openai-6.3-astra-ultra.html) fra bunden. Ingen eksterne ressourcer eller installationer. Tidligere akvarier er uændrede.
- Valgte en beplantet ferskvandsscene i fuld skærmbredde. Et indrammet akvarium havde givet mindre plads til fiskene, og et koralrev havde gjort de små foderkugler sværere at se. Feltguiden kan åbnes separat.
- 28 fisk fordelt på fire arter. Fast simulationstrin på 1/60 s, stimeadfærd, styring uden om sten, højst fem samtidige jægere og 40 foderkugler. Kun kontakt med munden tæller som en bid. Klik, tryk, mellemrum eller knappen Feed fish giver otte kugler, hvis der er plads.
- WebGL 2 med fælles kamera og dagslys, 3D-fisk fra [fish](aquarium_fish.md) og beplantning fra [garden](aquarium_garden.md). Koordinatorens Canvas-reserve bruger samme simulation og projektion.
- Sammenholdt alle seks indlejrede scripts med byggegrundlaget og kontrollerede syntaksen i Node. Uafhængig lokal test med 75 fodringer i midten og ved kanterne, herunder serier af 40 kugler. Alle 1.560 kugler blev spist inden 11 simulerede sekunder pr. forsøg.
- Kontrollerede den lokale fil i Chromium via Playwright uden netværk. Inspicerede skrivebord, mobilformat, månelys, feltguide og billeder fra 3 til 80 simulerede sekunder. På testmaskinen med ANGLE Metal var der 180 animationskald på tre sekunder.

## Open question

- Mobilformat er kontrolleret i en emuleret visning. Ydelse på fysiske telefoner er ikke målt.
