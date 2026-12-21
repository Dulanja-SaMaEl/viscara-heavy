import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/logout"];

// Routes a POS Cashier ("cashier") is permitted to access
function isCashierAllowedPath(pathname: string, method: string): boolean {
  // UI pages allowed for Cashier: POS Counter & Printable Invoice view
  if (pathname === "/") return true;
  if (pathname.startsWith("/invoices/") && pathname.endsWith("/print")) {
    return true;
  }

  // Auth self-inspection
  if (pathname === "/api/auth/me" || pathname === "/api/auth/logout") {
    return true;
  }

  // API endpoints required for POS checkout & printing
  if (pathname === "/api/products" && method === "GET") return true;
  if (pathname === "/api/settings" && method === "GET") return true;
  if (pathname === "/api/customers" && (method === "GET" || method === "POST")) {
    return true;
  }
  if (pathname === "/api/sales" && method === "POST") return true;
  if (
    /^\/api\/sales\/[^/]+$/.test(pathname) &&
    method === "GET"
  ) {
    return true;
  }

  return false;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow Next.js internals & static assets
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  // Public auth endpoints / login page
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (pathname === "/login" && session) {
      return NextResponse.redirect(
        new URL(session.role === "admin" ? "/dashboard" : "/", request.url)
      );
    }
    return NextResponse.next();
  }

  // Require login for everything else
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Unauthorized — please sign in" },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  // Role-based access control: Cashier restricted strictly to POS + Invoice Print
  if (session.role === "cashier" && !isCashierAllowedPath(pathname, request.method)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Forbidden — Admin access required" },
        { status: 403 }
      );
    }
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicon.png|manifest.webmanifest|sw.js|offline.html|icons/).*)",
  ],
};
