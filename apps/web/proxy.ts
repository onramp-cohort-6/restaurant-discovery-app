import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const SESSION_COOKIE_NAME = 'restaurant_discovery_app_session';

// Sign-in pages: signed-in users are sent on to the app
const authRoutes = ['/login', '/sign-up'];

// Open to everyone, signed in or not: the diner site
const publicRoutes = [
  '/search',
  '/restaurants',
  '/branches',
  // An emailed link works while signed in too: it may be for another account
  '/auth/verify',
];

// Where '/' and a signed-in user on a sign-in page lead (the Home page with For
// You replaces it in M3)
const HOME_ROUTE = '/search';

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
      ? NextResponse.redirect(new URL(HOME_ROUTE, request.url))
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
