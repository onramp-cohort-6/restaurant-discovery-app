import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const SESSION_COOKIE_NAME = 'restaurant_discovery_app_session';

// Sign-in pages: signed-in users are sent on to the app
const authRoutes = ['/login', '/auth/verify'];

// The diner site: open to everyone, signed in or not
const publicRoutes = ['/search', '/restaurants', '/branches'];

// Where '/' leads, for everyone (the Home page with For You replaces it in M3)
const HOME_ROUTE = '/search';

// Default landing page for authenticated users
const DEFAULT_AUTHENTICATED_ROUTE = '/dashboard';

function matches(routes: string[], pathname: string): boolean {
  return routes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME);
  const isAuthenticated = !!sessionCookie?.value;

  if (pathname === '/') {
    return NextResponse.redirect(new URL(HOME_ROUTE, request.url));
  }

  if (matches(publicRoutes, pathname)) {
    return NextResponse.next();
  }

  // Redirect authenticated users away from the sign-in pages
  if (matches(authRoutes, pathname)) {
    return isAuthenticated
      ? NextResponse.redirect(new URL(DEFAULT_AUTHENTICATED_ROUTE, request.url))
      : NextResponse.next();
  }

  // Everything else needs a session
  if (!isAuthenticated) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (images, etc.)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)',
  ],
};
