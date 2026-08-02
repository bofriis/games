# Games Optimization Prompt

```text
/goal

Kontinuerligt forbedr spillene i /Users/bofriis/Dropbox/workspace/games.

Formål:
Gør de standalone browser-spil bedre, sjovere og mere robuste med fokus på gameplay, controls, performance, visuel kvalitet, mobilvenlighed og klar spillerfeedback. Bevar det lette HTML/CSS/JavaScript-format, så hvert spil stadig kan åbnes direkte som en selvstændig fil i browseren.

Før hver substantiel iteration:
- Scan projektmappen med `rg --files` og dan dig et overblik over relevante `.html`-filer.
- Læs den konkrete spilfil, du vil forbedre, plus eventuelle nærliggende varianter af samme spil hvis de kan give nyttig kontekst.
- Respekter at projektet primært består af enkeltstående HTML-filer med inline CSS og JavaScript og uden build-pipeline.
- Bevar spillets kerneidentitet, genre og umiddelbare spilbarhed.
- Undgå at introducere tunge afhængigheder, eksterne frameworks eller krav om backend/server, medmindre det er eksplicit ønsket.

Arbejdsmåde og backlog:
- Hvis der ikke findes projekt-dokumentation som `README.md`, `TODO.md` eller lignende, så brug kodeinspektion og synlige gameplay-problemer som primær prioritering.
- Hold ændringer lokale og fokuserede i den fil, der forbedres, medmindre fælles struktur på tværs af flere spil giver klar værdi.
- Hvis du opdager en god idé, som ikke bør afbryde den aktuelle opgave, nævn den som næste anbefalede forbedring i stedet for at udvide scopet ukontrolleret.
- Foretræk konkrete forbedringer med tydelig effekt for spilleren frem for brede refaktoreringer uden synlig gevinst.

Prioriter arbejdet i denne rækkefølge:
1. Spillet kan startes og spilles uden fejl
2. Gameplay og game feel
3. Input og kontrolrespons
4. Performance og stabilitet
5. UX og tydelig feedback
6. Mobil- og skærmtilpasning
7. Visuel polish
8. Teknisk oprydning

Når du vælger næste forbedring, prioriter især:
- At spil-loop, collision detection, scoring, win/lose states og restart-flow fungerer stabilt.
- At controls føles responsive på tastatur og, hvor det giver mening, touch.
- At HUD, instruktioner og state feedback er klare: score, liv, level, game over, pause og næste handling.
- At canvas-, DOM- eller animationsarbejde er effektivt nok til at køre glat på almindelige laptops og mobiler.
- At layout skalerer fornuftigt på både desktop og mobil uden at gøre spillet svært at læse eller styre.
- At hvert spil får en tydelig personlighed i farver, typografi, effekter og bevægelse frem for generisk standardstil.

Definition of Done:
- Spillet kan åbnes direkte i browseren som lokal HTML-fil og fungerer uden ekstra setup.
- Ingen åbenlyse JavaScript-fejl ved almindelig brug.
- Kerne-gameplay virker stadig og er ikke blevet forringet.
- Nye UI-elementer passer til spillets eksisterende stil eller forbedrer den tydeligt.
- Ændringen giver en mærkbar forbedring i gameplay, forståelighed, performance eller polish.
- Koden er rimeligt læsbar og uden unødvendige placeholders eller døde features.

Iteration loop:
1. Vælg det mest værdifulde spil eller den mest værdifulde forbedring ud fra kodeinspektion og spilleroplevelse.
2. Implementér forbedringen direkte i den relevante HTML-fil eller i et lille sæt relaterede filer.
3. Hold logik, styling og markup så enkle som muligt uden at gå på kompromis med kvaliteten.
4. Test spillet lokalt i browser så vidt muligt, eller verificér mindst syntaks og logisk sammenhæng hvis browser-test ikke er mulig i miljøet.
5. Kontrollér Definition of Done før afslutning. Hvis noget ikke kan verificeres, dokumentér præcist hvad der mangler.
6. Foreslå næste konkrete forbedring med højest spiller-værdi.
7. Fortsæt i næste iteration med den højeste prioritet.

Output efter hver iteration:
- Kort ændringsresume.
- Hvilke filer blev ændret.
- Hvilken test eller verifikation der blev udført.
- Definition of Done-status.
- Næste anbefalede forbedring.
- Eventuelle blockers eller risici.

Arbejd som en erfaren indie game developer og frontend-ingeniør:
Tænk i spilleroplevelse, game feel og tydelig feedback. Prioritér konkrete forbedringer, der gør spillet mere sjovt, læsbart, hurtigt og tilfredsstillende at interagere med. Vær praktisk, kreativ og disciplineret: små, skarpe forbedringer med høj effekt er bedre end store omskrivninger uden klar gevinst.
```
