export const FREE_CUSTOM_TILE_LIMIT = 15;

export function countCustomTiles(boards) {
  let count = 0;
  for (const board of Object.values(boards || {})) {
    for (const tile of board.tiles || []) {
      if (tile.custom === true) count += 1;
    }
  }
  return count;
}

export function canCreateCustomTile(boards, isPro) {
  const used = countCustomTiles(boards);
  if (isPro) {
    return { allowed: true, used, limit: Infinity, remaining: Infinity };
  }
  const remaining = Math.max(0, FREE_CUSTOM_TILE_LIMIT - used);
  return {
    allowed: used < FREE_CUSTOM_TILE_LIMIT,
    used,
    limit: FREE_CUSTOM_TILE_LIMIT,
    remaining,
  };
}

export function chooseBillingChannel(cap = globalThis.Capacitor) {
  if (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) {
    return "play-billing";
  }
  return "stripe";
}
