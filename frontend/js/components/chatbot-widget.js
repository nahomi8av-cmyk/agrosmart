import {
  renderChatbot,
  mountChatbot
} from "./chatbot.js";

import {
  initializeIcons
} from "../core/utils.js";

export function mountChatbotWidget() {
  const existing =
    document.getElementById(
      "agrobot-widget"
    );

  if (existing) {
    return;
  }

  const widget =
    document.createElement("div");

  widget.id = "agrobot-widget";

  widget.innerHTML = `
    <div
      id="agrobot-floating-panel"
      class="agrobot-floating-panel"
      hidden
    >
      ${renderChatbot({
        floating: true
      })}
    </div>

    <button
      id="agrobot-floating-button"
      class="agrobot-floating-button"
      type="button"
      aria-label="Abrir AgroBot"
      aria-expanded="false"
      aria-controls="agrobot-floating-panel"
      title="Consultar AgroBot"
    >
      <i
        data-lucide="bot-message-square"
        aria-hidden="true"
      ></i>

      <span>AgroBot</span>
    </button>
  `;

  document.body.append(widget);

  const panel = widget.querySelector(
    "#agrobot-floating-panel"
  );

  const button = widget.querySelector(
    "#agrobot-floating-button"
  );

  let cleanup = null;

  function closePanel() {
    panel.hidden = true;

    button.setAttribute(
      "aria-expanded",
      "false"
    );

    button.setAttribute(
      "aria-label",
      "Abrir AgroBot"
    );

    cleanup?.();
    cleanup = null;
  }

  function openPanel() {
    if (!panel.hidden) {
      return;
    }

    panel.hidden = false;

    button.setAttribute(
      "aria-expanded",
      "true"
    );

    button.setAttribute(
      "aria-label",
      "Cerrar AgroBot"
    );

    cleanup = mountChatbot(
      panel,

      {
        onClose: closePanel
      }
    );

    const input =
      panel.querySelector(
        "[data-chat-input]"
      );

    input.focus();
  }

  button.addEventListener(
    "click",

    () => {
      if (panel.hidden) {
        openPanel();
      } else {
        closePanel();
      }
    }
  );

  // Evitar mostrar dos interfaces al mismo
  // tiempo en la página principal de AgroBot.
  function syncRoute() {
    const isChatbotPage =
      window.location.hash === "#/chatbot";

    if (isChatbotPage) {
      closePanel();
    }

    widget.hidden =
      isChatbotPage;
  }

  window.addEventListener(
    "hashchange",
    syncRoute
  );

  document.addEventListener(
    "keydown",

    (event) => {
      if (
        event.key === "Escape" &&
        !panel.hidden
      ) {
        closePanel();
        button.focus();
      }
    }
  );

  syncRoute();

  initializeIcons();
}