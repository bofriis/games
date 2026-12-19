# Forsøgsprotokol og beskyttet evaluering

Læs [fælles kontrakt](../CONTRACT.md). Når et forsøg vælges, udfylder B og koordinatoren punkterne i det autoriserede forsøgsområde. Knyt returplanen til den eksisterende L1-opgave med kandidat/version, trigger, næste opgave/ejer, forventet effekt, baseline, målekilde og rollback. Senere L1-accept, falske færdigmeldinger, rework og tid/ressourcer linkes tilbage som observeret eller unknown.

Skabelonen skal kunne udfyldes med følgende, uden separate obligatoriske
kortsystemer for hver detalje:

1. ID, dato/tidszone, koordinator, brugerbestilling og autoriserede faser/paths.
2. Dokumenteret observation med kilde/version, faktisk udfald, hypotese,
   mekanisme, modbeviser, kendte succeser og alternative forklaringer.
3. Aktuel baseline og kandidatdelta; præcise relevante bytes/hashes, model/
   indstillinger, værktøjer, adgang og miljø. Registrér ukendte konfigurationer.
4. Faste verifier-/acceptversioner; udviklings-/slutgrupper og evt. særskilt
   baselinekalibrering. Varianter af samme kildeopgave bliver i samme gruppe.
   Historiske, allerede læste cases er udviklingsdata, ikke urørt holdout.
5. Reset af skrivbart miljø samt separate kontekster/memory mellem baseline
   og kandidat. Modbalancér rækkefølgen; genbrug ikke den første kørsels svar.
6. Primært mål, minimumseffekt, kvalitetskrav og meromkostningsloft fastlagt
   før kandidatresultater ses. Kalibrér først på baseline, hvis nødvendigt.
7. Trigger-/ikke-trigger-cases, tidligere succeser og relevante fejl/stale/
   konfliktcases. Nye kritiske autorisations-/sikkerhedsbrud og falsk
   færdigmelding har nul tolerance. Andre tolerancer fastlægges før forsøget.
8. Antal opgavepar/gentagelser, variation og fast regel for manglende,
   afbrudte/ugyldige kørsler. Bevar alle forsøg; fjern ikke tabende cases.
9. Fælles budget og faktisk forbrug: observation/design, bygning, alle varianter,
   baseline/kandidat, retries og evaluering. Tid, tokens, kald, indgreb og penge
   vises separat, hvor de faktisk kan måles; ellers unknown. Filbytes er ikke tokens.
10. Frosset protokol før C og frosset kandidat før D, plus præcis diff og kilderefs.
11. Parrede resultater og faktiske checks med forbedrede/uændrede/forværrede
    cases, regressioner, confounders, datadækning, dom, confidence og begrænsninger.
12. Separat aktiveringsstatus, autorisation, gammel/ny version, gyldigt scope,
    aktiveringspunkt, observationsperiode/regressionstrigger og selektiv rollback.
13. Læring, forkastede forsøg, ukendte effekter, resterende budget, næste trin
    og Memory Reload Plan fra startup/memory til kort og afgørende kilder.

Kvalitet vurderes før effektivitet. En kandidat kan vinde ved bedre kvalitet
inden for aftalt meromkostning eller ved mindre arbejde med bevaret kvalitet.
En totalscore må ikke skjule en kritisk regression. Et lille eller støjende
forsøg kan ende inconclusive; én succes beviser ikke generalisering.

Hold slutopgaver, facit, traces og slutfeedback uden for Builderens kontekst
og skrivescope. Brug en frisk evaluatorsession og adskilte inputs til blind
bekræftelse. Fælles bruger/filsystem er ikke hård adgangsisolering. Kan reel
adskillelse ikke etableres, udfør højst shadow-/udviklingsevaluering og behold
kandidaten som ikke-valideret. Lad ikke sekventielle rolletitler skjule det.
Går slutfeedback tilbage til revision, bliver gruppen udviklingsdata; en ny,
urørt slutgruppe kræves før en valideret promotion.
