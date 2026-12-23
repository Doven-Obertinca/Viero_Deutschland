import { resolveProductId } from "@/lib/shopware/resolve";
import { isShopwareId } from "@/lib/shopware/urls";
import { contactPath } from "@/lib/content/contact-route";
import { academyPath } from "@/lib/content/academy-route";
import { aboutPath } from "@/lib/content/about-route";
import { NextResponse, type NextRequest } from "next/server";
import { storefrontOrigin } from "@/lib/shopware/config";
import { releasePolicy } from "@/lib/release";
// Block diagnostics before rendering/streaming so production always returns HTTP 404.
export async function proxy(request: NextRequest) {
  const release = releasePolicy();
  if (
    release.live &&
    request.headers.get("host")?.toLowerCase() !== "viero-deutschland.de"
  ) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    });
  }
  // Old email links and media references must survive the public domain move.
  // Never forward the browser's cookies or POST bodies to the origin.
  const path = request.nextUrl.pathname;
  if (
    ["GET", "HEAD"].includes(request.method) &&
    (/^\/account\/order\/[a-z0-9_-]{32}\/?$/i.test(path) ||
      /^\/(?:media|thumbnail|widgets\/cms|account\/(?:recover|register|registration|confirm)|registrierung|Datenschutz|agb)(?:\/|$)/i.test(
        path,
      ))
  ) {
    const origin = storefrontOrigin();
    if (origin !== request.nextUrl.origin) {
      const url = new URL(origin);
      url.pathname = path;
      url.search = request.nextUrl.search;
      return NextResponse.redirect(url, {
        status: 307,
        headers: {
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
          "X-Robots-Tag": "noindex",
        },
      });
    }
  }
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
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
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
  matcher: ["/((?!brand/).*)"],
};
