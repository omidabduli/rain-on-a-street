# The study behind the project

Why a street floods in heavy rain, what planted ground changes, and how far this simulation can be trusted.

## What happens

Asphalt takes in almost no water. Rain runs over it as a thin film, reaches a storm drain and falls into the sewer. This works until the pipe is full. From then on more water arrives than the pipe can carry. The pressure in the pipe rises, the water climbs up in the shafts of the drains, and in the lowest place it comes out again onto the street.

Planted beds change this in two ways. They lie lower than the street, so they fill first and hold water back. And their soil lets the water sink in, slowly but for many hours.

## What is known

| What | Value | Source |
|---|---|---|
| Warning levels for heavy rain in Germany, in one hour | 15 to 25 mm, 25 to 40 mm, above 40 mm | [Deutscher Wetterdienst](https://www.dwd.de/DE/wetter/warnungen_aktuell/kriterien/warnkriterien.html) |
| Copenhagen, 2 July 2011 | 90 to 135 mm in less than 2 hours, damage of 6 billion Danish kroner | [Matte and others, 2019](https://meetingorganizer.copernicus.org/EMS2019/EMS2019-144.pdf) |
| Rain a public sewer is built for, one example | less than the 30-year rain of 37 to 40 mm an hour | [Stadt Münster](https://www.stadt-muenster.de/wasser/starkregengefahrenkarten) |
| Runoff kept back by three real planted beds on clay soil | 59%, 42% and 36% | [Winston, Dorsey and Hunt, 2016](https://repository.library.noaa.gov/view/noaa/57627) |
| Goal for sponge cities in China | by 2030, about 80% of urban areas absorb and reuse at least 70% of the rain | [China Daily, 2020](https://www.chinadaily.com.cn/a/202010/19/WS5f8cd158a31024ad0ba7f656.html) |

## The numbers in the model

| What | Value | Where from |
|---|---|---|
| Soil in the beds, loamy sand | 29.9 mm/h, suction 61.3 mm | [Rawls, Brakensiek and Miller, 1983](https://dnrftp.state.co.us/DWR/DamSafety/HydrologyGuidelines_doNOTdelete/Guidelines_References/Rawls%20et%20al%20Green-Ampt%20Infiltration%20parameters%20from%20soils%20data%20ASCE%201983.pdf), Table 2 |
| Ground below the beds, sandy loam | 10.9 mm/h | the same table |
| Free room in the soil | 30% of its volume | assumed. The table gives 40% for dry loamy sand |
| Beds | 80 cm of soil, 25 cm lower than the street | chosen to fit [Design criteria for bioretention](https://stormwater.pca.state.mn.us/index.php/Design_criteria_for_bioretention): at least 76 cm of soil, 24 to 46 cm of water, 25 to 203 mm/h |
| Roughness (Manning) of asphalt and grass | 0.011 and 0.15 | [GeoSWMM manual](https://utilian.com/geoswmm/manual/appendices/appendix-a/a-six-manningsn-overland-flow) and [Iowa Storm Water Management Manual](https://www.iowadnr.gov/media/7386) |
| Roughness of the concrete pipe | 0.013 | [Table of Chow, 1959](https://ponce.sdsu.edu/open_channel_hydraulics_05_manningsntable.html): 0.013 to 0.017 for a sewer with manholes, so this is a smooth one |
| Street of 150 m by 14 m, 20 m of roofs and yards on each side | | invented |
| Slopes: 0.4% along towards a low place, 1% across | | invented |
| Pipe: 40 cm wide, slope 0.15%, top 80 cm below the street | | invented. Full, it carries 80.6 l/s, which is 35.8 mm of rain an hour |
| Four storm drains, each with 0.15 m² of opening | | invented |

## The model

- **Surface.** 48 by 6 cells. Water runs in two directions, driven by the slope of its surface, with Manning friction (shallow water without the advection term). The roofs drain onto the two edges of the street at once.
- **Soil.** Green and Ampt: the soil takes in water fast at first and slower later. It has room for 24 cm of water. It passes water on to the ground below, faster the fuller it is. This last rule is a simplification made for this project, not from a source.
- **Drains.** Flow over an edge when the water is shallow, flow through an opening when it is deep. When the pressure line of the pipe is above the street, water flows up.
- **Pipe.** The Saint-Venant equations, in 48 cells. Above the top of the pipe the water stands in a thought slot with 1% of the pipe width. Its level is the pressure. This is the slot of Preissmann, described in the [SWMM Reference Manual, Volume II, addendum](https://www.epa.gov/system/files/documents/2022-02/swmm5-reference-manual-ii-addendum-20220210mas2wr-1.pdf).
- **Ends.** At its lower end the pipe goes on, just as full and just as steep. Water that stands higher than the ends of the street runs away there.

## Does it hold?

| Check | Simulation | Known answer |
|---|---|---|
| Depth of the largest flow in a round pipe | 93.8% of the width | 93.8% ([Igartua and Ponce, 2015](https://ponce.sdsu.edu/what_is_the_relative_depth.html)) |
| Largest flow against full flow | 1.076 | about 1.08 ([overview](https://en.wikipedia.org/wiki/Flow_in_partially_full_conduits)) |
| Steady flow in the pipe at 11.0, 40.3 and 73.5 l/s | 25.0, 50.0 and 75.0% full | the same, Manning |
| Slope of the pressure line at 1.5 times the full flow | 0.003375 | 0.003375, Manning |
| Small wave in a half full pipe | 1.25 m/s | 1.24 m/s |
| Pressure wave in the slot | 17.54 m/s | 17.56 m/s |
| Rain of 60 mm/h on a paved slope of 100 m at 1%, depth at its foot | 5.724 mm | 5.727 mm, kinematic wave ([formula](https://landlab.readthedocs.io/en/latest/tutorials/overland_flow/kinwave_implicit/kinwave_implicit_overland_flow.html)) |
| Time to take in 20, 50, 100 and 150 mm | 6.57, 31.45, 91.88 and 164.03 min | 6.55, 31.43, 91.86 and 164.00 min, exact solution of Green and Ampt |
| Water balance while rain and ground change, 729 m³ | error 1.2 × 10⁻¹⁰ m³ | 0 |

All of these are in `npm test`. They show that the equations are solved correctly. They do not show that a real street would behave exactly like this one.

## How sure is it?

Deepest water on the street after one hour of 60 mm, in cm, when one thing is changed:

| Changed | All asphalt | One side planted | Both sides planted |
|---|---|---|---|
| Nothing | 26.0 | 11.3 | 6.0 |
| Cells half as large | 26.7 | 11.7 | 6.1 |
| Pipe rougher, 0.015 | 27.6 | 13.1 | 6.9 |
| Pipe of 50 cm | 9.7 | 6.0 | 5.6 |
| Beds of sandy loam, about 3 times slower | 26.0 | 12.7 | 7.8 |
| Beds of sand, about 4 times faster | 26.0 | 6.0 | 3.5 |
| Soil already half wet | 26.0 | 12.0 | 6.8 |
| Beds only 10 cm lower than the street | 26.0 | 16.2 | 12.1 |
| Beds level with the street | 26.0 | 18.9 | 16.3 |

These runs are not part of `npm test`.

- **The hollow matters more than the soil.** In the first hour, with both sides planted, 486 m³ of rain fall. About 245 m³ wait in the beds, 104 m³ have soaked in, and most of the rest has gone through the pipe. This was a surprise. It means that a flat lawn beside the road would help much less than a lowered bed.
- **It has a limit.** With both sides planted, 60 mm an hour floods the street again to 14 cm after two hours. At 100 mm an hour, 20 cm stand on it after one hour.
- **After the rain** the beds are empty in 10 to 12 hours. The guide for real beds asks for less than 48 hours.
- **The pipe matters a lot.** With 50 cm instead of 40 cm the asphalt street hardly floods at 60 mm an hour. The project shows a street whose sewer is too small for the cloudburst, not every street.
- **The end of the pipe is an assumption.** If the sewer further down had room, more water would leave and the flood would come later. If it was already full, the flood would come earlier.

## What was not found

- No measurement of a flooded street that could be compared with this one directly.
- No free copy of the European standard for sewers with its table of design rains. So the page says only that sewers are not built for the rarest rain, and gives no fixed number of years.
- The pressure wave in a real pipe is much faster than 17.5 m/s. The slot makes it slow on purpose, so that the calculation stays stable. This changes how fast pressure travels along the 150 m, by seconds, but not how high the water stands.
