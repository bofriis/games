Læs projektets fælles Four Runner-README og kontrakt.
Find og læs begge niveauers run-prompts gennem README'ens
faktiske rollemapping.

Fortolk hele den aktuelle bestilling, inklusive varighed, fokus og tilladte
handlinger, før første runde. Uden varighed: kør én samlet runde.
Med fx "run optimize3.md for 6h": gentag relevante runder i seks timer
under én fast deadline; en afsluttet runde er et checkpoint, ikke run-afslutning.
Et udtrykkeligt mindre antal/globalt loft gælder stadig.

Brug ekstra kontekst til at afgrænse begge niveauer. "focus on 6-worker agents"
betyder kun arbejde, der undersøger eller forbedrer den konkrete agentarbejdsgang;
ingen uvedkommende scannerrettelser og ingen autorisation til at starte seks helpers.
"investigate only" / "kun undersøgelse" begrænser til kildebaseret undersøgelse,
modbeviser og eksisterende sikre lokale checks; ingen produktrettelse,
proceskandidat, benchmark eller aktivering.

Per runde, når handlingerne er autoriserede:
Niveau 1 følger A → B → koordinatorvalg → C → D og undersøger/retter højst
én dokumenteret korrekthedsfejl inden for fokus med projektets eksisterende tests.
Niveau 2 følger A → B → C → D og bruger relevant L1-evidens til højst ét
begrundet procesforsøg mod den faste baseline. Mangler en ny relevant hypotese,
registrér det og fortsæt kvalificeret L1-arbejde; opfind ikke et forsøg.
Ved undersøgelse alene bruges A/B og eventuelt read-only evidensreview,
aldrig C eller forsøgsevaluering, på begge niveauer.

Før nye uafhængige rettelser: vælg tilgængelige manglende integrations-/
operatorchecks og genåbnede fejl for det fælles brugerflow. Behold blokeret
miljøaccept åben med ejer og genoptagelsesbetingelse. L2 skelner anvendelse af
eksisterende regler fra en ny intervention; en anbefaling eller et syntetisk
mekanismecheck beviser ingen yderligere app-/agenteffekt. En senere autoriseret
procesversion skal linkes til konkrete L1-anvendelser og deres målte udfald.
Brug eksisterende task-/forsøgskort, ikke ekstra obligatoriske rolledokumenter.

Bevar evalueringsregler, fokus og autorisationsgrænser. Før næste handling:
kontrollér oprindelig deadline, kumulativt forbrug og resterende globale lofter.
Efter D/diagnose vælges straks næste nye kvalificerede handling inden for fokus,
så længe varigheden ikke er udløbet. Start, deadline og globale tællere nulstilles
ikke ved ny runde, retry, compaction eller genoptagelse.

Opdatér fælles dashboard efter hver fase og giv korte statusbeskeder undervejs.
Kontrollér rapportens aktualitet før status/slutrapport; vis stale/invalid åbent.
Rapportér rundestatus separat fra hele den tidsbestilte kørsel. Stop kun før
deadline ved brugerretning, bindende globalt/hostloft, sikkerhedsbrud, kritisk
regression, uafklaret effekt/reference eller dokumenteret udtømning af
kvalificeret arbejde inden for fokus. Én grøn test, rettelse, D-dom eller
L2-afvisning/inconclusive er ikke en sådan stopgrund. Ingen tomme runder,
kunstig aktivitet eller venten for at fylde tiden. Rapportér en tidlig stopgrund
og resttid; kald ikke en kort kørsel en gennemført seks-timers kørsel.

## Installerede indgange

- [Fælles README og rollemapping](four-runner/README.md)
- [Fælles kontrakt](four-runner/CONTRACT.md)
- [Niveau 1](optimize2.md)
- [Niveau 2](four-runner/level2/run.md)
- [Fælles dashboard](four-runner/state/DASHBOARD.md)
