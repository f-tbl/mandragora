import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";
import { env } from "@/lib/env";

const PUBLIC_PATHS = ["/login", "/api/auth/login"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const session = verifySessionToken(
    request.cookies.get(SESSION_COOKIE)?.value,
    env().SESSION_SECRET,
  );
  const isApi = pathname.startsWith("/api/");

  if (PUBLIC_PATHS.includes(pathname)) {
    return session && pathname === "/login"
      ? NextResponse.redirect(new URL("/", request.url))
      : NextResponse.next();
  }

  if (!session) {
    if (isApi) {
      return NextResponse.json(
        { error: "Inicia sesión para continuar." },
        { status: 401 },
      );
    }
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  if (/^\/(api\/)?admin(\/|$)/.test(pathname) && session.role !== "admin") {
    return isApi
      ? NextResponse.json(
          { error: "No tienes permiso para esta acción." },
          { status: 403 },
        )
      : NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Static assets, PWA files and metadata images stay public so the app can be installed.
  matcher: [
    "/((?!_next/static|_next/image|icons/|favicon.ico|icon.svg|apple-icon.png|opengraph-image.png|manifest.webmanifest|sw.js).*)",
  ],
};
