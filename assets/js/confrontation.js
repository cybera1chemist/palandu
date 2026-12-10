import { renderAvatar } from "./auth.js";
import { appendAsteriskBoldText } from "./text-formatting.js";

const STATE_VERSION = 1;
const SPEAKERS = new Set(["player", "sulfur", "rabbit", "system"]);

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isSafeImagePath(path) {
  return typeof path === "string" &&
    /^assets\/images\/(?:avatars\/)?[^/\\]+\.(?:png|jpe?g)$/i.test(path);
}

function isValidEvent(event) {
  if (!event || !SPEAKERS.has(event.speaker)) return false;
  if (event.type === "system") {
    return event.speaker === "system" && typeof event.text === "string";
  }
  if (event.type === "text") {
    return event.speaker !== "system" && typeof event.text === "string";
  }
  return event.type === "image" &&
    event.speaker !== "system" &&
    isSafeImagePath(event.image?.path) &&
    typeof event.image.alt === "string";
}

export function validateConfrontation(script) {
  if (
    !script ||
    typeof script.unlock?.completionKey !== "string" ||
    typeof script.unlock?.testCommand !== "string" ||
    !isNonEmptyString(script.rabbit?.nickname) ||
    !isSafeImagePath(script.rabbit?.avatar) ||
    !Array.isArray(script.opening) ||
    !script.opening.every(isValidEvent) ||
    !isNonEmptyString(script.choicePrompt) ||
    !Array.isArray(script.choices) ||
    script.choices.length === 0 ||
    !script.choices.every((choice) =>
      isNonEmptyString(choice?.id) &&
      isNonEmptyString(choice?.label) &&
      Array.isArray(choice.messages) &&
      choice.messages.length > 0 &&
      choice.messages.every(isValidEvent)
    ) ||
    new Set(script.choices.map((choice) => choice.id)).size !== script.choices.length ||
    !Array.isArray(script.ending) ||
    !script.ending.every(isValidEvent)
  ) {
    throw new Error("对质剧情数据格式无效。");
  }
  return true;
}

function createInitialProgress(unlocked = false) {
  return {
    version: STATE_VERSION,
    unlocked,
    phase: "opening",
    openingIndex: 0,
    selectedChoiceIds: [],
    activeChoiceId: null,
    branchIndex: 0,
    endingIndex: 0,
    history: [],
  };
}

function resolveEventReference(script, reference) {
  if (reference?.source === "opening") {
    return script.opening[reference.index];
  }
  if (reference?.source === "branch") {
    return script.choices.find((choice) => choice.id === reference.choiceId)
      ?.messages[reference.index];
  }
  if (reference?.source === "ending") {
    return script.ending[reference.index];
  }
  return undefined;
}

function getCurrentTurn(progress, script) {
  while (true) {
    if (progress.phase === "opening") {
      if (progress.openingIndex < script.opening.length) {
        return {
          event: script.opening[progress.openingIndex],
          reference: { source: "opening", index: progress.openingIndex },
        };
      }
      progress.phase = "choices";
    } else if (progress.phase === "branch") {
      const choice = script.choices.find((item) => item.id === progress.activeChoiceId);
      if (!choice) throw new Error("已选择的对质选项不存在。");
      if (progress.branchIndex < choice.messages.length) {
        return {
          event: choice.messages[progress.branchIndex],
          reference: {
            source: "branch",
            choiceId: choice.id,
            index: progress.branchIndex,
          },
        };
      }
      progress.activeChoiceId = null;
      progress.branchIndex = 0;
      progress.phase = progress.selectedChoiceIds.length === script.choices.length
        ? "ending"
        : "choices";
    } else if (progress.phase === "choices") {
      if (progress.selectedChoiceIds.length === script.choices.length) {
        progress.phase = "ending";
      } else {
        return { kind: "choices" };
      }
    } else if (progress.phase === "ending") {
      if (progress.endingIndex < script.ending.length) {
        return {
          event: script.ending[progress.endingIndex],
          reference: { source: "ending", index: progress.endingIndex },
        };
      }
      progress.phase = "complete";
    } else {
      return { kind: "complete" };
    }
  }
}

function appendAvatar(element, speaker, context) {
  if (speaker === "player") {
    renderAvatar(element, context.directory, context.self.nickname);
    return;
  }
  if (speaker === "sulfur") {
    renderAvatar(element, context.contact.directory, context.contact.profile.nickname);
    return;
  }

  const rabbit = context.script.rabbit;
  element.textContent = rabbit.nickname.slice(0, 1);
  element.title = rabbit.nickname;
  element.setAttribute("aria-label", rabbit.nickname);
  const image = new Image();
  image.alt = "";
  image.addEventListener("load", () => {
    element.textContent = "";
    element.append(image);
  }, { once: true });
  image.src = new URL(`../../${rabbit.avatar}`, import.meta.url).href;
}

