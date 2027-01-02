import { DIARY_PAGE_IMAGES, DIARY_VIDEO_URL } from "../assets/js/diary-prefetch.js?v=diary-prefetch-1";

const pageImage = document.querySelector("#diary-page");
const endingVideo = document.querySelector("#diary-ending-video");
const playbackError = document.querySelector("#diary-playback-error");
const previousButton = document.querySelector("#previous-page");
const nextButton = document.querySelector("#next-page");
const pageCount = DIARY_PAGE_IMAGES.length;
const pageSources = DIARY_PAGE_IMAGES;
const preloadedPages = [];
const requestedPages = new Set();
let preloadingStarted = false;

if (endingVideo.src !== DIARY_VIDEO_URL) {
  endingVideo.src = DIARY_VIDEO_URL;
}

// 第一页先按正常优先级加载；显示出来后再在后台预加载其余页面，
// 按页码顺序加载，切换页码时就能直接命中缓存，也不会拖慢第一页。
function preloadFrom(startIndex) {
  for (let index = startIndex; index < pageSources.length; index += 1) {
    const src = pageSources[index];
    if (index === currentPage - 1 || requestedPages.has(src)) continue;
    requestedPages.add(src);
    const image = new Image();
    image.decoding = "async";
    image.fetchPriority = "low";
    image.src = src;
    preloadedPages.push(image);
    const continuePreloading = () => preloadFrom(index + 1);
    image.addEventListener("load", continuePreloading, { once: true });
    image.addEventListener("error", continuePreloading, { once: true });
    return;
  }
  prepareEndingVideo();
}

function startPreloading() {
  if (preloadingStarted) return;
  preloadingStarted = true;
  preloadFrom(0);
}

let currentPage = 1;
let showingLogo = false;
let showingEye = false;
let playingEnding = false;
let endingVideoPrepared = false;

function render() {
  pageImage.classList.remove("diary-page--logo", "diary-page--eye");
  document.querySelector(".diary-viewer").classList.toggle(
    "diary-viewer--black",
    showingLogo || showingEye || playingEnding
  );
  previousButton.hidden = playingEnding || showingEye || (!showingLogo && currentPage === 1);
  nextButton.hidden = playingEnding || showingLogo || showingEye;

  if (showingEye) {
    pageImage.src = "../assets/images/eye.png";
    pageImage.alt = "眼睛";
    pageImage.classList.add("diary-page--eye");
    pageImage.tabIndex = 0;
    pageImage.setAttribute("role", "button");
    pageImage.setAttribute("aria-label", "眼睛");
    return;
  }

  if (showingLogo) {
    pageImage.src = "../assets/images/Logo.png";
    pageImage.alt = "帕拉恩度 Logo";
    pageImage.classList.add("diary-page--logo");
    pageImage.tabIndex = 0;
    pageImage.setAttribute("role", "button");
    pageImage.setAttribute("aria-label", "打开眼睛");
    return;
  }

  pageImage.src = pageSources[currentPage - 1];
  pageImage.alt = `日记第${currentPage}页`;
  pageImage.removeAttribute("role");
  pageImage.removeAttribute("aria-label");
  pageImage.removeAttribute("tabindex");
}

function showPreviousPage() {
  if (showingEye) return;
  if (showingLogo) {
    showingLogo = false;
    currentPage = pageCount;
  } else if (currentPage > 1) {
    currentPage -= 1;
  }
  render();
}

function showNextPage() {
  if (showingLogo || showingEye) return;
  if (currentPage < pageCount) {
    currentPage += 1;
  } else {
    showingLogo = true;
    prepareEndingVideo();
  }
  render();
}

function showEye() {
  if (!showingLogo) return;
  showingLogo = false;
  showingEye = true;
  render();
}

function prepareEndingVideo() {
  if (endingVideoPrepared) return;
  endingVideoPrepared = true;
  endingVideo.preload = "auto";
  endingVideo.load();
}

async function playEndingVideo() {
  if (!showingEye || playingEnding) return;

  playbackError.hidden = true;
  playingEnding = true;
  document.querySelector(".diary-viewer").classList.add("diary-viewer--playing");
  render();
  try {
    await endingVideo.play();
  } catch (error) {
    playingEnding = false;
    document.querySelector(".diary-viewer").classList.remove("diary-viewer--playing");
    render();
    playbackError.textContent = "视频无法播放，请确认浏览器支持 MP4 视频。";
    playbackError.hidden = false;
  }
}

pageImage.addEventListener("load", startPreloading, { once: true });
pageImage.addEventListener("error", startPreloading, { once: true });
previousButton.addEventListener("click", showPreviousPage);
nextButton.addEventListener("click", showNextPage);
pageImage.addEventListener("click", () => {
  if (showingLogo) showEye();
  else if (showingEye) playEndingVideo();
});
pageImage.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && (showingLogo || showingEye)) {
    event.preventDefault();
    if (showingLogo) showEye();
    else playEndingVideo();
  }
});

render();
