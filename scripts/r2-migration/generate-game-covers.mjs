// Turns each Fresh Games cover of the main provider into a small WebP picture and
// stores it in the thumbnails bucket as games/covers/<cover id>.webp.
// Runs only in GitHub Actions (.github/workflows/generate-game-covers.yml).
// The list comes from this checkout's public/fresh-games/data/catalog/search.json, and
// the key must stay identical to storedGameCoverUrl in src/lib/games/game-cover.ts.
//
// Environment:
//   SHARD               "2/4" handles the second quarter of the list (default: all)
//   LIMIT               only the first N covers of the list (0 = all; use 20 for a test)
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME  (required unless DRY_RUN)
//   R2_PUBLIC_BASE_URL  public address of the bucket, used in the report
//   DRY_RUN=true        fetch and compress, upload nothing
//   OVERWRITE=true      make a cover again even when it is already in the bucket
//   WIDTH (default 320), QUALITY (default 72), CONCURRENCY (default 8)
//   FETCH_TIMEOUT_MS (default 20000), FETCH_ATTEMPTS (default 3)
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "../..");
const setting = (name) => (process.env[name] || "").trim();
const DRY_RUN = setting("DRY_RUN") === "true";
const OVERWRITE = setting("OVERWRITE") === "true";
const CONCURRENCY = Math.max(1, Number(setting("CONCURRENCY")) || 8);
const TIMEOUT_MS = Math.max(1000, Number(setting("FETCH_TIMEOUT_MS")) || 20_000);
const ATTEMPTS = Math.max(1, Number(setting("FETCH_ATTEMPTS")) || 3);
const LIMIT = Math.max(0, Math.floor(Number(setting("LIMIT")) || 0));
const WIDTH = Math.max(64, Math.floor(Number(setting("WIDTH")) || 320));
const QUALITY = Math.min(100, Math.max(1, Number(setting("QUALITY")) || 72));
const MAX_SOURCE_BYTES = 5 * 1024 * 1024;
const PUBLIC_BASE = setting("R2_PUBLIC_BASE_URL").replace(/\/+$/, "");

export const GAME_COVER_PREFIX = "games/covers/";

/**
 * One entry per cover the main provider hosts, in catalog order. The search list keeps
 * such a cover as its bare id; covers already saved with the project are full addresses
 * and are left alone.
 */
export function gameCoverItems(searchIndex) {
  const seen = new Set();
  const items = [];
  for (const entry of searchIndex?.games || []) {
    const cover = entry?.[2];
    if (typeof cover !== "string" || !/^[a-z0-9]+$/.test(cover) || seen.has(cover)) continue;
    seen.add(cover);
    items.push({
      key: `${GAME_COVER_PREFIX}${cover}.webp`,
      source: `https://img.gamemonetize.com/${cover}/512x384.jpg`,
    });
  }
  return items;
}

export function shardItems(items, shardSetting) {
  const match = /^(\d+)\/(\d+)$/.exec(shardSetting);
  const shard = Number(match?.[1]);
  const shards = Number(match?.[2]);
  if (!match || !(shard >= 1 && shard <= shards)) throw new Error('SHARD must look like "2/4".');
  return items.filter((_, index) => index % shards === shard - 1);
}

