# Finished buildings

One folder per finished building in `docs/screenshots/finished-buildings/` (local only: `screenshots/` is git-ignored), with screenshots of it from several directions.

| Building | Place it | Saved as |
| --- | --- | --- |
| `simple-pale-oak-house/` | `/build simple_pale_oak_house` | `packages/shared/src/blueprints/simplePaleOakHouse.ts` |
| `pale-oak-starter-house/` | `/build pale_oak_starter_house` | `packages/shared/src/blueprints/paleOakStarterHouse.ts` |
| `oak-haven/` | `/build oak_haven` | `packages/shared/src/blueprints/oakHaven.ts` |
| `pale-town/` | `/build pale_town` | generator only: `packages/shared/src/paleTown.ts` and `paleDecor.ts` |

Each building is saved as a **blueprint** (data, one layout per facing) and can be set down anywhere with
`placeBlueprint(world, BLUEPRINTS.simple_pale_oak_house, x, groundY, z, facing)` (from `@solrift/shared`).
Its generator (`packages/shared/src/simplePaleHouse.ts`, `paleOakStarterHouse.ts`) is the source; after changing it run
`npx tsx scripts/export-blueprints.ts` to save the new blueprint (a test fails until you do).

## Oak Haven

Built from the wbuilds.app guide (133 steps). Its exterior was then re-skinned to the same palette as the two pale oak houses (pale oak planks and white stripped posts, deepslate tile roof) so the three stand together as one village; the guide itself uses oak and deepslate brick. The overall shape, the materials, the windows, the roof terrace, the wall of 42 chests,
the workshop wall and the loft bed follow the guide; the exact outline of the roof, the lean-to porch and the terrace are read off the
guide's pictures and are an approximation. It added three blocks to the game: the **beehive**, the **fletching table** and the
**end rod** (the guide's trapped chests are plain chests). Besides the nine outside views there are two inside ones
(`10-interior-workshop.png`, `11-interior-loft-bed.png`).

## Pale Town

The three houses, six small cottages, market stalls, a farm, a pond and an orchard, in one pale oak, spruce and deepslate tile palette (`paleTown.ts`). Its
decorations come from the Decoration section of wbuilds.app and live in `paleDecor.ts`. Each follows the guide's materials and overall shape, in the town's palette,
and the exact outlines are read off the guide's pictures, so they are approximations:

| Decoration (guide) | Where |
| --- | --- |
| Medieval Lamp Post, Old Fashioned Lamp Post | Medieval ones round the plaza and along the main street, old fashioned ones along the lanes |
| Town Bell | Across the north lane |
| Medieval Clocktower | End of the north lane |
| Garden Gate | Across the north and south lanes |
| Cobblestone Fountain, Garden Fountain | East of the plaza; south-west of the plaza |
| Rose Garden, Planter Garden | South-east of the plaza; three planter beds on the street verges |
| Hanging Plants | Beside the Garden Fountain |
| Flower Shop, Plant Market Stall | North side of the plaza (the stall is the town's stall in green and white with pots) |
| Butcher's stall | Main street, south side (the guide's Meat Shop is nether red and was not copied; this is a red and white stall) |
| Small Windmill, Horse Stable | South of the farm |
| Medieval Entrance, Village Wall | A village wall in the town palette (stone base, pale oak posts, tile caps) runs all the way round the town, with a tower in each corner and two gates (east and west) on the main street; bushes, flowers and trees grow outside the wall, leaving the approach to each gate clear |

The game has no bell, hopper or clock block, so the bell is a gold block on a chain, the lamp arms are deepslate and the clock is sandstone with deepslate hands.

### The Undercroft (the cave where newcomers wake)

`paleCave.ts`. In the north-west of the town, a cellar house (stone brick, pale oak, tile hip roof) stands beside a gravel path from the north lane. A three-wide
stone-brick stair goes fourteen blocks down from its floor to a timbered hall: spruce floor with a red runway, stone-brick course under spruce walls with log pillars,
a plank roof on log beams, lanterns on chains, four cots under the north wall, the healer's bookshelves with an enchanting table and candles, workbenches (lectern,
crafting table, furnace, blast furnace, smoker, barrels) and chests at the far end. The hall's look follows the "Underground Starter Base" guide on wbuilds.app (a dug-in
room of spruce and oak planks with red carpet, bookshelves, an enchanting table, barrels and chests). A short tunnel from the hall opens into a natural cavern with rough
rock, moss and gravel, a pool, dripstone, a little amethyst and some ore, and lanterns on cobblestone posts. Everything below ground is boxed in by blocks of its own,
so the cave is sealed whatever the ground round it is made of; it is part of the `/build pale_town` structure and has no spawn rule of its own (a game mode that wants
newcomers to wake there can use the hall's floor at plan (-50..-65, -33..-21), 14 blocks under the grass).
