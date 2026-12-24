import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";

import { GameCover } from "@/components/games/game-cover";
import { CLOUDFLARE_IMAGE_BASE } from "@/lib/cloudflare-media";
import { GAME_COVER_BASE, gameCoverSources, storedGameCoverUrl } from "@/lib/games/game-cover";

const settings = vi.hoisted(() => ({ stored: true }));
vi.mock("@/data/cloudflare-game-covers.json", () => ({ default: settings }));
afterEach(() => { cleanup(); settings.stored = true; });

const provider = "https://img.gamemonetize.com/abc123/512x384.jpg";
const stored = "https://pub-7b75faf17883423fb426cb533f205a42.r2.dev/games/covers/abc123.webp";

describe("prebaked game covers", () => {
  it("uses the thumbnails bucket and the key the cover workflow writes", () => {
    expect(GAME_COVER_BASE).toBe(CLOUDFLARE_IMAGE_BASE);
    expect(storedGameCoverUrl(provider)).toBe(stored);
  });

  it("leaves covers that were never prebaked on their own address", () => {
    expect(storedGameCoverUrl("/__l5e/assets-v1/x/cover.webp")).toBeNull();
    expect(storedGameCoverUrl("https://img.gamemonetize.com/abc123/other.jpg")).toBeNull();
    expect(gameCoverSources("/__l5e/assets-v1/x/cover.webp", true)).toEqual(["/__l5e/assets-v1/x/cover.webp"]);
    expect(gameCoverSources(null, true)).toEqual([]);
  });

  it("asks only the provider until the stored covers are confirmed", () => {
    expect(gameCoverSources(provider, false)).toEqual([provider]);
    expect(gameCoverSources(provider, true)).toEqual([stored, provider]);
  });

  it("falls back to the provider, then to the placeholder, when a cover fails", () => {
    const { container, getByText } = render(<GameCover thumbnail={provider} alt="Tetris" fallback={<span>No cover</span>} />);
    const image = () => container.querySelector("img");
    expect(image()?.getAttribute("src")).toBe(stored);
    fireEvent.error(image()!);
    expect(image()?.getAttribute("src")).toBe(provider);
    fireEvent.error(image()!);
    expect(image()).toBeNull();
    expect(getByText("No cover")).toBeTruthy();
  });

  it("starts again from the stored copy when the card shows another game", () => {
    const { container, rerender } = render(<GameCover thumbnail={provider} />);
    fireEvent.error(container.querySelector("img")!);
    rerender(<GameCover thumbnail="https://img.gamemonetize.com/zzz9/512x384.jpg" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe(`${GAME_COVER_BASE}/games/covers/zzz9.webp`);
  });
});
