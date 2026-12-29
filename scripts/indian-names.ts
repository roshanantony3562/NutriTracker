/**
 * Add Indian search names (src/data/indian-names.ts) to the shared foods.
 *
 *   npm run names:indian               show what would change, write nothing
 *   npm run names:indian -- --commit   write it
 *
 * Only `Food.localNames` of shared foods is changed, and names are only ever added. Users' own foods are not touched.
 * Safe to run again: names that are already there are skipped.
 */
import { PrismaClient } from "@prisma/client";
import { indianNamesFor } from "../src/data/indian-names";

const prisma = new PrismaClient();
const commit = process.argv.includes("--commit");

async function main() {
  const foods = await prisma.food.findMany({ where: { createdById: null }, select: { id: true, name: true, localNames: true } });
  // Group by the new value: a few hundred updates instead of one per food.
  const groups = new Map<string, { from: string; to: string; ids: string[]; names: string[] }>();
  for (const f of foods) {
    const current = JSON.parse(f.localNames) as string[];
    const have = new Set(current.map((n) => n.toLowerCase()));
    const add = indianNamesFor(f.name).filter((n) => !have.has(n.toLowerCase()));
    if (!add.length) continue;
    const to = JSON.stringify([...current, ...add]);
    const key = `${f.localNames}>${to}`;
    const g = groups.get(key) ?? { from: f.localNames, to, ids: [], names: [] };
    g.ids.push(f.id);
    g.names.push(f.name);
    groups.set(key, g);
  }
  const list = [...groups.values()];
  const total = list.reduce((n, g) => n + g.ids.length, 0);
  for (const g of list) console.log(`${String(g.ids.length).padStart(4)}  ${g.to}  <-  ${g.names.slice(0, 4).join(" ; ")}`);
  console.log(`${foods.length} shared foods, ${total} get new names (${list.length} groups).`);
  if (!commit) return console.log("Nothing written. Add --commit to write.");
  // All or nothing. `localNames: from` makes a food that changed meanwhile fail the count check below.
  const done = await prisma.$transaction(list.map((g) => prisma.food.updateMany({ where: { id: { in: g.ids }, localNames: g.from }, data: { localNames: g.to } })));
  const written = done.reduce((n, r) => n + r.count, 0);
  console.log(`Written: ${written} of ${total}.`);
  if (written !== total) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
