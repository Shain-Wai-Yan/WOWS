interface LogoR2HttpMetadata {
  contentType?: string;
  cacheControl?: string;
}

interface LogoR2ObjectMeta {
  httpMetadata?: LogoR2HttpMetadata;
  httpEtag?: string;
}

interface LogoR2Object extends LogoR2ObjectMeta {
  body: ReadableStream<Uint8Array>;
}

export interface LogoR2BucketBinding {
  head(key: string): Promise<LogoR2ObjectMeta | null>;
  get(key: string): Promise<LogoR2Object | null>;
}

export interface Env {
  LOGOS_BUCKET: LogoR2BucketBinding;
}

const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

function resolveLogoObjectKey(pathname: string): string | null {
  if (!pathname.startsWith("/logos/v1/")) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname.slice(1));
  } catch {
    return null;
  }
  if (!decoded.startsWith("logos/v1/") || decoded.includes("..") || decoded.includes("\\")) {
    return null;
  }
  return decoded;
}

function buildHeaders(object: LogoR2ObjectMeta): Headers {
  const headers = new Headers();
  headers.set("Content-Type", object.httpMetadata?.contentType ?? "image/png");
  headers.set("Cache-Control", object.httpMetadata?.cacheControl ?? IMMUTABLE_CACHE_CONTROL);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("X-Content-Type-Options", "nosniff");
  if (object.httpEtag) {
    headers.set("ETag", object.httpEtag);
  }
  return headers;
}

const logosCdnWorker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    const { pathname } = new URL(request.url);
    const key = resolveLogoObjectKey(pathname);
    if (!key) {
      return new Response("Not Found", {
        status: 404,
        headers: { "Cache-Control": "public, max-age=60" },
      });
    }

    if (request.method === "HEAD") {
      const head = await env.LOGOS_BUCKET.head(key);
      if (!head) {
        return new Response(null, { status: 404 });
      }
      return new Response(null, { status: 200, headers: buildHeaders(head) });
    }

    const object = await env.LOGOS_BUCKET.get(key);
    if (!object) {
      return new Response("Not Found", {
        status: 404,
        headers: { "Cache-Control": "public, max-age=60" },
      });
    }

    const headers = buildHeaders(object);
    const ifNoneMatch = request.headers.get("If-None-Match");
    if (ifNoneMatch && object.httpEtag && ifNoneMatch === object.httpEtag) {
      return new Response(null, { status: 304, headers });
    }

    return new Response(object.body, { status: 200, headers });
  },
};

export default logosCdnWorker;

