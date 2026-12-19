# Primoria Astra · økologiprobe

- **Confirmed**. `node --check output/playwright/primoria-astra-check.cjs` og `node output/playwright/primoria-astra-check.cjs` bestod. [Proben](../../../output/playwright/primoria-astra-check.cjs) eksporterer en aktiv 6.2-verden med seed 7 og ændret forsvar. Import i 6.3 bevarede hele JSON-tilstanden. Genindlæsning efter 17 trin gav samme tilstand som ubrudt kørsel efter yderligere 25 trin.
- **Confirmed**. Proben sammenligner dag- og natvækst, lokal planktonproduktion, begge toruskanter, lodret svømning og flokretning med og uden koordination. Et ådsel passerede begge kanter og afgav næring i den korrekte celle. Efter 23 simulerede sekunder var det nedbrudt, og energiregnskabet stemte inden for 0,001.
- **Confirmed**. Første probe sammenlignede døgnfaser lineært og fejlede ved midnat med 0 og 0,9999999999999998. Testen sammenligner nu faser cirkulært.
- **Confirmed**. Eksisterende `primoria-reptilian-check.cjs` bestod også med 6.3 som input via `sed` og `node` fra mappen `output/playwright`. HTML-filerne og den tidligere test blev ikke ændret af denne agent.
