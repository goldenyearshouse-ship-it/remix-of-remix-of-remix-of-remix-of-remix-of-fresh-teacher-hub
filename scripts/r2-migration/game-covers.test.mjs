import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compressCover, gameCoverItems, isReadablePicture, shardItems } from './generate-game-covers.mjs';

const search = JSON.parse(await readFile(new URL('../../public/fresh-games/data/catalog/search.json', import.meta.url), 'utf8'));

test('lists each provider cover once under the key the app computes', () => {
  const items = gameCoverItems({ games: [['A', 0, 'abc123'], ['B', 0, 'abc123'], ['C', 0, '/__l5e/assets-v1/x/c.webp'], ['D', 0, '']] });
  assert.deepEqual(items, [{ key: 'games/covers/abc123.webp', source: 'https://img.gamemonetize.com/abc123/512x384.jpg' }]);
});

test('covers every provider cover of the current catalog', () => {
  const ids = new Set(search.games.map(entry => entry[2]).filter(cover => /^[a-z0-9]+$/.test(cover)));
  const items = gameCoverItems(search);
  assert.equal(items.length, ids.size);
  assert.ok(items.length > 30000);
});

test('shards split the list without losing or repeating a cover', () => {
  const items = gameCoverItems(search).slice(0, 101);
  const parts = [1, 2, 3, 4].flatMap(shard => shardItems(items, `${shard}/4`));
  assert.equal(new Set(parts.map(item => item.key)).size, 101);
  assert.throws(() => shardItems(items, '5/4'));
});

test('compresses a picture to a smaller 320px WebP', { skip: !process.env.TEST_PICTURE }, async () => {
  const picture = await readFile(process.env.TEST_PICTURE);
  assert.ok(isReadablePicture(picture));
  const image = await compressCover(picture, { width: 320, quality: 72 });
  assert.equal(image.subarray(8, 12).toString('latin1'), 'WEBP');
  assert.ok(image.length < picture.length);
});
