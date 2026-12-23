import { type NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** The signed-in user's own profile photo. Other people's photos are never served. */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return new NextResponse(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  const avatar = await prisma.userAvatar.findUnique({ where: { userId: session.userId } });
  if (!avatar) return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  // Pages link to /api/avatar?v=<updatedAt>: that exact version may be cached for good, since a new
  // photo gets a new URL. Without a matching version the response is never cached.
  const versioned = req.nextUrl.searchParams.get("v") === String(avatar.updatedAt.getTime());
  return new NextResponse(new Uint8Array(avatar.data), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": versioned ? "private, max-age=31536000, immutable" : "private, no-store",
      // The URL is the same shape for everyone, so a shared browser must not reuse the last person's photo.
      Vary: "Cookie",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
