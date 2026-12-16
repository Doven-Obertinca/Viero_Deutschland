import { resolveProductId } from "@/lib/shopware/resolve";
import { isShopwareId } from "@/lib/shopware/urls";
import { contactPath } from "@/lib/content/contact-route";
import { academyPath } from "@/lib/content/academy-route";
import { aboutPath } from "@/lib/content/about-route";
import { NextResponse, type NextRequest } from "next/server";
import { releasePolicy } from "@/lib/release";
// Block diagnostics before rendering/streaming so production always returns HTTP 404.
export async function proxy(request: NextRequest) {
  const release = releasePolicy();
  // Resolve legacy product aliases before streaming, preserving a true permanent
  // redirect status without reading an authenticated customer's session.
  if (request.nextUrl.pathname.startsWith("/produkt/")) {
    try {
      const slug = request.nextUrl.pathname
        .slice("/produkt/".length)
        .split("/")
        .filter(Boolean)
        .map(decodeURIComponent);
      if (!(slug.length === 1 && isShopwareId(slug[0]))) {
        const id = await resolveProductId(slug, "");
        if (id && isShopwareId(id)) {
          const url = request.nextUrl.clone();
          url.pathname = `/produkt/${id}`;
          return NextResponse.redirect(url, 308);
        }
      }
    } catch {
      /* The page handles unavailable/missing source data with noindex. */
    }
  }
  if (/^\/Kontakt\/?$/.test(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = contactPath;
    return NextResponse.redirect(url, 308);
  }
  if (/^\/Akademie\/?$/.test(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = academyPath;
    return NextResponse.redirect(url, 308);
  }
  if (/^\/UEber-uns\/?$/.test(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = aboutPath;
    return NextResponse.redirect(url, 308);
  }
  if (
    request.nextUrl.pathname === "/Toenung" ||
    request.nextUrl.pathname === "/Toenung/"
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/toenung";
    return NextResponse.redirect(url, 308);
  }
  if (
    (request.nextUrl.pathname === "/dev" ||
      request.nextUrl.pathname.startsWith("/dev/")) &&
    process.env.NODE_ENV !== "development"
  ) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "no-store",
      },
    });
  }
  const response = NextResponse.next();
  if (release.preview) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Cache-Control", "private, no-store");
  }
  if (/^\/(konto|kasse|warenkorb)(?:\/|$)/.test(request.nextUrl.pathname)) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}
export const config = {
  matcher: ["/:path*"],
};
