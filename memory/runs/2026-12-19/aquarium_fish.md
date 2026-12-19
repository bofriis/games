# Aquarium 6.3 Astra · fisk

- **Confirmed**. Leverede `makeFishRenderer(gl)` til [akvariet](../../../aquarium-openai-6.3-astra-ultra.html) via `/private/tmp/astra63fish.js`. Fire arter har forskellige kropsprofiler, bevægelige finner og øjne med tredimensionel geometri. Mundens åbning følger simulationens bid. Bevægelserne følger svømmefasen, kroppens orientering og farten.
- **Confirmed**. Node kontrollerede syntaks, endelige koordinater og indeksgrænser. Hver af de fire modeller har 2.915 hjørner og 5.040 trekanter. De højeste lodrette udsving fra centrum før animation var 0,208, 0,414, 0,646 og 0,317 gange fiskens længde for kardinaltetra, discus, scalar og sommerfuglecichlide.
- **Confirmed**. `node /private/tmp/astra63fishcheck.cjs` tegnede tre testfisk per art i den installerede Chromium-udgave uden netværk. Kontrollen omfattede begge svømmeretninger, drejning og åbne munde. WebGL meldte ingen fejl. Efter første kontrol dæmpede jeg genskin og tilføjede tydeligere skygge under gællelågene og bugen.
- **Open question**. Prøven brugte en isoleret scene med konstant lys og faste fiskepositioner. Koordinatoren kontrollerer den integrerede scene og fodringen.