function appendStoryEvent(event, context) {
  if (event.type === "system") {
    const notice = document.createElement("li");
    notice.className = "chat-system-notice chat-confrontation-entry";
    notice.textContent = event.text;
    context.elements.chatMessages.append(notice);
    return;
  }

  const row = document.createElement("li");
  const isOwn = event.speaker === "player";
  row.className = `chat-message chat-confrontation-entry ${
    isOwn ? "chat-message--own" : "chat-message--other"
  }`;

  const avatar = document.createElement("div");
  avatar.className = "user-avatar message-avatar";
  appendAvatar(avatar, event.speaker, context);

  const content = document.createElement("div");
  content.className = "chat-message-content";
  const senderName = document.createElement("span");
  senderName.className = "chat-sender-name";
  senderName.textContent = event.speaker === "player"
    ? context.self.nickname
    : event.speaker === "sulfur"
      ? context.contact.profile.nickname
      : context.script.rabbit.nickname;
  content.append(senderName);

  if (event.type === "image") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chat-image-button";
    button.setAttribute("aria-label", `查看大图：${event.image.alt}`);
    const image = document.createElement("img");
    image.src = new URL(`../../${event.image.path}`, import.meta.url).href;
    image.alt = event.image.alt;
    button.append(image);
    button.addEventListener("click", () => context.openImage(image.src, image.alt));
    content.append(button);
  } else {
    const bubble = document.createElement("p");
    bubble.className = "message-bubble";
    appendAsteriskBoldText(bubble, event.text);
    content.append(bubble);
  }

  row.append(avatar, content);
  context.elements.chatMessages.append(row);
}

function validateProgress(progress, script) {
  const phases = new Set(["opening", "choices", "branch", "ending", "complete"]);
  const choiceIds = new Set(script.choices.map((choice) => choice.id));
  const validIndex = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;

  return progress &&
    progress.version === STATE_VERSION &&
    typeof progress.unlocked === "boolean" &&
    phases.has(progress.phase) &&
    validIndex(progress.openingIndex, script.opening.length) &&
    validIndex(progress.branchIndex, script.choices.reduce(
      (max, choice) => Math.max(max, choice.messages.length),
      0
    )) &&
    validIndex(progress.endingIndex, script.ending.length) &&
    Array.isArray(progress.selectedChoiceIds) &&
    progress.selectedChoiceIds.every((id) => choiceIds.has(id)) &&
    progress.selectedChoiceIds.length <= script.choices.length &&
    new Set(progress.selectedChoiceIds).size === progress.selectedChoiceIds.length &&
    (progress.activeChoiceId === null || choiceIds.has(progress.activeChoiceId)) &&
    (progress.phase === "branch"
      ? progress.activeChoiceId !== null &&
        progress.selectedChoiceIds.includes(progress.activeChoiceId)
      : progress.activeChoiceId === null) &&
    (!["ending", "complete"].includes(progress.phase) ||
      progress.selectedChoiceIds.length === script.choices.length) &&
    Array.isArray(progress.history) &&
    progress.history.every((reference) => Boolean(resolveEventReference(script, reference)));
}

