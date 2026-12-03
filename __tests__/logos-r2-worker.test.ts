import { expect, test } from "vitest";
import worker, { type LogoR2BucketBinding } from "../services/logos-r2/src/index";

function makeStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

function createFakeBucket(objects: Record<string, { body: Uint8Array; etag: string }>): LogoR2BucketBinding {
  return {
    async head(key) {
      const entry = objects[key];
      if (!entry) return null;
      return {
        httpEtag: entry.etag,
        httpMetadata: {
          contentType: "image/png",
          cacheControl: "public, max-age=31536000, immutable",
        },
      };
    },
    async get(key) {
      const entry = objects[key];
      if (!entry) return null;
      return {
        httpEtag: entry.etag,
        httpMetadata: {
          contentType: "image/png",
          cacheControl: "public, max-age=31536000, immutable",
        },
        body: makeStream(entry.body),
      };
    },
  };
}

test("serves immutable PNG logos from R2 with conditional 304 and HEAD support", async () => {
  const pngBytes = new Uint8Array([137, 80, 78, 71]);
  const env = {
    LOGOS_BUCKET: createFakeBucket({
      "logos/v1/stock/AAPL.abc12345.png": { body: pngBytes, etag: '"aapl-v1"' },
    }),
  };

  const res = await worker.fetch(
    new Request("https://logos.wows.shainwaiyan.com/logos/v1/stock/AAPL.abc12345.png"),
    env,
  );
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("image/png");
  expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  expect(res.headers.get("etag")).toBe('"aapl-v1"');
  expect(new Uint8Array(await res.arrayBuffer())).toEqual(pngBytes);

  const notModified = await worker.fetch(
    new Request("https://logos.wows.shainwaiyan.com/logos/v1/stock/AAPL.abc12345.png", {
      headers: { "If-None-Match": '"aapl-v1"' },
    }),
    env,
  );
  expect(notModified.status).toBe(304);

  const head = await worker.fetch(
    new Request("https://logos.wows.shainwaiyan.com/logos/v1/stock/AAPL.abc12345.png", {
      method: "HEAD",
    }),
    env,
  );
  expect(head.status).toBe(200);
  expect(head.headers.get("content-type")).toBe("image/png");
});

test("rejects unsupported methods, path traversal, and missing keys", async () => {
  const env = { LOGOS_BUCKET: createFakeBucket({}) };

  const post = await worker.fetch(
    new Request("https://logos.wows.shainwaiyan.com/logos/v1/stock/AAPL.png", { method: "POST" }),
    env,
  );
  expect(post.status).toBe(405);

  const traversal = await worker.fetch(
    new Request("https://logos.wows.shainwaiyan.com/logos/v1/stock/..%2Fsecret.png"),
    env,
  );
  expect(traversal.status).toBe(404);

  const missing = await worker.fetch(
    new Request("https://logos.wows.shainwaiyan.com/logos/v1/stock/MISSING.png"),
    env,
  );
  expect(missing.status).toBe(404);
});

