import { expect, it } from 'vitest';
import { christmasStringGeometry } from '@/lib/christmas-string';

it.each([320, 390, 881, 1280, 1920])('attaches every swag, including both edges, to the plank at %s pixels', width => {
  const geometry = christmasStringGeometry(width, 0.8);
  expect(geometry.pins[0]).toBe(3);
  expect(geometry.pins.at(-1)).toBe(width - 3);
  for (const pin of geometry.pins) expect(geometry.y(pin)).toBeCloseTo(4, 8);
  const next = geometry.pins[1];
  expect(next).toBeDefined();
  expect(geometry.y((3 + (next ?? 3)) / 2)).toBeCloseTo(4 + 22 * 0.8, 8);
});