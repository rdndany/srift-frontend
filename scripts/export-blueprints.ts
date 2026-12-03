/**
 * Saves the buildings that have a generator as blueprint files (packages/shared/src/blueprints/*.ts), so they can be placed from data.
 * Run it after changing a generator:  npx tsx scripts/export-blueprints.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { captureBlueprint } from '../packages/shared/src/blueprint';
import { OAK_HAVEN, placeOakHaven } from '../packages/shared/src/oakHaven';
import { PALE_OAK_STARTER_HOUSE, placePaleOakStarterHouse } from '../packages/shared/src/paleOakStarterHouse';
import { SIMPLE_PALE_HOUSE, placeSimplePaleOakHouse } from '../packages/shared/src/simplePaleHouse';

const OUT = new URL('../packages/shared/src/blueprints/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const jobs = [
  {
    file: 'simplePaleOakHouse.ts',
    constName: 'SIMPLE_PALE_OAK_HOUSE_BLUEPRINT',
    data: captureBlueprint('simple_pale_oak_house', 'the simple pale oak house', SIMPLE_PALE_HOUSE.height, placeSimplePaleOakHouse),
  },
  {
    file: 'paleOakStarterHouse.ts',
    constName: 'PALE_OAK_STARTER_HOUSE_BLUEPRINT',
    data: captureBlueprint('pale_oak_starter_house', 'the pale oak starter house', PALE_OAK_STARTER_HOUSE.height, placePaleOakStarterHouse),
  },
  {
    file: 'oakHaven.ts',
    constName: 'OAK_HAVEN_BLUEPRINT',
    data: captureBlueprint('oak_haven', 'Oak Haven', OAK_HAVEN.height, placeOakHaven),
  },
];

for (const { file, constName, data } of jobs) {
  const f = data.facings;
  const body =
    `import type { BlueprintData } from '../blueprint';\n\n` +
    `// Written by scripts/export-blueprints.ts from the generator. Do not edit by hand; run the script again.\n` +
    `export const ${constName}: BlueprintData = {\n` +
    `  name: ${JSON.stringify(data.name)},\n` +
    `  label: ${JSON.stringify(data.label)},\n` +
    `  height: ${data.height},\n` +
    `  palette: ${JSON.stringify(data.palette)},\n` +
    `  facings: [\n${f.map((v) => `    ${JSON.stringify(v)},\n`).join('')}  ],\n` +
    `};\n`;
  writeFileSync(new URL(file, OUT), body);
  console.log(`${file}: ${data.palette.length} kinds of block, ${f[0].cells.length / 4} cells`);
}
