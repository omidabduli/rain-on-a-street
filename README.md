# Rain on a street

A cloudburst floods a street. Plant five places, let the same rain fall again, and keep the café dry.

![A street block in 3D in the evening rain, cut open down to the sewer pipe. The street in front of the café is under water](share.png)

**[Open it in the browser](https://omidabduli.github.io/rain-on-a-street/)**

The street slopes down to the café from both sides. Asphalt sends the rain to the drains, and after a few minutes the sewer pipe is full. Then you decide what becomes green: parking spaces, parts of the car park, or flat roofs. The water is calculated while you watch.

Click a place to plant it. Drag to look around, or swipe sideways on a phone.

> This is an educational project, made to show and explain, and for presentation purposes only. It is not a tool for designing drains, roofs or planted beds, and not a flood warning.

## The place matters more than the number

The same storm every time: 60 mm in half an hour. The step of the café is 5 cm high.

| Planted | Highest water at the door | Held back after 30 minutes |
|---|---|---|
| Nothing | 11 cm | 0 m³ |
| Five places at the two ends of the street | 7.2 cm | 18 m³ |
| Three roofs and two beds | 6.1 cm | 36 m³ |
| Five beds around the café | 3.8 cm | 56 m³ |
| All 23 places | 0.2 cm | 84 m³ |

Beds at the top of the slope stay half empty, because the water runs past them. Beds in the hollow fill up.

## Is it right?

The street is invented, so no measurement of it exists. Each part is checked against a known answer.

| Check | Simulated | Known answer |
|---|---|---|
| Steady rain on a paved slope of 100 m, depth at its foot | 5.724 mm | 5.727 mm |
| Time until 100 mm has soaked into the soil | 91.88 min | 91.86 min |
| Pipe at 24.3 l/s | 75.0% full | 75.0% full |
| Slope of the pressure line at 1.5 times the full flow | 0.0045 | 0.0045 |
| Wave in a half full pipe | 0.99 m/s | 0.98 m/s |
| Water balance over 166 m³ of rain | error below 10⁻¹⁰ m³ | 0 |

[STUDY.md](STUDY.md) has the sources, the method, and what is uncertain. `npm test` recomputes the simulated numbers in both tables. It needs Node 20 or later and nothing else.

## How it works

- `src/laws.js`: the formulas for pipe flow, running water and soaking in
- `src/street.js`: the invented street, its pipe, its soil and the 23 places
- `src/engine.js`: the simulation of the surface, the soil, the roofs, the drains and the pipe
- `src/model.js`: the houses, cars, trees and flowers, built from code
- `src/scene.js`: the 3D picture with shadows, wet asphalt, reflections and rain (WebGL 2, no library)
- `src/main.js`: the game, the camera and the words

## What it leaves out

Evaporation, blocked drains, cellars and dirty water. The pipe is assumed to go on below the picture just as full as it is here. No water runs in or out at the two ends of the street. Everything has its true size except the sewer pipe, which is drawn almost four times too wide.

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
