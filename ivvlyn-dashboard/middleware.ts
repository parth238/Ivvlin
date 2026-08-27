import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createSupabaseMiddlewareClient } from "@/lib/supabase/middleware";
import type { UserRole } from "@/lib/types";

const PUBLIC_PATHS = new Set([
  "/",
  "/agents",
  "/pricing",
  "/about",
  "/contact",
  "/login",
  "/login/ssp",
  "/login/airen",
  "/login/18th-avenue",
]);
const STATIC_PREFIXES = ["/_next", "/favicon.ico", "/assets", "/opengraph-image", "/twitter-image"];

function withPath(req: NextRequest, pathname: string) {
  const url = req.nextUrl.clone();
  url.pathname = pathname;
  return url;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return NextResponse.next();

  const isPublicPath = PUBLIC_PATHS.has(pathname);
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isDashboardRoute = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isSalespersonRoute = pathname === "/salesperson" || pathname.startsWith("/salesperson/");
  if (!isPublicPath && !isAdminRoute && !isDashboardRoute && !isSalespersonRoute) return NextResponse.next();

  const res = NextResponse.next();
  const supabase = createSupabaseMiddlewareClient(req, res);
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData.session?.user;

  if (!user) {
    if (isAdminRoute || isDashboardRoute || isSalespersonRoute) {
      const loginUrl = withPath(req, "/login");
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return res;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = (profile as unknown as { role?: UserRole | null } | null | undefined)?.role ?? undefined;

  if (pathname === "/login" || pathname.startsWith("/login/")) {
    if (role === "admin") return NextResponse.redirect(withPath(req, "/admin"));
    if (role === "client") return NextResponse.redirect(withPath(req, "/dashboard"));
    if (role === "salesperson") return NextResponse.redirect(withPath(req, "/salesperson"));
    return res;
  }

  if (!role) {
    // Keep client dashboards reachable for authenticated users even if profile
    // role lookup is delayed/missing due RLS/session propagation.
    if (isDashboardRoute || isSalespersonRoute) return res;
    return NextResponse.redirect(withPath(req, "/login"));
  }

  // Route gating
  if (isAdminRoute) {
    if (role === "admin") return res;
    if (role === "salesperson") return NextResponse.redirect(withPath(req, "/salesperson"));
    return NextResponse.redirect(withPath(req, "/dashboard"));
  }

  if (isDashboardRoute) {
    if (role === "client" || role === "admin") return res;
    if (role === "salesperson") return NextResponse.redirect(withPath(req, "/salesperson"));
    return NextResponse.redirect(withPath(req, "/login"));
  }

  if (isSalespersonRoute) {
    if (role === "salesperson") return res;
    if (role === "client") return NextResponse.redirect(withPath(req, "/dashboard"));
    if (role === "admin") return NextResponse.redirect(withPath(req, "/admin"));
    return NextResponse.redirect(withPath(req, "/login"));
  }

  return res;
}

export const config = {
  matcher: ["/((?!.*\\..*|_next).*)"],
};