export function createConfrontationController({
  directory,
  self,
  elements,
  openImage,
}) {
  const storageKey = `arg-game:confrontation-progress:${directory}:msg-1`;
  const initialPlaceholder = elements.messageDraft.placeholder;
  let active = null;

  function showError(error) {
    elements.branchOptions.hidden = true;
    elements.messageDraft.disabled = true;
    elements.sendButton.disabled = true;
    const notice = document.createElement("li");
    notice.className = "page-error";
    notice.setAttribute("role", "alert");
    notice.textContent = error.message;
    elements.chatMessages.append(notice);
  }

  function persist(progress) {
    localStorage.setItem(storageKey, JSON.stringify(progress));
    active.progress = progress;
  }

  function loadProgress(script) {
    const stored = localStorage.getItem(storageKey);
    const fakeEndingCompleted =
      localStorage.getItem(script.unlock.completionKey) === "true";
    let progress = stored === null
      ? createInitialProgress(fakeEndingCompleted)
      : JSON.parse(stored);

    if (!validateProgress(progress, script)) {
      throw new Error("已保存的对质进度格式无效，未覆盖现有进度。");
    }

    if (fakeEndingCompleted && !progress.unlocked) {
      progress = { ...progress, unlocked: true };
      persist(progress);
    } else if (stored === null && fakeEndingCompleted) {
      persist(progress);
    }
    return progress;
  }

  function resetComposer() {
    elements.branchOptions.replaceChildren();
    elements.branchOptions.hidden = true;
    elements.messageDraft.value = "";
    elements.messageDraft.placeholder = initialPlaceholder;
    elements.messageDraft.disabled = false;
    elements.messageDraft.readOnly = false;
    elements.messageDraft.classList.remove("is-waiting-for-reply");
    elements.sendButton.disabled = false;
  }

  function renderProgress() {
    const { script, progress } = active;
    const elementsInChat = elements.chatMessages.querySelectorAll(".chat-confrontation-entry");
    elementsInChat.forEach((element) => element.remove());
    elements.branchOptions.replaceChildren();
    elements.branchOptions.hidden = true;

    for (const reference of progress.history) {
      const event = resolveEventReference(script, reference);
      if (!event) throw new Error("对质记录中包含无效的剧情位置。");
      appendStoryEvent(event, {
        directory,
        self,
        contact: active.contact,
        script,
        elements,
        openImage,
      });
    }

    const previousPhase = progress.phase;
    const turn = getCurrentTurn(progress, script);
    if (progress.phase !== previousPhase) persist(progress);

    elements.messageDraft.disabled = false;
    elements.messageDraft.readOnly = true;
    elements.messageDraft.classList.remove("is-waiting-for-reply");

    if (turn.kind === "choices") {
      elements.messageDraft.value = script.choicePrompt;
      elements.sendButton.disabled = true;
      elements.branchOptions.hidden = false;
      script.choices
        .filter((choice) => !progress.selectedChoiceIds.includes(choice.id))
        .forEach((choice) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "chat-branch-option";
          button.textContent = choice.label;
          button.addEventListener("click", () => chooseBranch(choice.id));
          elements.branchOptions.append(button);
        });
    } else if (turn.kind === "complete") {
      elements.messageDraft.value = "";
      elements.messageDraft.placeholder = "通讯已被切断";
      elements.messageDraft.disabled = true;
      elements.sendButton.disabled = true;
    } else if (turn.event.speaker === "player") {
      elements.messageDraft.value = turn.event.text || "";
      elements.messageDraft.placeholder = "";
      elements.sendButton.disabled = false;
    } else {
      elements.messageDraft.value = "";
      elements.messageDraft.placeholder = "对方正在输入中……";
      elements.messageDraft.classList.add("is-waiting-for-reply");
      elements.sendButton.disabled = true;
    }

    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
  }

  function handleProgressError(error) {
    showError(error instanceof Error ? error : new Error("无法保存对质进度。"));
  }

  function chooseBranch(choiceId) {
    if (!active || active.progress.phase !== "choices") return;
    const choice = active.script.choices.find((item) => item.id === choiceId);
    if (!choice || active.progress.selectedChoiceIds.includes(choiceId)) return;
    try {
      const progress = {
        ...active.progress,
        phase: "branch",
        activeChoiceId: choiceId,
        branchIndex: 0,
        selectedChoiceIds: [...active.progress.selectedChoiceIds, choiceId],
      };
      persist(progress);
      renderProgress();
    } catch (error) {
      handleProgressError(error);
    }
  }

  function advanceTurn(expectedSpeaker) {
    if (!active || !active.progress.unlocked) return;
    try {
      const progress = { ...active.progress, history: [...active.progress.history] };
      const turn = getCurrentTurn(progress, active.script);
      if (!turn.event || turn.event.speaker !== expectedSpeaker) return;

      progress.history.push(turn.reference);
      if (progress.phase === "opening") progress.openingIndex += 1;
      else if (progress.phase === "branch") progress.branchIndex += 1;
      else if (progress.phase === "ending") progress.endingIndex += 1;
      persist(progress);
      renderProgress();
    } catch (error) {
      handleProgressError(error);
    }
  }

  function advanceCurrentTurn() {
    if (!active || !active.progress.unlocked) return;
    const turn = getCurrentTurn(active.progress, active.script);
    if (turn.event) advanceTurn(turn.event.speaker);
  }

  elements.sendButton.addEventListener("click", () => {
    if (!active) return;
    if (!active.progress.unlocked) {
      if (elements.messageDraft.value.trim() !== active.script.unlock.testCommand) return;
      try {
        persist({ ...active.progress, unlocked: true });
        elements.messageDraft.value = "";
        renderProgress();
      } catch (error) {
        handleProgressError(error);
      }
      return;
    }
    advanceCurrentTurn();
  });

  elements.messageDraft.addEventListener("click", () => {
    advanceCurrentTurn();
  });

  elements.chatMessages.addEventListener("click", (event) => {
    if (!active || !active.progress.unlocked) return;
    if (event.target.closest("button, a, input, textarea, select")) return;
    const turn = getCurrentTurn(active.progress, active.script);
    if (turn.event && turn.event.speaker !== "player") {
      advanceTurn(turn.event.speaker);
    }
  });

  return {
    activate(conversation, contact) {
      resetComposer();
      active = null;
      if (!conversation.confrontation) return;
      try {
        active = {
          script: conversation.confrontation,
          contact,
          progress: null,
        };
        active.progress = loadProgress(active.script);
        if (active.progress.unlocked) renderProgress();
      } catch (error) {
        active = null;
        handleProgressError(error);
      }
    },
  };
}
