import { useState } from "react";

import coverSettings from "@/data/cloudflare-game-covers.json";

// The thumbnails bucket (CLOUDFLARE_IMAGE_BASE in src/lib/cloudflare-media.ts), repeated
// here so the games pages do not download that module's lists of other sections' files.
export const GAME_COVER_BASE = "https://pub-7b75faf17883423fb426cb533f205a42.r2.dev";

const PROVIDER_COVER = /^https:\/\/img\.gamemonetize\.com\/([a-z0-9]+)\/512x384\.jpg$/;

/**
 * The small WebP copy of a provider cover, or null for covers that were never prebaked.
 * The key must stay identical to scripts/r2-migration/generate-game-covers.mjs.
 */
export function storedGameCoverUrl(thumbnail: string | null) {
  const id = thumbnail ? PROVIDER_COVER.exec(thumbnail)?.[1] : undefined;
  return id ? `${GAME_COVER_BASE}/games/covers/${id}.webp` : null;
}

/**
 * The addresses to try for a cover, in order. The stored copy leads only once the covers
 * are confirmed uploaded (src/data/cloudflare-game-covers.json); before that, asking for
 * it would cost every visitor a wasted request per card.
 */
export function gameCoverSources(thumbnail: string | null, stored: boolean = coverSettings.stored) {
  if (!thumbnail) return [];
  const copy = stored ? storedGameCoverUrl(thumbnail) : null;
  return copy ? [copy, thumbnail] : [thumbnail];
}

/** The cover address to show now; onError moves on to the next one, then to none. */
export function useGameCover(thumbnail: string | null) {
  const sources = gameCoverSources(thumbnail);
  const [failed, setFailed] = useState({ thumbnail, count: 0 });
  const index = failed.thumbnail === thumbnail ? failed.count : 0;
  return {
    src: sources[index],
    // Two pictures of one card can fail together; both move to the same next address.
    onError: () => setFailed({ thumbnail, count: index + 1 }),
  };
}
