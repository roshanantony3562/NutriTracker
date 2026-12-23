/**
 * Copies every record from a SQLite backup into an EMPTY PostgreSQL database with the same Prisma schema.
 *
 *   npx tsx --env-file=.env scripts/migrate-sqlite-to-postgres.ts <backup.db>            dry run: everything is checked, then rolled back
 *   npx tsx --env-file=.env scripts/migrate-sqlite-to-postgres.ts <backup.db> --commit   really keeps the data
 *
 * - The SQLite file is opened read-only.
 * - It refuses to start unless every target table is empty, so it can never overwrite anything.
 * - One transaction: all tables are read back and compared value by value BEFORE the commit, and any
 *   difference rolls everything back.
 * Needs DIRECT_URL (a session connection); a transaction pooler is not meant for one long transaction.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Prisma, PrismaClient } from "@prisma/client";

const file = process.argv[2];
const commit = process.argv.includes("--commit");
if (!file || !existsSync(file)) throw new Error("Give the path of the SQLite backup");
if (!process.env.DIRECT_URL) throw new Error("DIRECT_URL is not set");

const NOT_IN_SQLITE = new Set(["RateLimit"]);
type Row = Record<string, unknown>;
type Field = { name: string; type: string };
type Delegate = { count(): Promise<number>; createMany(a: { data: Row[] }): Promise<{ count: number }>; findMany(): Promise<Row[]> };

const models = Prisma.dmmf.datamodel.models
  .filter((m) => !NOT_IN_SQLITE.has(m.name))
  .map((m) => ({
    name: m.name,
    fields: m.fields.filter((f) => f.kind === "scalar").map((f): Field => ({ name: f.name, type: f.type })),
    parents: m.fields.filter((f) => f.relationFromFields?.length).map((f) => f.type).filter((t) => t !== m.name),
  }));

/** Parents before children, so foreign keys always hold. */
const order: typeof models = [];
while (order.length < models.length) {
  const ready = models.filter((m) => !order.includes(m) && m.parents.every((p) => order.some((o) => o.name === p)));
  if (!ready.length) throw new Error("Circular relations");
  order.push(...ready);
}

function convert(v: unknown, type: string, where: string): unknown {
  if (v === null) return null;
  switch (type) {
    case "Boolean":
      if (v !== 0 && v !== 1) throw new Error(`Unexpected boolean in ${where}`);
      return v === 1;
    case "DateTime": {
      const d = new Date(v as number | string);
      if (Number.isNaN(d.getTime())) throw new Error(`Unexpected date in ${where}`);
      return d;
    }
    default:
      return v;
  }
}

/** The same text for the same value, whichever database it came from. */
const canonical = (v: unknown) => (v === null ? null : v instanceof Date ? `d${v.getTime()}` : v instanceof Uint8Array ? `b${Buffer.from(v).toString("base64")}` : v);
function digest(rows: Row[], fields: Field[]): string {
  const h = createHash("sha256");
  for (const line of rows.map((r) => JSON.stringify(fields.map((f) => canonical(r[f.name])))).sort()) h.update(line + "\n");
  return h.digest("hex");
}

class DryRun extends Error {}

async function main() {
  const before = createHash("sha256").update(readFileSync(file)).digest("hex");
  const sqlite = new DatabaseSync(file, { readOnly: true });
  if (Object.values(sqlite.prepare("PRAGMA integrity_check").get()!)[0] !== "ok") throw new Error("The SQLite file failed its integrity check");
  const known = new Set(models.map((m) => m.name));
  const extra = sqlite.prepare("select name from sqlite_master where type='table' and name not like 'sqlite_%' and name <> '_prisma_migrations'").all().map((t) => String(t.name)).filter((t) => !known.has(t));
  if (extra.length) throw new Error(`SQLite tables without a model: ${extra.join(", ")}`);

  const prisma = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL });
  let total = 0;
  try {
    await prisma.$transaction(
      async (tx) => {
        const table = (name: string) => (tx as unknown as Record<string, Delegate>)[name[0].toLowerCase() + name.slice(1)];
        for (const m of models) if (await table(m.name).count()) throw new Error(`Target table ${m.name} is not empty. Nothing was changed.`);
        const source = new Map<string, Row[]>();
        for (const m of order) {
          const columns = sqlite.prepare(`select name from pragma_table_info('${m.name}')`).all().map((c) => String(c.name));
          const missing = columns.filter((c) => !m.fields.some((f) => f.name === c));
          if (missing.length) throw new Error(`${m.name}: columns without a field: ${missing.join(", ")}`);
          const rows = sqlite.prepare(`select * from "${m.name}" order by rowid`).all().map((r) => Object.fromEntries(m.fields.map((f) => [f.name, convert(r[f.name], f.type, `${m.name}.${f.name}`)])));
          source.set(m.name, rows);
          for (let i = 0; i < rows.length; i += 2000) await table(m.name).createMany({ data: rows.slice(i, i + 2000) });
        }
        let bad = 0;
        for (const m of order) {
          const expected = source.get(m.name)!;
          const actual = await table(m.name).findMany();
          const same = expected.length === actual.length && digest(expected, m.fields) === digest(actual, m.fields);
          if (!same) bad++;
          total += actual.length;
          console.log(`${m.name.padEnd(20)} ${String(expected.length).padStart(6)} → ${String(actual.length).padStart(6)}  ${same ? "identical" : "DIFFERENT"}`);
        }
        if (bad) throw new Error(`${bad} table(s) differ. Everything was rolled back.`);
        if (!commit) throw new DryRun();
      },
      { maxWait: 20_000, timeout: 15 * 60_000 },
    );
    console.log(`\nCOMMITTED: ${total} records in ${models.length} tables, every value identical.`);
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
    console.log(`\nDRY RUN OK: ${total} records in ${models.length} tables copied, compared identical, and rolled back.`);
  } finally {
    await prisma.$disconnect();
    sqlite.close();
  }
  if (createHash("sha256").update(readFileSync(file)).digest("hex") !== before) throw new Error("The SQLite file changed during the copy");
}

main().catch((e) => {
  // Prisma errors can quote the connection's host or a row, so only the short reason is shown.
  const known = e instanceof Prisma.PrismaClientKnownRequestError || e instanceof Prisma.PrismaClientInitializationError || e instanceof Prisma.PrismaClientUnknownRequestError;
  console.error("FAILED:", known ? `${e.name} ${"code" in e ? e.code : ((e as { errorCode?: string }).errorCode ?? "")}` : (e as Error).message);
  process.exitCode = 1;
});
