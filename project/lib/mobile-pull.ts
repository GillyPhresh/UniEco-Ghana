// A pull starts at the top, takes a direction once, and only fires on release.
export function pullDistance(dx: number, dy: number): number | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return 0;
  return dy > 0 && dy > Math.abs(dx) * 1.4 ? dy : null;
}
export const releaseDistance = 76;

export function isBrowsePath(path: string) {
  return /^\/(?:updates|marketplace|campus-mate|universit(?:y|ies)|events|discover|search|categories|business|about|for-students|for-vendors|for-universities)(?:\/|$)/.test(path);
}
