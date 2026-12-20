/**
 * Pure helpers for building and parsing shareable Galaxy & Comet invite links.
 */

export interface ParsedJoinIntent {
  cometCode?: string;
  galaxyJoinCode?: string;
}

/**
 * Builds a shareable invite URL for a permanent Galaxy (`/?join=CODE`)
 * or an Ephemeral Comet (`/?comet=CODE`).
 */
export function buildGalaxyInviteUrl(
  origin: string,
  joinCode: string,
  isEphemeral?: boolean | null
): string {
  const base = origin.replace(/\/+$/, "");
  const normalized = joinCode.trim().toUpperCase();
  if (!normalized) return base || "/";

  const isComet = Boolean(isEphemeral) || normalized.startsWith("CMT");
  const paramName = isComet ? "comet" : "join";
  return `${base}/?${paramName}=${encodeURIComponent(normalized)}`;
}

/**
 * Builds the NextAuth post-sign-in callbackUrl so unauthenticated recipients
 * who open a `/?join=CODE` link land right back in the prefilled Join modal.
 */
export function buildJoinCallbackUrl(joinCode?: string | null): string {
  const normalized = joinCode?.trim().toUpperCase();
  if (!normalized) return "/";
  const paramName = normalized.startsWith("CMT") ? "comet" : "join";
  return `/?${paramName}=${encodeURIComponent(normalized)}`;
}

/**
 * Parses `?comet=...` and `?join=...` query parameters from `window.location.search`.
 */
export function parseJoinIntentFromSearch(search: string): ParsedJoinIntent {
  const params = new URLSearchParams(search);
  const cometParam = params.get("comet")?.trim();
  const joinParam = params.get("join")?.trim();

  if (cometParam) {
    return { cometCode: cometParam };
  }
  if (joinParam) {
    const upper = joinParam.toUpperCase();
    if (upper.startsWith("CMT")) {
      return { cometCode: upper };
    }
    return { galaxyJoinCode: upper };
  }
  return {};
}
