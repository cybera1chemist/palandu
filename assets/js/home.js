import { getCurrentUser, renderAvatar } from "./auth.js";
import { loadAnnouncements, renderAnnouncementList } from "./announcements.js?v=bold-text-1";
import { initializeWorkspace } from "./workspace.js?diary-unlock-v1";
import { initializeMessages } from "./messages.js?confrontation-v2";
import { initializeNavigation } from "./navigation.js?v=navigation-component-2";
import {
  registerDiaryServiceWorker,
  scheduleDiaryPrefetch,
} from "./diary-prefetch.js?v=diary-prefetch-1";

const mainContent = document.querySelector(".main-content");
const homeView = document.querySelector("#home-view");
const announcementsView = document.querySelector("#announcements-view");
const workspaceView = document.querySelector("#workspace-view");
const messagesView = document.querySelector("#messages-view");
const chatMessages = document.querySelector("#chat-messages");
const profileView = document.querySelector("#profile-view");
const profileAvatar = document.querySelector("#profile-avatar");
let isTargetConversationOpen = false;

function renderSection(section) {
  document.querySelectorAll(".nav-item[data-section]").forEach((item) => {
    item.classList.toggle("is-active", item.dataset.section === section);
  });
  homeView.hidden = section !== "主页";
  announcementsView.hidden = section !== "公告";
  workspaceView.hidden = section !== "空间";
  messagesView.hidden = section !== "消息";
  profileView.hidden = section !== "我";
  document.documentElement.classList.toggle(
    "is-message-dark",
    section === "消息" && isTargetConversationOpen
  );
  if (section === "消息") {
    requestAnimationFrame(() => {
      chatMessages.scrollTop = chatMessages.scrollHeight;
    });
  }
}

function navigateToAnnouncement(id) {
  renderSection("公告");
  requestAnimationFrame(() => {
    const target = Array.from(document.querySelectorAll("[data-announcement-id]"))
      .find((item) => item.dataset.announcementId === id);
    if (!target) return;
    target.scrollIntoView({ block: "start", behavior: "smooth" });
    target.focus({ preventScroll: true });
    target.classList.add("is-targeted");
    window.setTimeout(() => target.classList.remove("is-targeted"), 1800);
  });
}

function renderProfile(directory, profile) {
  document.querySelector("#welcome-nickname").textContent = profile.nickname;
  document.querySelector("#profile-nickname").textContent = profile.nickname;
  renderAvatar(document.querySelector("#user-avatar"), directory, profile.nickname);
  renderAvatar(profileAvatar, directory, profile.nickname);

  for (const field of ["id", "gender", "age", "department", "level"]) {
    document.querySelector(`#profile-${field}`).textContent = String(
      profile[field] ?? "未设置"
    );
  }

  const passwordElement = document.querySelector("#profile-password");
  const passwordToggle = document.querySelector("#password-toggle");
  const eyeSlash = document.querySelector("#password-eye-slash");
  let passwordVisible = false;

  function updatePasswordVisibility() {
    passwordVisible = !passwordVisible;
    passwordElement.textContent = passwordVisible
      ? profile.password
      : "*".repeat(profile.password.length);
    passwordToggle.setAttribute("aria-pressed", String(passwordVisible));
    passwordToggle.setAttribute("aria-label", passwordVisible ? "隐藏密码" : "显示密码");
    passwordToggle.title = passwordVisible ? "隐藏密码" : "显示密码";
    eyeSlash.hidden = passwordVisible;
  }

  passwordElement.textContent = "*".repeat(profile.password.length);
  passwordToggle.addEventListener("click", updatePasswordVisibility);
}

document.querySelectorAll("[data-open-section]").forEach((button) => {
  button.addEventListener("click", () => renderSection(button.dataset.openSection));
});

try {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    window.location.replace("./login.html");
  } else {
    const requestedSection = new URLSearchParams(window.location.search).get("section");
    const initialSection = ["主页", "公告", "空间", "消息", "我"].includes(requestedSection)
      ? requestedSection
      : "主页";
    if (currentUser.directory === "user3") {
      registerDiaryServiceWorker();
    }
    await initializeNavigation({ currentUser, activeSection: initialSection });
    document.addEventListener("palandu:navigate", (event) => {
      renderSection(event.detail.section);
    });
    renderProfile(currentUser.directory, currentUser.profile);
    renderSection(initialSection);

    try {
      let navigateToWorkspaceItem = () => false;
      navigateToWorkspaceItem = await initializeWorkspace(
        currentUser.directory,
        document.querySelector("#workspace-breadcrumbs"),
        document.querySelector("#workspace-items"),
        document.querySelector("#recent-files"),
        (id) => {
          renderSection("空间");
          navigateToWorkspaceItem(id);
        },
        document.querySelector("#workspace-password-dialog")
      );
    } catch (error) {
      const workspaceError = document.createElement("p");
      workspaceError.className = "page-error";
      workspaceError.setAttribute("role", "alert");
      workspaceError.textContent = error.message;
      document.querySelector("#workspace-items").replaceChildren(workspaceError);
    }

    try {
      await initializeMessages(currentUser.directory, currentUser.profile, {
        conversationList: document.querySelector("#conversation-list"),
        contactAvatar: document.querySelector("#chat-contact-avatar"),
        contactName: document.querySelector("#chat-contact-name"),
        chatMessages: document.querySelector("#chat-messages"),
        branchOptions: document.querySelector("#chat-branch-options"),
        messageDraft: document.querySelector("#message-draft"),
        sendButton: document.querySelector(".send-message-button"),
        downloadDialog: document.querySelector("#file-download-dialog"),
        downloadCancel: document.querySelector("#download-cancel"),
        downloadConfirm: document.querySelector("#download-confirm"),
        unlockDialog: document.querySelector("#chat-unlock-dialog"),
        imageDialog: document.querySelector("#chat-image-dialog"),
        imagePreview: document.querySelector("#chat-image-preview"),
        largeFileDialog: document.querySelector("#chat-large-file-dialog"),
        onTargetConversationChange: (isTargetConversation) => {
          isTargetConversationOpen = isTargetConversation;
          document.documentElement.classList.toggle(
            "is-message-dark",
            !messagesView.hidden && isTargetConversationOpen
          );
        },
      });
    } catch (error) {
      const messageError = document.createElement("li");
      messageError.className = "page-error";
      messageError.setAttribute("role", "alert");
      messageError.textContent = error.message;
      document.querySelector("#chat-messages").replaceChildren(messageError);
    }

    try {
      const announcements = await loadAnnouncements(currentUser.profile);
      renderAnnouncementList(
        document.querySelector("#recent-announcements"),
        announcements,
        { preview: true, onSelect: navigateToAnnouncement }
      );
      renderAnnouncementList(
        document.querySelector("#announcement-list"),
        announcements
      );
    } catch (error) {
      const message = document.createElement("li");
      message.className = "page-error";
      message.setAttribute("role", "alert");
      message.textContent = error.message;
      document.querySelector("#recent-announcements").replaceChildren(message.cloneNode(true));
      document.querySelector("#announcement-list").replaceChildren(message);
    }

    scheduleDiaryPrefetch(currentUser.directory);
  }
} catch (error) {
  const errorMessage = document.createElement("p");
  errorMessage.className = "page-error";
  errorMessage.setAttribute("role", "alert");
  errorMessage.textContent = error.message;
  mainContent.replaceChildren(errorMessage);
}
