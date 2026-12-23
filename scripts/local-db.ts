/**
 * Stops tools that wipe or fill a database from touching a remote one (such as production on Supabase).
 * .env may point at either, so the address itself is checked. Never prints it.
 */
export function assertLocalDatabase(tool: string): void {
  for (const name of ["DATABASE_URL", "DIRECT_URL"]) {
    const value = process.env[name];
    if (!value) continue;
    let host = "";
    try {
      host = new URL(value).hostname;
    } catch {
      /* not a URL: refused below */
    }
    if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
      console.error(`Refusing to run ${tool}: ${name} is not a database on this computer.`);
      process.exit(1);
    }
  }
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/local-db.ts")) assertLocalDatabase(process.argv[2] ?? "this command");
