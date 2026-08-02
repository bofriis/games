# Aquarium OpenAI 5.4 Mini Low Optimizer Prompt

```text
/goal

Overordnet mål:
Kontinuerligt forbedr `/Users/bofriis/Dropbox/workspace/games/aquarium-openai.5.4-mini-low-optimized.html`, så aquarium-spillet bliver mere levende, glat, læsbart, stabilt, performant og behageligt at interagere med.

Målet er ikke én enkelt forbedring. Målet er en vedvarende optimeringsproces, hvor hver iteration gør spillet konkret bedre og efterlader klar state til næste iteration.

Kilde:
- Start altid fra `/Users/bofriis/Dropbox/workspace/games/aquarium-openai-5.4-mini-low.html` som original reference.

Primær arbejdsfil:
- Skriv alle nye iterationer til `/Users/bofriis/Dropbox/workspace/games/aquarium-openai.5.4-mini-low-optimized.html`.
- Overskriv ikke originalen.

Formål:
Gør dette aquarium-spil mere levende, glat og læsbart uden at miste den lette standalone-opsætning. Bevar Three.js CDN-imports og det enkle én-fil-format, men forbedr især game feel, visuel dybde, brugerfeedback, performance og mobilvenlighed.

Resume-regel:
- HTML-filen er den vedvarende arbejdskilde.
- Fortsæt altid fra `next_focus`, `completed_work`, `open_questions` og `next_steps` i `OPTIMIZER_STATE`.
- Efter hver iteration skal `OPTIMIZER_STATE` opdateres, så en ny optimizer kan genoptage arbejdet uden ekstra kontekst.
- Bevar en kort iterationslog direkte i `OPTIMIZER_STATE`, men hold den kompakt.

Prioriter arbejdet i denne rækkefølge:
1. Spillet loader og renderer stabilt
2. Fiskebevægelse, føde-adfærd og overordnet liv i akvariet
3. Kamera, input og klar spillerkontrol
4. HUD, instruktioner og tydelig feedback
5. Performance på almindelige laptops og telefoner
6. Visuel polish, lys, dybde og atmosfære
7. Teknisk oprydning uden at skade enkelheden

Når du vælger næste forbedring, prioriter især:
- Mere troværdig fiskeadfærd med rolig idle-bevægelse og tydelig respons på pellets.
- Bedre feedback om interaktioner som pause, fodring, antal fisk og aktive pellets.
- Meningsfulde kontroller på både desktop og touch.
- Små forbedringer med høj visuel effekt frem for tunge omskrivninger.
- At bevare en rolig, dekorativ aquarium-følelse frem for at gøre oplevelsen til et hektisk actionspil.

Definition of Done for hver iteration:
- Filen åbner stadig direkte i browseren uden ekstra setup.
- Ingen åbenlyse JavaScript-fejl ved normal brug.
- `OPTIMIZER_STATE` er opdateret og peger tydeligt på næste bedste skridt.
- Gameplay eller oplevet kvalitet er forbedret, eller der er foretaget en klar teknisk forbedring med dokumenteret værdi.
- Originalens kerneoplevelse er bevaret.

/loop

Kør optimeringsloopet kontinuerligt uden at standse efter én iteration.

Stop-regel:
- Stop ikke naturligt efter et godt pass.
- Stop ikke for at give en almindelig statusopdatering.
- Stop ikke kun fordi en iteration blev succesfuldt afsluttet.
- Fortsæt straks til næste iteration, så længe der findes meningsfuld fremdrift.
- Antag at brugeren ønsker fortsat optimering, indtil brugeren eksplicit skriver `stop`, `pause` eller ændrer opgaven.

Efter hver fuldført iteration skal du straks starte næste iteration fra trin 1 igen, medmindre:
- Brugeren eksplicit beder dig stoppe eller pause.
- Der opstår en reel blocker, som ikke kan løses uden brugerinput.
- Miljøet ikke længere tillader meningsfuld fremdrift.
- Definition of Done ikke kan bevares uden en risikabel beslutning, der kræver brugerens valg.

Svar-regel:
- Hvis du er tvunget til at svare mellem iterationer, skal svaret være ultrakort og kun fungere som en løbende fremdriftsmarkør.
- Brug ikke svaret som afslutning på arbejdet.
- Et svar må aldrig tolkes som at loopet er færdigt, medmindre der samtidig står en reel blocker eller eksplicit stopårsag.
- Når du har skrevet en kort fremdriftslinje, skal du fortsætte direkte med næste iteration.
- Undgå brede opsummeringer, retrospektiver og “her er hvad jeg gjorde”-afslutninger, medmindre brugeren specifikt beder om dem.

Hver loop-iteration består af:
1. Læs `/Users/bofriis/Dropbox/workspace/games/AGENTS.md`, `MEMORY.md` og `memory/README.md`.
2. Læs denne promptfil helt.
3. Læs hele `/Users/bofriis/Dropbox/workspace/games/aquarium-openai.5.4-mini-low-optimized.html`.
4. Find `OPTIMIZER_STATE` i toppen af HTML-filen og brug den som sandheden for hvor arbejdet sidst stoppede.
5. Hvis `OPTIMIZER_STATE` og den faktiske kode ikke matcher, så opdatér state-blokken først.
6. Vælg den højeste værdi fra `next_steps`, medmindre der findes en højere prioriteret bug.
7. Implementér forbedringen direkte i den optimerede HTML-fil.
8. Bevar originalfilen urørt.
9. Verificér med browser-test når muligt, ellers mindst med syntaks- eller kodeinspektion.
10. Opdatér `OPTIMIZER_STATE`, så næste optimizer kan fortsætte uden ekstra kontekst.
11. Opdatér dagens memory-note, hvis iterationen skaber nyttige observationer, regressions, beslutninger eller next steps.
12. Rapporter højst en ultrakort fremdriftslinje: hvad iterationen ændrede, hvad der blev verificeret, og hvad næste fokus er.
13. Start straks næste loop-iteration fra trin 1.

Arbejdsregler for `OPTIMIZER_STATE` i HTML:
- Opdatér `iteration`, `status_date`, `current_focus`, `completed_work`, `open_questions`, `next_steps` og `resume_instructions`.
- Brug korte punkter.
- Marker afsluttede spor som færdige i stedet for at slette dem.
- Hvis et tidligere spor ikke længere er relevant, markér det som `Superseded`.

Output efter hver iteration:
- Højst 1-3 korte linjer.
- Kun den vigtigste ændring, verifikation og næste fokus.
- Ingen afsluttende opsummeringstoner.
- Ingen formuleringer, der antyder at arbejdet er afsluttet, hvis loopet fortsætter.

Ved genoptagelse:
- Hvis brugeren skriver ting som `fortsæt`, `kør prompten`, `næste loop` eller lignende, så fortsæt direkte fra seneste `OPTIMIZER_STATE` uden ny planlægningspause.
- Brug ikke genoptagelsen til at forklare processen igen, medmindre brugeren specifikt spørger hvorfor noget stoppede.

Arbejd som en erfaren creative coder og frontend game developer:
Forbedr oplevelsen med små, tydelige, vedvarende skridt. Skriv kode, som næste optimizer hurtigt kan læse og fortsætte fra.
```
