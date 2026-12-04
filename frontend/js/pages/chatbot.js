import { renderPageShell } from "../components/page-shell.js";

import {
  escapeHtml,
  initializeIcons
} from "../core/utils.js";

import {
  SUGGESTED_QUESTIONS,
  getDemoChatResponse
} from "../core/demo-chat.js";

import {
  DEMO_ALERTS,
  DEMO_RECOMMENDATIONS
} from "../core/demo-data.js";

const MAX_MESSAGE_LENGTH = 1000;

// Conversación temporal durante la sesión de la aplicación.
let conversation = [];

// ========================================
// PANTALLA DE BIENVENIDA
// ========================================

function renderWelcome() {
  return `
    <div class="chat-welcome">

      <div class="chat-welcome-icon">
        <i data-lucide="bot-message-square" aria-hidden="true"></i>
      </div>

      <h2>¡Hola! Soy AgroBot</h2>

      <p class="chat-welcome-description">
        Estoy aquí para ayudarte a comprender las condiciones
        de tu planta y su entorno.
      </p>

      <div class="chat-suggestions">

        ${SUGGESTED_QUESTIONS.map((question) => `
          <button
            class="chat-suggestion"
            type="button"
            data-question="${escapeHtml(question.text)}"
          >
            <span class="chat-suggestion-icon">
              <i
                data-lucide="${question.icon}"
                aria-hidden="true"
              ></i>
            </span>

            <strong>${escapeHtml(question.text)}</strong>

            <span>${escapeHtml(question.description)}</span>

            <i
              data-lucide="arrow-up-right"
              class="chat-suggestion-arrow"
              aria-hidden="true"
            ></i>
          </button>
        `).join("")}

      </div>

    </div>
  `;
}

// ========================================
// REFERENCIAS DEL SISTEMA EXPERTO
// ========================================

function renderRelatedInformation(message) {
  const alerts = DEMO_ALERTS.filter(
    (alert) => message.relatedAlertIds?.includes(alert.id)
  );

  const recommendations = DEMO_RECOMMENDATIONS.filter(
    (item) => message.relatedRecommendationIds?.includes(item.id)
  );

  if (!alerts.length && !recommendations.length) {
    return "";
  }

  return `
    <div class="chat-related">

      ${alerts.length ? `
        <div class="chat-related-group">

          <h4>
            <i data-lucide="triangle-alert" aria-hidden="true"></i>
            Alertas relacionadas
          </h4>

          ${alerts.map((alert) => `
            <a class="chat-reference" href="#/alerts">
              <span>${escapeHtml(alert.title)}</span>
              <i data-lucide="arrow-up-right" aria-hidden="true"></i>
            </a>
          `).join("")}

        </div>
      ` : ""}

      ${recommendations.length ? `
        <div class="chat-related-group">

          <h4>
            <i data-lucide="list-checks" aria-hidden="true"></i>
            Recomendaciones relacionadas
          </h4>

          ${recommendations.map((item) => `
            <a class="chat-reference" href="#/alerts">
              <span>${escapeHtml(item.title)}</span>
              <i data-lucide="arrow-up-right" aria-hidden="true"></i>
            </a>
          `).join("")}

        </div>
      ` : ""}

    </div>
  `;
}

// ========================================
// MENSAJES
// ========================================

function renderMessage(message) {
  const isUser = message.role === "user";

  const time = new Intl.DateTimeFormat("es-MX", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Mexico_City"
  }).format(new Date(message.createdAt));

  return `
    <article class="chat-message chat-message--${isUser ? "user" : "assistant"}">

      <div class="chat-avatar">
        <i
          data-lucide="${isUser ? "user" : "bot-message-square"}"
          aria-hidden="true"
        ></i>
      </div>

      <div class="chat-message-content">

        <div class="chat-message-header">
          <strong>${isUser ? "Tú" : "AgroBot"}</strong>
          <span>${escapeHtml(time)}</span>
        </div>

        <div class="chat-bubble">

          <p class="chat-message-text">${escapeHtml(message.content)}</p>

          ${isUser ? "" : renderRelatedInformation(message)}

        </div>

      </div>

    </article>
  `;
}

function renderTypingIndicator() {
  return `
    <div class="chat-message chat-message--assistant" role="status">

      <div class="chat-avatar">
        <i data-lucide="bot-message-square" aria-hidden="true"></i>
      </div>

      <div class="chat-typing">
        <span></span>
        <span></span>
        <span></span>

        <span class="sr-only">
          Preparando respuesta
        </span>
      </div>

    </div>
  `;
}

// ========================================
// ESTRUCTURA DE LA INTERFAZ
// ========================================

