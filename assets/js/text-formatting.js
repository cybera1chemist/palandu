export function appendAsteriskBoldText(container, text) {
  const emphasisPattern = /\*([^*]+)\*/g;
  let cursor = 0;
  let match;

  while ((match = emphasisPattern.exec(text)) !== null) {
    if (match.index > cursor) {
      container.append(document.createTextNode(text.slice(cursor, match.index)));
    }

    const emphasis = document.createElement("strong");
    emphasis.textContent = match[1];
    container.append(emphasis);
    cursor = emphasisPattern.lastIndex;
  }

  if (cursor < text.length) {
    container.append(document.createTextNode(text.slice(cursor)));
  }
}
