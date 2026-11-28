import type { NextRequest } from "next/server";
import { getPhoto } from "@/controllers/diagnoses";
import { AuthError, requireSession } from "@/lib/auth/require-session";

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/photos/[id]">,
) {
  let session: Awaited<ReturnType<typeof requireSession>>;
  try {
    session = await requireSession();
  } catch (err) {
    if (err instanceof AuthError)
      return Response.json({ error: err.message }, { status: 401 });
    throw err;
  }

  const photo = await getPhoto(session, (await ctx.params).id);
  if (!photo)
    return Response.json({ error: "Foto no encontrada." }, { status: 404 });

  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.contentType,
      // Photos never change once stored; private because they need a session.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
