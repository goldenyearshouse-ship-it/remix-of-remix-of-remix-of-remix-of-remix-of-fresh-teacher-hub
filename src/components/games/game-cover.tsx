import type { ImgHTMLAttributes, ReactNode } from "react";

import { useGameCover } from "@/lib/games/game-cover";

type GameCoverProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onError"> & {
  thumbnail: string | null;
  /** Shown when the game has no cover or none of its addresses load. */
  fallback?: ReactNode;
};

export function GameCover({ thumbnail, fallback = null, alt = "", ...image }: GameCoverProps) {
  const cover = useGameCover(thumbnail);
  return cover.src ? <img {...image} alt={alt} src={cover.src} onError={cover.onError} /> : fallback;
}
