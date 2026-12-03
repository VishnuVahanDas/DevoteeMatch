import { prisma } from "./prisma.js";

/**
 * Site-wide launch / maintenance switch.
 *
 * - Before a temple admin presses Launch (`launched = false`), everyone except
 *   temple admins sees only the coming-soon page.
 * - After launch, `maintenanceMode = true` closes the site the same way.
 *
 * The proxy reads this on every request, so the value is cached in memory for a
 * few seconds. Writers call `invalidateSiteStatusCache()`; because the proxy and
 * server actions may live in separate module instances, the cache is kept on
 * globalThis and the TTL bounds how stale any other instance can be.
 */

export const SITE_SETTING_ID = "site";
const CACHE_TTL_MS = 5000;
const CACHE_KEY = Symbol.for("devoteematch.siteStatusCache");

export const SITE_MODES = Object.freeze({
  PRE_LAUNCH: "pre_launch",
  MAINTENANCE: "maintenance",
  OPEN: "open",
});

function toStatus(row) {
  const launched = Boolean(row?.launched);
  const maintenanceMode = launched && Boolean(row?.maintenanceMode);
  let mode = SITE_MODES.OPEN;
  if (!launched) mode = SITE_MODES.PRE_LAUNCH;
  else if (maintenanceMode) mode = SITE_MODES.MAINTENANCE;

  return {
    mode,
    launched,
    launchedAt: row?.launchedAt ?? null,
    maintenanceMode,
    maintenanceMessage: row?.maintenanceMessage ?? null,
  };
}

/** Reads the switch straight from the database (no cache). */
export async function readSiteStatus() {
  const row = await prisma.siteSetting.findUnique({ where: { id: SITE_SETTING_ID } });
  return toStatus(row);
}

/** Cached read used by the proxy and pages. */
export async function getSiteStatus() {
  const cached = globalThis[CACHE_KEY];
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.status;
  }

  const status = await readSiteStatus();
  globalThis[CACHE_KEY] = { at: Date.now(), status };
  return status;
}

export function invalidateSiteStatusCache() {
  globalThis[CACHE_KEY] = undefined;
}

export function isSiteOpen(status) {
  return status?.mode === SITE_MODES.OPEN;
}
