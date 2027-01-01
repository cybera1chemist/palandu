const pageImage = document.querySelector("#diary-page");
const endingVideo = document.querySelector("#diary-ending-video");
const playbackError = document.querySelector("#diary-playback-error");
const previousButton = document.querySelector("#previous-page");
const nextButton = document.querySelector("#next-page");
const pageCount = 6;

let currentPage = 1;
let showingLogo = false;
let showingEye = false;
let playingEnding = false;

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

  pageImage.src = `./page-images/${currentPage}.jpg`;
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
  }
  render();
}

function showEye() {
  if (!showingLogo) return;
  showingLogo = false;
  showingEye = true;
  render();
}

function scheduleVideoPreload() {
  const preload = () => {
    endingVideo.preload = "auto";
    endingVideo.load();
  };

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(preload, { timeout: 5000 });
  } else {
    window.setTimeout(preload, 1500);
  }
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
if (document.readyState === "complete") {
  scheduleVideoPreload();
} else {
  window.addEventListener("load", scheduleVideoPreload, { once: true });
}
