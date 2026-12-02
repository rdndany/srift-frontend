# Finished buildings

One folder per finished building in `docs/screenshots/finished-buildings/` (local only: `screenshots/` is git-ignored), with screenshots of it from several directions.

| Building | Place it | Saved as |
| --- | --- | --- |
| `simple-pale-oak-house/` | `/build simple_pale_oak_house` | `packages/shared/src/blueprints/simplePaleOakHouse.ts` |
| `pale-oak-starter-house/` | `/build pale_oak_starter_house` | `packages/shared/src/blueprints/paleOakStarterHouse.ts` |

Each building is saved as a **blueprint** (data, one layout per facing) and can be set down anywhere with
`placeBlueprint(world, BLUEPRINTS.simple_pale_oak_house, x, groundY, z, facing)` (from `@solrift/shared`).
Its generator (`packages/shared/src/simplePaleHouse.ts`, `paleOakStarterHouse.ts`) is the source; after changing it run
`npx tsx scripts/export-blueprints.ts` to save the new blueprint (a test fails until you do).
