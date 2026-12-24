# The study behind the project

Why a street floods in heavy rain, what planted ground changes, and how far this simulation can be trusted.

## What happens

Asphalt takes in almost no water. Rain runs over it as a thin film, reaches a storm drain and falls into the sewer. This works until the pipe is full. From then on more water arrives than the pipe can carry. The pressure in the pipe rises, the water climbs up in the shafts of the drains, and in the lowest place it comes out again onto the street.

Planted beds change this in two ways. They lie lower than the street, so they fill first and hold water back. And their soil lets the water sink in, slowly but for many hours. A planted roof keeps the first part of the rain and lets the rest run.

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
| Green roof | keeps the first 30 mm | 10 cm of soil with 30% free room, as in the beds. The US EPA gives [two to four inches of growing medium](https://www.epa.gov/heatislands/using-green-roofs-reduce-heat-islands), 5 to 10 cm, for a thin green roof. No measured number of millimetres was found on the pages read |
| Rain of 120 mm/h for 30 minutes | 60 mm | chosen as a rare cloudburst. It is above the highest German warning level |
| Block of 64 m by 27 m, and 8 m of paved yards behind the houses | 2,144 m² | invented |
| Slopes: 2% along towards the café, 2% across the road | | invented |
| Pipe: 25 cm wide, slope 0.2%, top 90 cm below the gutter | | invented. Full, it carries 26.6 l/s, which is 44.7 mm of rain an hour |
| Six storm drains, each with 0.12 m² of opening | | invented |
| Step of the café, 5 cm | | invented |

## The model

- **Surface.** 64 by 27 cells of one metre. Water runs in two directions, driven by the slope of its surface, with Manning friction (shallow water without the advection term). On smooth asphalt this method let the water slosh from cell to cell, by about 10 cm in 2 seconds. Mixing a fifth of the neighbouring flows into each flow stops it, an idea of [de Almeida and others, 2012](https://doi.org/10.1029/2011WR011570). Houses are walls. Each roof and yard drains through two rain pipes onto the pavement.
- **Green roofs.** They keep the rain until 30 mm are in, and then let all of it run.
- **Soil.** Green and Ampt: the soil takes in water fast at first and slower later. It has room for 24 cm of water. It passes water on to the ground below, faster the fuller it is. This last rule is a simplification made for this project, not from a source.
- **Drains.** Flow over an edge when the water is shallow, flow through an opening when it is deep. When the pressure line of the pipe is above the street, water flows up.
- **Pipe.** The Saint-Venant equations, in 64 cells. Above the top of the pipe the water stands in a thought slot with 1% of the pipe width. Its level is the pressure. This is the slot of Preissmann, described in the [SWMM Reference Manual, Volume II, addendum](https://www.epa.gov/system/files/documents/2022-02/swmm5-reference-manual-ii-addendum-20220210mas2wr-1.pdf).
- **Ends.** At its lower end the pipe goes on, just as full and just as steep. No water crosses the edges of the block on the street, as if the neighbouring streets had the same flood.

## Does it hold?

| Check | Simulation | Known answer |
|---|---|---|
| Depth of the largest flow in a round pipe | 93.8% of the width | 93.8% ([Igartua and Ponce, 2015](https://ponce.sdsu.edu/what_is_the_relative_depth.html)) |
| Largest flow against full flow | 1.076 | about 1.08 ([overview](https://en.wikipedia.org/wiki/Flow_in_partially_full_conduits)) |
| Steady flow in the pipe at 3.6, 13.3 and 24.3 l/s | 25.0, 50.0 and 75.0% full | the same, Manning |
| Slope of the pressure line at 1.5 times the full flow | 0.0045 | 0.0045, Manning |
| Small wave in a half full pipe | 0.99 m/s | 0.98 m/s |
| Pressure wave in the slot | 13.87 m/s | 13.88 m/s |
| Rain of 60 mm/h on a paved slope of 100 m at 1%, depth at its foot | 5.724 mm | 5.727 mm, kinematic wave ([formula](https://landlab.readthedocs.io/en/latest/tutorials/overland_flow/kinwave_implicit/kinwave_implicit_overland_flow.html)) |
| Time to take in 20, 50, 100 and 150 mm | 6.57, 31.45, 91.88 and 164.03 min | 6.55, 31.43, 91.86 and 164.00 min, exact solution of Green and Ampt |
| Water balance while rain and ground change, 166 m³ | error below 10⁻¹⁰ m³ | 0 |

All of these are in `npm test`. They show that the equations are solved correctly. They do not show that a real street would behave exactly like this one.

## How sure is it?

Highest water at the café door in cm, when one thing is changed. The step is 5 cm high.

| Changed | Nothing planted | Five at the ends | Three roofs, two beds | Four near the café | Five around the café |
|---|---|---|---|---|---|
| Nothing | 11.0 | 7.2 | 6.1 | 4.2 | 3.8 |
| Cells half as large | 10.7 | 6.8 | 6.1 | 4.0 | 3.7 |
| Pipe rougher, 0.015 | 12.3 | 8.5 | 7.5 | 5.8 | 5.0 |
| Pipe of 30 cm | 4.1 | 0.3 | 0.4 | 0.3 | 0.3 |
| No paved yards behind the houses | 5.4 | 0.9 | 0.3 | 0.2 | 0.2 |
| Beds of sandy loam, about 3 times slower | 11.0 | 7.4 | 6.4 | 4.8 | 4.5 |
| Soil already half wet | 11.0 | 7.6 | 6.6 | 5.0 | 4.8 |
| Beds only 10 cm lower than the street | 11.0 | 9.3 | 7.5 | 7.9 | 7.4 |
| Beds level with the street | 11.0 | 10.0 | 8.5 | 10.1 | 9.9 |

These runs are not part of `npm test`.

- **The order is steadier than the numbers.** Beds in the hollow are better than beds at the ends as long as the beds are low. When they are level with the street, the place hardly matters, and the roofs do more.
- **The hollow of the bed matters more than its soil.** With five beds around the café, 49 m³ wait on the beds after half an hour, and 7 m³ have soaked in.
- **Whether the café stays dry is a close call.** With a rougher pipe, five places are right at the limit and four are not enough. So the game shows how the parts work together. It does not say what a real street would need.
- **The pipe matters a lot.** With 30 cm instead of 25 cm the café stays dry without any planting. The project shows a street whose sewer is too small for the cloudburst, not every street.
- **Four places are enough, three are not.** Among the ten places that help most, all 120 sets of three were tried. The best leaves 6.0 cm at the door. Of the 210 sets of four, 113 keep the café dry.

## What was not found

- No measurement of a flooded street that could be compared with this one directly.
- No free copy of the European standard for sewers with its table of design rains. So the page says only that sewers are not built for the rarest rain, and gives no fixed number of years.
- The pressure wave in a real pipe is much faster than 13.9 m/s. The slot makes it slow on purpose, so that the calculation stays stable. This changes how fast pressure travels along the 64 m, by seconds, but not how high the water stands.
