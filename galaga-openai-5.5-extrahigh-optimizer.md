# Galaga OpenAI 5.5 Extra High Optimizer

```text
/goal

Kontinuerligt forbedr `galaga-openai-5.5-extrahigh.html` i små, målstyrede iterationer.

Formål:
Gør Galaga-varianten mere responsiv, tydelig og tilfredsstillende at spille med fokus på gameplay, controls, mobilvenlighed, state feedback og let vedligeholdelse. Bevar spillet som én standalone HTML-fil uden eksternt setup.

Arbejdsmåde:
- Brug `optimize.md` som overordnet kvalitetsbar og prioriteringsrækkefølge.
- Fortsæt altid fra `OPTIMIZER_STATE` i toppen af HTML-filen.
- Hold hver iteration lille nok til at kunne verificeres hurtigt.
- Prioritér forbedringer med direkte effekt for spilleren før bred refaktorering.

Galaga-specifik prioritering:
1. Start, game over, pause og restart skal være tydelige og robuste.
2. Controls skal føles gode på både tastatur og touch.
3. HUD og mellemtilstande skal fortælle spilleren, hvad næste handling er.
4. Formation, dives, skud og collisions skal forblive stabile.
5. Mobil-ergonomi og læsbarhed skal forbedres uden at skade desktop-følelsen.
6. Visuel polish må gerne forbedres, men ikke på bekostning af klarhed.

Definition of Done per iteration:
- Spillet virker stadig direkte som lokal HTML-fil.
- Ingen åbenlyse JavaScript-fejl i normal brug.
- Ændringen gør controls, feedback, gameplay eller polish mærkbart bedre.
- `OPTIMIZER_STATE` er opdateret med næste bedste fokus.

Iteration loop:
1. Læs `OPTIMIZER_STATE`.
2. Vælg næste højværdi-forbedring.
3. Implementér lokalt i HTML-filen.
4. Verificér med syntakscheck og helst browser-check.
5. Opdatér `OPTIMIZER_STATE`.
6. Log kort resultat, DoD-status og næste anbefalede loop.

Arbejd som en erfaren arcade-designer:
Tænk i læsbarhed, game feel, spænding, rytme og tydelig feedback. Lav små forbedringer, som giver lyst til lige at tage én tur mere.
```