class SourceError extends Error {}
class RenderError extends Error {}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** True for the picture formats the WebP encoder reads: JPEG, PNG and WebP. */
export function isReadablePicture(body) {
  if (body.length < 12) return false;
  const ascii = (start, end) => body.subarray(start, end).toString("latin1");
  return (
    (body[0] === 0xff && body[1] === 0xd8) ||
    ascii(1, 4) === "PNG" ||
    (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP")
  );
}

/** Scales a cover to the card width and compresses it with libwebp. */
export async function compressCover(picture, { width = WIDTH, quality = QUALITY } = {}) {
  const folder = await mkdtemp(path.join(tmpdir(), "game-cover-"));
  const encode = (source, output) =>
    execFileAsync(
      "cwebp",
      ["-quiet", "-q", String(quality), "-resize", String(width), "0", "-mt", source, "-o", output],
      { timeout: 30_000, maxBuffer: 1024 * 1024 },
    );
  try {
    const input = path.join(folder, "source");
    const output = path.join(folder, "cover.webp");
    await writeFile(input, picture);
    try {
      await encode(input, output);
    } catch {
      // Some provider JPEGs are CMYK, which cwebp cannot read directly.
   const rgbPng = path.join(folder, "source-rgb.png");
   await execFileAsync(
     "sh",
     ["-c", 'command -v magick >/dev/null && exec magick "$@" || exec convert "$@"', "--", input, "-auto-orient", "-colorspace", "sRGB", "-strip", "-resize", `${width}x>`, rgbPng],
     { timeout: 30_000, maxBuffer: 1024 * 1024 },
   ).catch((error) => {
     throw new RenderError(`Color conversion failed: ${error.message.split("\n")[0]}`);
   });
      await encode(rgbPng, output).catch((error) => {
        throw new RenderError(`WebP compression failed: ${error.message.split("\n")[0]}`);
      });
    }
    const image = await readFile(output);
    if (!isReadablePicture(image) || image.subarray(0, 4).toString("latin1") !== "RIFF") {
      throw new RenderError("encoder did not produce a valid WebP image");
    }
    return image;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function readCover(source) {
  let lastError;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const response = await fetch(source, {
        redirect: "follow",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "image/*", "User-Agent": "FreshTeacher-Game-Covers/1.0" },
      });
      if (!response.ok) {
        lastError = new SourceError(`source answered HTTP ${response.status}`);
        // A missing or forbidden cover will not appear on a retry.
        if (response.status < 500 && response.status !== 429 && response.status !== 408) throw lastError;
      } else {
        const body = Buffer.from(await response.arrayBuffer());
        if (body.length > MAX_SOURCE_BYTES) throw new SourceError("source picture is larger than 5 MB");
        if (!isReadablePicture(body)) throw new SourceError("source is not a JPEG, PNG or WebP picture");
        return body;
      }
    } catch (error) {
      if (error instanceof SourceError && !/HTTP (5\d\d|429|408)/.test(error.message)) throw error;
      lastError = error;
    }
    if (attempt < ATTEMPTS) await sleep(1500 * attempt);
  }
  throw new SourceError(lastError?.message || "source could not be reached");
}

function describeBucketError(error) {
  const status = error?.$metadata?.httpStatusCode;
  const name = error?.name && error.name !== "Unknown" ? error.name : "";
  const hint =
    status === 403
      ? " (access denied: R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY do not match, or the token may not write to this bucket)"
      : status === 404
        ? " (bucket not found: check the bucket name and account ID)"
        : "";
  return `R2 answered ${status ? `HTTP ${status}` : "with no status"} ${name || error?.message || ""}${hint}`.trim();
}

async function createBucketClient() {
  const names = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"];
  const missing = names.filter((name) => !setting(name));
  if (missing.length) {
    throw new Error(`Missing settings: ${missing.join(", ")}. Add them as GitHub repository secrets.`);
  }
  const { S3Client, PutObjectCommand, ListObjectsV2Command } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${setting("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: setting("R2_ACCESS_KEY_ID"),
      secretAccessKey: setting("R2_SECRET_ACCESS_KEY"),
    },
  });
  const Bucket = setting("R2_BUCKET_NAME");
  return {
    async list(Prefix) {
      const keys = [];
      let ContinuationToken;
      do {
        const page = await client.send(new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }));
        for (const object of page.Contents || []) keys.push(object.Key);
        ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (ContinuationToken);
      return keys;
    },
    async put(Key, Body) {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key,
          Body,
          ContentType: "image/webp",
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
    },
  };
}

