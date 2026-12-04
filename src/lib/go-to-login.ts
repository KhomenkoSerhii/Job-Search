/**
 * Leaves the app for the login page (the only way in, see src/proxy.ts), coming back to
 * the current page afterwards. Its own module so tests can replace the navigation.
 */
export function goToLogin(): void {
  const next = window.location.pathname + window.location.search;
  window.location.assign(next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`);
}
