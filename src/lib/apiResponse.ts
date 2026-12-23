import { NextResponse } from "next/server";

/** JSON holding a signed-in person's data: never stored by the browser or a proxy. */
export function privateJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function tooMany(waitMs: number): NextResponse {
  return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(Math.ceil(waitMs / 1000)) } });
}

/** Read a request body as text, giving up (null) as soon as it passes `max` bytes, whatever Content-Length says. */
export async function readLimited(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString("utf8");
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
}