export function renderChatbot() {
  return renderPageShell({
    title: "AgroBot",

    description:
      "Tu asistente inteligente de monitoreo agroambiental.",

    actions: `
      <button
        id="chat-reset-button"
        class="button button--secondary"
        type="button"
      >
        <i data-lucide="plus" aria-hidden="true"></i>
        Nueva conversación
      </button>
    `,

    content: `
      <section class="card chat-panel" aria-label="Conversación con AgroBot">

        <div class="chat-header">

          <div class="chat-header-avatar">
            <i data-lucide="bot-message-square" aria-hidden="true"></i>
          </div>

          <div class="chat-header-identity">
            <h2>AgroBot</h2>
            <p>Asistente agroambiental</p>
          </div>

          <span class="chat-provider">
            <i data-lucide="message-circle" aria-hidden="true"></i>
            Modo local
          </span>

        </div>

        <div
          id="chat-messages"
          class="chat-messages"
          role="log"
          aria-label="Mensajes de la conversación"
          aria-live="polite"
        ></div>

        <div class="chat-composer">

          <form id="chat-form">

            <div class="chat-input-wrapper">

              <label class="sr-only" for="chat-input">
                Escribe tu pregunta
              </label>

              <textarea
                id="chat-input"
                rows="2"
                maxlength="${MAX_MESSAGE_LENGTH}"
                placeholder="Escribe una pregunta sobre tu planta..."
              ></textarea>

              <button
                id="chat-send-button"
                class="button button--primary chat-send-button"
                type="submit"
                aria-label="Enviar mensaje"
                disabled
              >
                <i data-lucide="send" aria-hidden="true"></i>
              </button>

            </div>

            <div class="chat-composer-details">
              <span>Enter para enviar · Shift + Enter para nueva línea</span>
              <span id="chat-character-count">0/1000</span>
            </div>

          </form>

          <p class="chat-disclaimer">
            AgroBot proporciona orientación basada en la
            información disponible.
          </p>

        </div>

      </section>
    `
  });
}

// ========================================
// COMPORTAMIENTO CONVERSACIONAL
// ========================================

export function mountChatbot(container) {
  const messages = container.querySelector("#chat-messages");
  const form = container.querySelector("#chat-form");
  const input = container.querySelector("#chat-input");
  const sendButton = container.querySelector("#chat-send-button");
  const resetButton = container.querySelector("#chat-reset-button");
  const characterCount = container.querySelector("#chat-character-count");

  const controller = new AbortController();
  const eventOptions = { signal: controller.signal };

  let pendingResponse = null;
  let responseTimer = null;

  function updateControls() {
    const isPending = pendingResponse !== null;

    sendButton.disabled =
      !input.value.trim() || isPending;

    input.disabled = isPending;

    characterCount.textContent =
      `${input.value.length}/${MAX_MESSAGE_LENGTH}`;
  }

  function renderConversation() {
    messages.innerHTML = conversation.length
      ? conversation.map(renderMessage).join("")
      : renderWelcome();

    if (pendingResponse) {
      messages.insertAdjacentHTML(
        "beforeend",
        renderTypingIndicator()
      );
    }

    initializeIcons();

    messages.scrollTop = messages.scrollHeight;

    updateControls();
  }

  function completeResponse({ render = true } = {}) {
    clearTimeout(responseTimer);
    responseTimer = null;

    if (!pendingResponse) {
      return;
    }

    conversation.push(pendingResponse);
    pendingResponse = null;

    if (render) {
      renderConversation();
      input.focus();
    }
  }

  function sendMessage(message) {
    const text = message.trim();

    if (
      !text ||
      text.length > MAX_MESSAGE_LENGTH ||
      pendingResponse
    ) {
      return;
    }

    const response = getDemoChatResponse(text);

    conversation.push({
      role: "user",
      content: text,
      createdAt: new Date().toISOString()
    });

    pendingResponse = {
      role: "assistant",
      content: response.answer,
      relatedAlertIds: response.relatedAlertIds,
      relatedRecommendationIds:
        response.relatedRecommendationIds,
      provider: response.provider,
      createdAt: new Date().toISOString()
    };

    input.value = "";

    renderConversation();

    // Transición visual para probar el estado de respuesta.
    responseTimer = setTimeout(
      () => completeResponse(),
      350
    );
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage(input.value);
  }, eventOptions);

  input.addEventListener(
    "input",
    updateControls,
    eventOptions
  );

  input.addEventListener("keydown", (event) => {
    if (event.isComposing) {
      return;
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage(input.value);
    }
  }, eventOptions);

  messages.addEventListener("click", (event) => {
    const suggestion = event.target.closest(
      "[data-question]"
    );

    if (suggestion) {
      sendMessage(suggestion.dataset.question);
    }
  }, eventOptions);

  resetButton.addEventListener("click", () => {
    clearTimeout(responseTimer);

    responseTimer = null;
    pendingResponse = null;
    conversation = [];

    input.value = "";

    renderConversation();
    input.focus();
  }, eventOptions);

  renderConversation();

  return () => {
    controller.abort();

    // Conserva la respuesta local si se cambia de pantalla.
    completeResponse({ render: false });
  };
}