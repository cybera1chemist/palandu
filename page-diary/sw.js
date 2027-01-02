const VIDEO_CACHE_NAME = "palandu-diary-video-v1";
const VIDEO_URL = new URL("./真结局.mp4", self.registration.scope).href;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames
        .filter((name) => name.startsWith("palandu-diary-video-") && name !== VIDEO_CACHE_NAME)
        .map((name) => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

function createVideoHeaders(extraHeaders) {
  const headers = new Headers({
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  });
  for (const [name, value] of Object.entries(extraHeaders)) {
    headers.set(name, value);
  }
  return headers;
}

function parseRange(rangeHeader, totalLength) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (rawStart === "" && rawEnd === "") return null;

  if (rawStart === "") {
    const suffixLength = Number(rawEnd);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return null;
    return {
      start: Math.max(totalLength - suffixLength, 0),
      end: totalLength - 1,
    };
  }

  const start = Number(rawStart);
  const end = rawEnd === "" ? totalLength - 1 : Number(rawEnd);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
  if (start >= totalLength || start > end) return null;
  return { start, end: Math.min(end, totalLength - 1) };
}

async function readCachedVideo() {
  const cache = await caches.open(VIDEO_CACHE_NAME);
  const cached = await cache.match(VIDEO_URL);
  if (!cached) return null;
  if (cached.status !== 200 || cached.headers.has("content-range")) {
    await cache.delete(VIDEO_URL);
    return null;
  }

  const buffer = await cached.arrayBuffer();
  const expectedLength = Number(cached.headers.get("content-length"));
  if (Number.isFinite(expectedLength) && expectedLength > 0 && buffer.byteLength !== expectedLength) {
    await cache.delete(VIDEO_URL);
    return null;
  }
  return buffer;
}

async function respondWithVideo(request) {
  try {
    const buffer = await readCachedVideo();
    if (!buffer) return fetch(request);

    const totalLength = buffer.byteLength;
    if (request.method === "HEAD") {
      return new Response(null, {
        status: 200,
        headers: createVideoHeaders({ "Content-Length": String(totalLength) }),
      });
    }

    const rangeHeader = request.headers.get("range");
    if (!rangeHeader) {
      return new Response(buffer, {
        status: 200,
        headers: createVideoHeaders({ "Content-Length": String(totalLength) }),
      });
    }

    const range = parseRange(rangeHeader, totalLength);
    if (!range) return fetch(request);

    const chunk = range.start === 0 && range.end === totalLength - 1
      ? buffer
      : buffer.slice(range.start, range.end + 1);
    return new Response(chunk, {
      status: 206,
      headers: createVideoHeaders({
        "Content-Length": String(chunk.byteLength),
        "Content-Range": `bytes ${range.start}-${range.end}/${totalLength}`,
      }),
    });
  } catch (error) {
    return fetch(request);
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" && request.method !== "HEAD") return;
  if (request.url !== VIDEO_URL) return;
  event.respondWith(respondWithVideo(request));
});
