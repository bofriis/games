# Niveau 2 · forbedr arbejdsprocessen

Læs [fælles kontrakt](../CONTRACT.md), [projektmemory](../../MEMORY.md) og [memoryindeks](../../memory/README.md). Brug den konkrete [opgave](../../improvement/CANDIDATE_QUEUE.md), udvalgte L1-kvitteringer og den fastlåste [procesversion](../state/VERSIONS.md). Følg fokus, deadlines og fælles loft fra bestillingen.

1. [A · Process Observer](runner-a-observer.md) afleverer højst tre kildebaserede hypoteser om en afgrænset arbejdsproces.
2. [B · Experiment Designer](runner-b-experimenter.md) udfordrer mekanismen og afleverer en disposition. Ved ren diagnose eller manglende kvalificeret hypotese gem disposition i [proceskøen](../state/PROCESS_CANDIDATES.md), overdrag næste handling til koordinator og stop L2-fasen.
3. Ved et valgt, autoriseret forsøg fryser B og koordinator [protokollen](../state/EXPERIMENT_TEMPLATE.md), inklusive den billigste afgørende mekanismeprøve, exitkriterier, blind eval-plan og retur til næste L1-task.
4. [C · Process Builder](runner-c-builder.md) afleverer præcis én isoleret kandidatdiff, udviklingschecks, ressourceforbrug og frosset hash. [D · Evidence Judge](runner-d-judge.md) vurderer den faktiske diff og afgiver en afgrænset dom med evidens og næste ejer. Ved udeblevet adskillelse håndteres kun udvikling/shadow.
5. Koordinatoren gemmer dom og separat status for mulig senere, autoriseret aktivering. For en valideret kandidat navngiv trigger, næste opgave/ejer, forventet effekt, baseline, målekilde og rollback. Senere L1-anvendelse leverer accept, falske færdigmeldinger, rework og tid/ressourcer tilbage med samme evidence refs.

Ved `investigate_only` afslutter koordinatoren efter A/B-disposition eller read-only evidensreview. En simpel efterlevelsesrettelse eller miljøfejl sendes tilbage som L1/eksisterende regel. Udvid kun mekanismeprøven med ny evidens, afgrænset budget og en vej til adskilt slutevaluering. Opdatér rapporten per fase og brug den fælles slutregel.
