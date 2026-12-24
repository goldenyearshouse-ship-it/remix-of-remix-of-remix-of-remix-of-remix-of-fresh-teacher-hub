/** Complete swags with an attachment at both edges, even on narrow planks. */
export function christmasStringGeometry(width: number, scale: number) {
  const inset = Math.min(3, width / 2);
  const length = Math.max(0, width - 2 * inset);
  const count = Math.max(1, Math.round(length / Math.max(220, Math.min(420, width / 4))));
  const span = length / count;
  const pins = Array.from({ length: count + 1 }, (_, i) => inset + span * i);
  const y = (x: number) => {
    if (span === 0) return 4;
    const position = Math.max(0, Math.min(length, x - inset));
    return 4 + 22 * scale * Math.sin(Math.PI * ((position % span) / span));
  };
  return { pins, y, start: inset, end: width - inset };
}