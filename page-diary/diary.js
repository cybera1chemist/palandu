const pageImage = document.querySelector("#diary-page");
const previousButton = document.querySelector("#previous-page");
const nextButton = document.querySelector("#next-page");
const pageCount = 6;

let currentPage = 1;
let showingLogo = false;
let showingEye = false;

function render() {
  pageImage.classList.remove("diary-page--logo", "diary-page--eye");
  document.querySelector(".diary-viewer").classList.toggle(
    "diary-viewer--black",
    showingLogo || showingEye
  );
  previousButton.hidden = showingEye || (!showingLogo && currentPage === 1);
  nextButton.hidden = showingLogo || showingEye;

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

previousButton.addEventListener("click", showPreviousPage);
nextButton.addEventListener("click", showNextPage);
pageImage.addEventListener("click", showEye);
pageImage.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && (showingLogo || showingEye)) {
    event.preventDefault();
    showEye();
  }
});

render();
