// 日记资源的预加载逻辑：只服务于 user3 的日记子页面。
// 1. 主页空闲且没有其他网络活动时，低优先级预取 6 张日记图片；
// 2. 通过 Service Worker 把完整视频写入 Cache Storage，日记页再按 Range 分段读取；
// 3. 任何一步失败都不影响主页，日记页会退回浏览器原生的流式加载。
export const DIARY_PAGE_IMAGES = Array.from(
  { length: 6 },
  (_, index) => new URL(`../../page-diary/page-images/${index + 1}.jpg`, import.meta.url).href
);
export const DIARY_VIDEO_URL = new URL("../../page-diary/真结局.mp4", import.meta.url).href;

const DIARY_USER_DIRECTORY = "user3";
const DIARY_VIDEO_CACHE_NAME = "palandu-diary-video-v1";
const NETWORK_QUIET_DELAY = 2500;

let registrationPromise = null;
let prefetchScheduled = false;

export function registerDiaryServiceWorker() {
  if (registrationPromise) return registrationPromise;
  if (!("serviceWorker" in navigator)) {
    registrationPromise = Promise.resolve(null);
    return registrationPromise;
  }

  const scriptUrl = new URL("../../page-diary/sw.js", import.meta.url);
  const scopeUrl = new URL("../../page-diary/", import.meta.url).href;
  registrationPromise = navigator.serviceWorker
    .register(scriptUrl, { scope: scopeUrl })
    .then((registration) => waitForServiceWorkerActivation(registration))
    .catch(() => null);
  return registrationPromise;
}

function waitForServiceWorkerActivation(registration) {
  const pendingWorker = registration.installing || registration.waiting;
  if (!pendingWorker || pendingWorker.state === "activated") {
    return Promise.resolve(registration);
  }

  return new Promise((resolve) => {
    const handleStateChange = () => {
      if (pendingWorker.state === "activated") {
        pendingWorker.removeEventListener("statechange", handleStateChange);
        resolve(registration);
      } else if (pendingWorker.state === "redundant") {
        pendingWorker.removeEventListener("statechange", handleStateChange);
        resolve(registration.active ? registration : null);
      }
    };
    pendingWorker.addEventListener("statechange", handleStateChange);
  });
}

function whenBrowserIsIdle(callback) {
  if (document.visibilityState === "hidden") {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      whenBrowserIsIdle(callback);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return;
  }

  const waitForNetworkQuiet = () => {
    let quietTimer = 0;
    let observer = null;
    const startQuietTimer = () => {
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(() => {
        if (observer) observer.disconnect();
        window.clearTimeout(quietTimer);
        if (document.visibilityState === "hidden") {
          whenBrowserIsIdle(callback);
          return;
        }
        callback();
      }, NETWORK_QUIET_DELAY);
    };

    try {
      observer = new PerformanceObserver(startQuietTimer);
      observer.observe({ type: "resource", buffered: false });
    } catch (error) {
      observer = null;
    }
    startQuietTimer();
  };

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(waitForNetworkQuiet);
  } else {
    window.setTimeout(waitForNetworkQuiet, 1500);
  }
}

function watchForActivity(controller) {
  const abort = () => controller.abort();
  const activityEvents = ["pointerdown", "mousedown", "keydown", "wheel", "touchstart"];
  const handleVisibilityChange = () => {
    if (document.visibilityState === "hidden") controller.abort();
  };
  for (const type of activityEvents) {
    window.addEventListener(type, abort, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", handleVisibilityChange);
  return () => {
    for (const type of activityEvents) {
      window.removeEventListener(type, abort, { capture: true });
    }
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  };
}

function runIdlePrefetch() {
  whenBrowserIsIdle(() => {
    if (document.visibilityState !== "visible") {
      runIdlePrefetch();
      return;
    }
    const controller = new AbortController();
    const stopWatching = watchForActivity(controller);
    void prefetchDiaryAssets(controller.signal).finally(() => {
      stopWatching();
      if (controller.signal.aborted) {
        runIdlePrefetch();
      }
    });
  });
}

export function scheduleDiaryPrefetch(directory) {
  if (directory !== DIARY_USER_DIRECTORY || prefetchScheduled) return;
  prefetchScheduled = true;
  registerDiaryServiceWorker();
  runIdlePrefetch();
}

function prefetchImage(source, signal) {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const image = new Image();
    image.decoding = "async";
    image.fetchPriority = "low";
    let timer = 0;
    const cleanup = () => {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener("abort", abort);
    };
    const finish = () => {
      cleanup();
      resolve();
    };
    const abort = () => {
      cleanup();
      image.src = "";
      resolve();
    };
    timer = window.setTimeout(finish, 20000);
    image.onload = finish;
    image.onerror = finish;
    signal.addEventListener("abort", abort, { once: true });
    image.src = source;
  });
}

async function prefetchDiaryImages(signal) {
  for (const source of DIARY_PAGE_IMAGES) {
    if (signal.aborted || navigator.connection?.saveData || !navigator.onLine) return;
    await prefetchImage(source, signal);
  }
}

async function isCachedVideoFresh(cached, signal) {
  const etag = cached.headers.get("etag");
  const lastModified = cached.headers.get("last-modified");
  if (!etag && !lastModified) return true;

  try {
    const response = await fetch(DIARY_VIDEO_URL, { method: "HEAD", cache: "no-store", signal });
    if (!response.ok) return true;
    if (etag) return response.headers.get("etag") === etag;
    return response.headers.get("last-modified") === lastModified;
  } catch (error) {
    return true;
  }
}

async function prefetchDiaryVideo(signal) {
  if (!("caches" in window)) return;
  const connection = navigator.connection;
  if (connection?.saveData || !navigator.onLine) return;
  if (connection && ["slow-2g", "2g", "3g"].includes(connection.effectiveType)) return;

  const cache = await caches.open(DIARY_VIDEO_CACHE_NAME);
  const cached = await cache.match(DIARY_VIDEO_URL);
  if (cached && await isCachedVideoFresh(cached, signal)) return;
  if (signal.aborted) return;

  const response = await fetch(DIARY_VIDEO_URL, {
    cache: "no-cache",
    priority: "low",
    signal,
  });
  if (response.status !== 200) return;
  await cache.put(DIARY_VIDEO_URL, response);
}

async function prefetchDiaryAssets(signal) {
  if (signal.aborted || navigator.connection?.saveData || !navigator.onLine) return;
  try {
    await prefetchDiaryImages(signal);
  } catch (error) {
    // 预加载图片失败不影响主页，日记页会自己加载。
  }
  if (signal.aborted) return;
  try {
    const registration = await registerDiaryServiceWorker();
    if (!registration || signal.aborted) return;
    await prefetchDiaryVideo(signal);
  } catch (error) {
    // Service Worker 或缓存不可用时保持静默，日记页仍可正常播放视频。
  }
}