async function main() {
  const searchIndex = JSON.parse(
    await readFile(path.join(projectRoot, "public/fresh-games/data/catalog/search.json"), "utf8"),
  );
  const listed = gameCoverItems(searchIndex);
  const limited = LIMIT > 0 ? listed.slice(0, LIMIT) : listed;
  const shardSetting = setting("SHARD") || "1/1";
  const items = shardItems(limited, shardSetting);
  if (!items.length) {
    console.log("No game covers assigned to this shard; nothing to do.");
    return;
  }

  const bucket = DRY_RUN ? null : await createBucketClient();
  const stored = new Set();
  if (bucket && !OVERWRITE) {
    try {
      for (const key of await bucket.list(GAME_COVER_PREFIX)) stored.add(key);
    } catch (error) {
      throw new Error(`Could not read the thumbnail bucket. ${describeBucketError(error)}`);
    }
  }
  const todo = items.filter((item) => !stored.has(item.key));
  const alreadyStored = items.length - todo.length;
  console.log(
    `Game covers ${shardSetting}: ${items.length} of ${listed.length} listed, ${alreadyStored} already stored. ` +
      `${DRY_RUN ? "Dry run: compressing" : "Making"} ${todo.length} at ${WIDTH}px, quality ${QUALITY}, ${CONCURRENCY} at a time.`,
  );

  const results = items
    .filter((item) => stored.has(item.key))
    .map(({ key, source }) => ({ key, source, status: "skipped" }));
  let next = 0;
  let bucketFailures = 0;
  let aborted = false;
  let sourceBytes = 0;
  const started = Date.now();

  async function worker() {
    while (next < todo.length && !aborted) {
      const item = todo[next++];
      const result = { key: item.key, source: item.source };
      try {
        const picture = await readCover(item.source);
        const image = await compressCover(picture);
        sourceBytes += picture.length;
        result.sourceBytes = picture.length;
        result.bytes = image.length;
        if (bucket) {
          try {
            await bucket.put(item.key, image);
          } catch {
            // One more try: a single dropped connection should not fail the cover.
            await sleep(1000);
            await bucket.put(item.key, image);
          }
          result.status = "uploaded";
        } else {
          result.status = "ok";
        }
      } catch (error) {
        if (error instanceof SourceError || error instanceof RenderError) {
          result.status = error instanceof SourceError ? "source-failed" : "render-failed";
          result.error = error.message;
        } else {
          result.status = "bucket-failed";
          result.error = describeBucketError(error);
          bucketFailures++;
          // Wrong keys fail every cover: stop instead of repeating it thousands of times.
          if (bucketFailures >= 5 && !results.some((entry) => entry.status === "uploaded")) aborted = true;
        }
        console.log(`[${result.status}] ${item.key} <- ${item.source} - ${result.error}`);
      }
      results.push(result);
      const done = results.length - alreadyStored;
      if (done % 500 === 0) {
        console.log(`... ${done} of ${todo.length} handled after ${((Date.now() - started) / 60000).toFixed(1)} min`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const count = (status) => results.filter((result) => result.status === status).length;
  const bytes = results.reduce((sum, result) => sum + (result.bytes || 0), 0);
  const runName = `game-covers-${shardSetting}`.replaceAll("/", "-of-");
  const summary = {
    list: runName,
    total: items.length,
    uploaded: count("uploaded"),
    checked: count("ok"),
    alreadyInBucket: count("skipped"),
    sourceFailed: count("source-failed"),
    renderFailed: count("render-failed"),
    bucketFailed: count("bucket-failed"),
    notReached: items.length - results.length,
    sourceMegabytes: Number((sourceBytes / 1024 / 1024).toFixed(1)),
    webpMegabytes: Number((bytes / 1024 / 1024).toFixed(1)),
    minutes: Number(((Date.now() - started) / 60000).toFixed(1)),
  };
  if (PUBLIC_BASE) for (const result of results) result.url = `${PUBLIC_BASE}/${result.key}`;
  results.sort((a, b) => a.key.localeCompare(b.key));
  await mkdir(path.join(here, "reports"), { recursive: true });
  await writeFile(
    path.join(here, "reports", `${runName}.json`),
    JSON.stringify({ dryRun: DRY_RUN, summary, results }, null, 1),
  );
  console.log("\nSummary:", JSON.stringify(summary, null, 2));
  if (summary.sourceFailed || summary.renderFailed) {
    console.log("Covers the provider no longer serves keep their original address in the app; the report lists them.");
  }
  if (aborted) {
    throw new Error(
      "Cloudflare R2 rejected the first uploads. Check R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, the account ID and the bucket name.",
    );
  }
  if (summary.bucketFailed) {
    throw new Error(`${summary.bucketFailed} covers could not be written to R2. Run the workflow again to retry them.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`\nGame cover generation failed: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
