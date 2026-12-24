# Rain on a street

The same rain floods a street of asphalt and leaves a planted street almost dry.

![A city street in the evening rain, cut open down to the sewer pipe](share.png)

A street of 150 m, cut open along its front edge. Rain runs over the asphalt, falls into the storm drains and fills the sewer pipe. When the pipe is full, the water comes back up and stands on the street. Then you plant the street, and the same rain stays in the beds.

Drag the slider to change the rain. Click or drag on the street to turn asphalt into planted beds.

> This is an educational project, made to show and explain, and for presentation purposes only. It is not a tool for designing drains or planted beds, and not a flood warning.

## Same rain, different streets

After one hour of 60 mm:

| Street | Deepest water on the street | Waiting in the beds | Soaked in |
|---|---|---|---|
| All asphalt | 26 cm | 0 m³ | 0 m³ |
| One side planted | 11 cm | 187 m³ | 59 m³ |
| Both sides planted | 6 cm | 245 m³ | 104 m³ |

The beds help mostly because they lie 25 cm lower than the street and hold the water back. The soil is slower. It takes in about a fifth of the rain during that hour, and most of the rest later.

## Is it right?

The street is invented, so no measurement of it exists. Each part is checked against a known answer.

| Check | Simulated | Known answer |
|---|---|---|
| Steady rain on a paved slope of 100 m, depth at its foot | 5.724 mm | 5.727 mm |
| Time until 100 mm has soaked into the soil | 91.88 min | 91.86 min |
| Pipe at 73.5 l/s | 75.0% full | 75.0% full |
| Slope of the pressure line at 1.5 times the full flow | 0.003375 | 0.003375 |
| Wave in a half full pipe | 1.25 m/s | 1.24 m/s |
| Water balance over 729 m³ of rain | error 10⁻¹⁰ m³ | 0 |

[STUDY.md](STUDY.md) has the sources, the method, and what is uncertain. `npm test` recomputes the simulated numbers in both tables. It needs Node 20 or later and nothing else.

## How it works

- `src/laws.js`: the formulas for pipe flow, running water and soaking in
- `src/street.js`: the invented street, its pipe and its soil
- `src/engine.js`: the simulation of the surface, the soil, the drains and the pipe
- `src/scene.js`: the picture, drawn in one shader from the simulated water
- `src/main.js`: the slider, the planting and the names

## What it leaves out

Evaporation, leaves that catch rain, blocked drains, cellars and dirty water. The pipe is assumed to go on below the picture just as full as it is here. Heights are drawn about 17 times larger than lengths (more on a phone). The houses, the trees, the light and the person with the umbrella are decoration.

## Run it

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080. There is no build step.

## Sources

- W. J. Rawls, D. L. Brakensiek and N. Miller, [Green-Ampt infiltration parameters from soils data](https://dnrftp.state.co.us/DWR/DamSafety/HydrologyGuidelines_doNOTdelete/Guidelines_References/Rawls%20et%20al%20Green-Ampt%20Infiltration%20parameters%20from%20soils%20data%20ASCE%201983.pdf), 1983. The soil values.
- L. A. Rossman and M. A. Simon, [Addendum to the SWMM Reference Manual, Volume II](https://www.epa.gov/system/files/documents/2022-02/swmm5-reference-manual-ii-addendum-20220210mas2wr-1.pdf), US EPA, 2022. The slot for a pipe under pressure.
- [Design criteria for bioretention](https://stormwater.pca.state.mn.us/index.php/Design_criteria_for_bioretention), Minnesota Pollution Control Agency. The size of the beds.
- The other sources are in [STUDY.md](STUDY.md).
