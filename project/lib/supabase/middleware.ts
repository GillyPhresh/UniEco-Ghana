import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseConfig } from './config';
import { safeInternalPath } from '@/lib/auth/redirects';
import { parseRegistrationAccess, SELLER_UPGRADE_PATH } from '@/lib/auth/registration-access';
import { getModeratorPermissionForAdminPath } from '@/lib/auth/admin-route-policy';
import { COURIER_WORK_PATH } from '@/lib/courier/domain';

type CookieToSet = {
  name: string;
  value: string;
  options: Parameters<NextResponse['cookies']['set']>[2];
};

export async function updateSession(request: NextRequest) {
  const { url, anonKey } = getSupabaseConfig();
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    url,
    anonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Most public visits have no Supabase session at all. Avoid a network auth
  // round-trip for those requests; protected routes still redirect below.
  // Supabase SSR stores the session in `sb-<project>-auth-token` (possibly
  // split into numbered cookie chunks).
  const hasSessionCookie = request.cookies.getAll().some(({ name }) =>
    /^sb-[a-z0-9-]+-auth-token(?:\.\d+)?$/i.test(name),
  );
  const user = hasSessionCookie
    ? (await supabase.auth.getUser()).data.user
    : null;

  const pathname = request.nextUrl.pathname.replace(/\/+$/, '') || '/';
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const isUniversityWorkspaceRoute = pathname === '/university-admin';
  // Keep account workspaces private, but let search engines and signed-out
  // visitors browse public discovery pages and listing details.
  const memberRoutePrefixes = [
    '/campus-mate', '/cart', '/checkout', COURIER_WORK_PATH,
    '/dashboard', '/messages', '/notifications',
    '/orders', '/payment-history', '/profile', '/referrals', '/saved', '/community/saved',
    '/start-business',
    '/payments', '/vendor-dashboard', '/wishlist',
  ];
  const paymentProtectedPrefixes = [
    '/marketplace', '/discover', '/events', '/categories', '/business',
    '/dashboard', '/vendor-dashboard', '/profile', '/checkout', '/orders',
    '/search', '/wishlist', '/start-business', '/universities', '/benefits',
    '/university',
  ];
  const paymentGateExcluded = pathname === '/signin'
    || pathname === '/signup'
    || pathname.startsWith('/auth/')
    || pathname.startsWith('/verify-email')
    || pathname.startsWith('/forgot-password')
    || pathname.startsWith('/onboarding/')
    || pathname.startsWith('/payments/')
    || pathname.startsWith('/api/');
  const isPaymentProtectedRoute = paymentProtectedPrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`));
  const isMemberRoute = memberRoutePrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))
    || (pathname === '/' && Boolean(user));

  if (isMemberRoute) {
    supabaseResponse.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    supabaseResponse.headers.set('Cache-Control', 'private, no-store, max-age=0');
  }

  if (isMemberRoute && !user) {
    const signInUrl = request.nextUrl.clone();
    signInUrl.pathname = '/signin';
    signInUrl.search = '';
    signInUrl.searchParams.set('next', safeInternalPath(`${pathname}${request.nextUrl.search}`));
    const response = NextResponse.redirect(signInUrl);
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    return response;
  }

  if (isAdminRoute || isUniversityWorkspaceRoute) {
    const copySessionCookies = (response: NextResponse) => {
      supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
      response.headers.set('Cache-Control', 'private, no-store, max-age=0');
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return response;
    };

    if (!user) {
      const signInUrl = request.nextUrl.clone();
      signInUrl.pathname = '/signin';
      signInUrl.search = '';
      signInUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);
      return copySessionCookies(NextResponse.redirect(signInUrl));
    }

    // Resolve the application role from profiles via the existing database
    // authority; session metadata and browser role values are not trusted.
    const { data: role, error } = await supabase.rpc('current_app_role');
    const moderatorPermission = getModeratorPermissionForAdminPath(pathname);
    let isPlatformStaff = role === 'super_admin';

    // Platform moderators only enter modules for which the database-backed
    // role_permissions table grants the corresponding operational capability.
    if (role === 'moderator' && moderatorPermission && !error) {
      const { data: permitted, error: permissionError } = await supabase.rpc('has_permission', {
        p_permission: moderatorPermission,
      });
      isPlatformStaff = !permissionError && permitted === true;
    }
    if (role === 'moderator' && pathname === '/admin' && !error) {
      const overviewPermissions = [
        'can_review_reports', 'can_review_verifications', 'can_manage_support',
        'can_moderate_content', 'can_manage_communications',
      ];
      const permissionResults = await Promise.all(overviewPermissions.map(p_permission =>
        supabase.rpc('has_permission', { p_permission }),
      ));
      isPlatformStaff = permissionResults.some(result => !result.error && result.data === true);
    }
    if (!error && role === 'university_admin' && pathname === '/admin/university-admin') {
      const workspaceUrl = request.nextUrl.clone();
      workspaceUrl.pathname = '/university-admin';
      workspaceUrl.search = request.nextUrl.search;
      return copySessionCookies(NextResponse.redirect(workspaceUrl));
    }

    const isAuthorizedUniversityWorkspace = isUniversityWorkspaceRoute && role === 'university_admin' && !error;
    if (error || (isUniversityWorkspaceRoute ? !isAuthorizedUniversityWorkspace : !isPlatformStaff)) {
      return copySessionCookies(new NextResponse('Forbidden', { status: 403 }));
    }

    // Prevent authenticated operational responses from entering shared caches.
    supabaseResponse.headers.set('Cache-Control', 'private, no-store, max-age=0');
    supabaseResponse.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }

  if (user && (isPaymentProtectedRoute || pathname === '/') && !paymentGateExcluded) {
    const { data, error: accessError } = await supabase.rpc('get_my_registration_access');
    const access = !accessError ? parseRegistrationAccess(data) : null;
    const vendorWorkspace = pathname === '/vendor-dashboard' || pathname.startsWith('/vendor-dashboard/');
    // Fail closed when the authoritative access check cannot be completed.
    // A transient database/RPC error must never turn into platform access for
    // an account whose payment state is unknown.
    if (!access?.allowed || (vendorWorkspace && access.buyer_restricted)) {
      const target = access?.allowed && access.buyer_restricted ? SELLER_UPGRADE_PATH : access?.registration_path ?? '/onboarding';
      const paymentUrl = request.nextUrl.clone();
      paymentUrl.pathname = target;
      paymentUrl.search = '';
      if (target !== SELLER_UPGRADE_PATH) paymentUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);
      const response = NextResponse.redirect(paymentUrl);
      supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      response.headers.set('Cache-Control', 'private, no-store, max-age=0');
      return response;
    }
    if (pathname === '/vendor-dashboard/referrals' && !access.can_vendor_referral && access.can_student_referral) {
      const referralUrl = request.nextUrl.clone();
      referralUrl.pathname = '/dashboard/referrals';
      referralUrl.search = '';
      const response = NextResponse.redirect(referralUrl);
      supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
      response.headers.set('Cache-Control', 'private, no-store, max-age=0');
      return response;
    }
  }

  // Even a public URL may return refreshed cookies or personalized content.
  if (hasSessionCookie) supabaseResponse.headers.set('Cache-Control', 'private, no-store, max-age=0');
  return supabaseResponse;
}
