import {
  chatState,
  CHAT_CONFIG,
  SUGGESTED_QUESTIONS
} from "../core/chat-state.js";

import {
  escapeHtml,
  initializeIcons
} from "../core/utils.js";

import {
  formatDateTime
} from "../core/formatters.js";

// ========================================
// ESTRUCTURA DEL CHATBOT
// ========================================

export function renderChatbot({
  floating = false
} = {}) {
  return `
    <section
      class="agrobot-chat ${floating ? "agrobot-chat--floating" : ""}"
      aria-label="Conversación con AgroBot"
    >

      <header class="agrobot-chat-header">

        <div class="agrobot-chat-identity">

          <div class="agrobot-chat-avatar">
            <i
              data-lucide="bot"
              aria-hidden="true"
            ></i>
          </div>

          <div>

            <h2>AgroBot</h2>

            <p>Asistente inteligente de AgroSmart</p>

          </div>

        </div>

        <div class="agrobot-chat-actions">

          <button
            class="icon-button"
            type="button"
            data-chat-reset
            title="Nueva conversación"
            aria-label="Nueva conversación"
          >
            <i
              data-lucide="message-square-plus"
              aria-hidden="true"
            ></i>
          </button>

          ${
            floating
              ? `
                <button
                  class="icon-button"
                  type="button"
                  data-chat-close
                  aria-label="Cerrar AgroBot"
                >
                  <i
                    data-lucide="x"
                    aria-hidden="true"
                  ></i>
                </button>
              `
              : ""
          }

        </div>

      </header>

      <div
        class="agrobot-chat-messages"
        data-chat-messages
        role="log"
        aria-live="polite"
      ></div>

      <div
        class="agrobot-chat-suggestions"
        data-chat-suggestions
      >

        <p>Preguntas sugeridas</p>

        <div class="agrobot-suggestion-grid">

          ${SUGGESTED_QUESTIONS.map(
            (question) => `
              <button
                class="agrobot-suggestion"
                type="button"
                data-chat-question="${escapeHtml(question)}"
              >
                ${escapeHtml(question)}
              </button>
            `
          ).join("")}

        </div>

      </div>

      <div
        class="agrobot-chat-feedback"
        data-chat-feedback
        role="status"
        hidden
      >

        <p data-chat-error></p>

        <button
          type="button"
          class="text-link agrobot-retry"
          data-chat-retry
          hidden
        >
          Reintentar
        </button>

      </div>

      <form
        class="agrobot-chat-form"
        data-chat-form
      >

        <label class="agrobot-input-label">
          Escribe tu pregunta

          <textarea
            data-chat-input
            rows="2"
            maxlength="${CHAT_CONFIG.maxMessageLength}"
            placeholder="Pregunta sobre tu planta..."
            aria-label="Pregunta para AgroBot"
          ></textarea>

        </label>

        <div class="agrobot-chat-form-footer">

          <span data-chat-count>
            0 / 1000
          </span>

          <button
            class="button button--primary"
            type="submit"
            data-chat-send
            disabled
          >
            <i
              data-lucide="send"
              aria-hidden="true"
            ></i>

            <span>Enviar</span>
          </button>

        </div>

        <p class="agrobot-chat-disclaimer">
          Las respuestas son informativas y
          dependen de las mediciones disponibles.
        </p>

      </form>

    </section>
  `;
}

// ========================================
// MENSAJES SEGUROS
// ========================================

function createElement(
  tag,
  className,
  text = null
) {
  const element =
    document.createElement(tag);

  if (className) {
    element.className = className;
  }

  if (text !== null) {
    // El contenido nunca se interpreta como HTML.
    element.textContent = text;
  }

  return element;
}

function createMessage(message) {
  const isUser =
    message.role === "user";

  const article = createElement(
    "article",

    `agrobot-message agrobot-message--${isUser ? "user" : "assistant"}`
  );

  const author = createElement(
    "div",
    "agrobot-message-author",
    isUser ? "Tú" : "AgroBot"
  );

  const bubble = createElement(
    "div",
    "agrobot-message-bubble",
    message.content
  );

  article.append(
    author,
    bubble
  );

  if (!isUser) {
    const metadata = createElement(
      "div",
      "agrobot-message-meta"
    );

    if (message.provider === "gemini") {
      metadata.append(
        createElement(
          "span",
          "agrobot-provider",
          "Gemini"
        )
      );
    }

    if (message.fallback) {
      metadata.append(
        createElement(
          "span",
          "agrobot-provider agrobot-provider--fallback",
          "Sistema experto · Respuesta alternativa"
        )
      );
    }

    if (message.source === "mock") {
      metadata.append(
        createElement(
          "span",
          "agrobot-provider agrobot-provider--demo",
          "Datos simulados"
        )
      );
    }

    if (message.evaluatedAt) {
      metadata.append(
        createElement(
          "span",
          "agrobot-message-date",

          formatDateTime(
            message.evaluatedAt
          )
        )
      );
    }

    article.append(metadata);

    if (message.fallback) {
      article.append(
        createElement(
          "p",
          "agrobot-fallback-notice",
          "El servicio generativo no está disponible. Se muestra la respuesta alternativa del sistema."
        )
      );
    }

    if (
      message.relatedAlertIds?.length ||
      message.relatedRecommendationIds?.length
    ) {
      const link = createElement(
        "a",
        "text-link agrobot-related-link",
        "Consultar alertas y recomendaciones"
      );

      link.href = "#/alerts";

      article.append(link);
    }
  }

  return article;
}

function renderMessages(
  container,
  state
) {
  const fragment =
    document.createDocumentFragment();

  // Bienvenida local, no generada por Gemini.
  fragment.append(
    createMessage({
      role: "assistant",

      content:
        "¡Hola! Soy AgroBot, tu asistente de AgroSmart. 🌱\n\nPuedes preguntarme sobre las mediciones de tu planta, las condiciones ambientales, las alertas y las recomendaciones del sistema."
    })
  );

  for (const message of state.messages) {
    fragment.append(
      createMessage(message)
    );
  }

  if (state.pendingMessage) {
    fragment.append(
      createMessage({
        role: "user",

        content:
          state.pendingMessage
      })
    );
  }

  if (state.processing) {
    const loading = createElement(
      "div",
      "agrobot-processing",
      "AgroBot está consultando la información..."
    );

    loading.setAttribute(
      "role",
      "status"
    );

    fragment.append(loading);
  }

  container.replaceChildren(
    fragment
  );

  container.scrollTop =
    container.scrollHeight;
}

// ========================================
// MONTAJE DEL COMPONENTE
// ========================================

export function mountChatbot(
  container,
  {
    onClose = () => {},

    state = chatState
  } = {}
) {
  const find = (selector) =>
    container.querySelector(selector);

  const messages =
    find("[data-chat-messages]");

  const suggestions =
    find("[data-chat-suggestions]");

  const form =
    find("[data-chat-form]");

  const input =
    find("[data-chat-input]");

  const counter =
    find("[data-chat-count]");

  const sendButton =
    find("[data-chat-send]");

  const resetButton =
    find("[data-chat-reset]");

  const feedback =
    find("[data-chat-feedback]");

  const errorText =
    find("[data-chat-error]");

  const retryButton =
    find("[data-chat-retry]");

  const events =
    new AbortController();

  const eventOptions = {
    signal: events.signal
  };

  let countdownTimer = null;

  // ========================================
  // ACTUALIZAR CONTROLES
  // ========================================

  function updateControls(current) {
    const limited =
      current.retryAfterSeconds > 0;

    const disabled =
      current.processing || limited;

    counter.textContent =
      `${input.value.length} / ${CHAT_CONFIG.maxMessageLength}`;

    sendButton.disabled =
      disabled ||
      !input.value.trim() ||
      input.value.trim().length >
        CHAT_CONFIG.maxMessageLength;

    resetButton.disabled =
      current.processing;

    input.disabled =
      current.processing;

    sendButton.querySelector("span")
      .textContent = current.processing

        ? "Consultando..."

        : "Enviar";

    for (const button of suggestions.querySelectorAll(
      "[data-chat-question]"
    )) {
      button.disabled = disabled;
    }

    retryButton.hidden =
      !current.pendingMessage ||
      current.processing;

    retryButton.disabled = limited;

    retryButton.textContent =
      limited

        ? `Reintentar en ${current.retryAfterSeconds} s`

        : "Reintentar";

    feedback.hidden =
      !current.error &&
      !limited;

    errorText.textContent =
      limited

        ? `${current.error ?? "Límite de solicitudes alcanzado."} Espera ${current.retryAfterSeconds} segundos.`

        : current.error ?? "";
  }

  // ========================================
  // SINCRONIZAR CONVERSACIÓN
  // ========================================

  const unsubscribe = state.subscribe(
    (current) => {
      renderMessages(
        messages,
        current
      );

      suggestions.hidden =
        current.messages.length > 0 ||
        Boolean(current.pendingMessage);

      updateControls(current);

      if (countdownTimer !== null) {
        clearInterval(countdownTimer);

        countdownTimer = null;
      }

      if (current.retryAfterSeconds > 0) {
        countdownTimer = setInterval(
          () => {
            const latest =
              state.getState();

            updateControls(latest);

            if (latest.retryAfterSeconds <= 0) {
              clearInterval(
                countdownTimer
              );

              countdownTimer = null;
            }
          },

          1000
        );
      }
    }
  );

  // ========================================
  // ENVIAR MENSAJES
  // ========================================

  function submitQuestion(question) {
    const current =
      state.getState();

    if (
      current.processing ||
      current.retryAfterSeconds > 0
    ) {
      return;
    }

    if (!question.trim()) {
      return;
    }

    input.value = "";

    void state.send(question);
  }

  form.addEventListener(
    "submit",

    (event) => {
      event.preventDefault();

      submitQuestion(input.value);
    },

    eventOptions
  );

  input.addEventListener(
    "input",

    () => {
      updateControls(
        state.getState()
      );
    },

    eventOptions
  );

  input.addEventListener(
    "keydown",

    (event) => {
      if (
        event.key === "Enter" &&
        !event.shiftKey &&
        !event.isComposing
      ) {
        event.preventDefault();

        if (!sendButton.disabled) {
          submitQuestion(
            input.value
          );
        }
      }
    },

    eventOptions
  );

  // ========================================
  // PREGUNTAS SUGERIDAS
  // ========================================

  suggestions.addEventListener(
    "click",

    (event) => {
      const button =
        event.target.closest(
          "[data-chat-question]"
        );

      if (
        button &&
        !button.disabled
      ) {
        submitQuestion(
          button.dataset.chatQuestion
        );
      }
    },

    eventOptions
  );

  // ========================================
  // REINTENTAR Y REINICIAR
  // ========================================

  retryButton.addEventListener(
    "click",

    () => {
      void state.retry();
    },

    eventOptions
  );

  resetButton.addEventListener(
    "click",

    () => {
      if (state.reset()) {
        input.value = "";

        updateControls(
          state.getState()
        );
      }
    },

    eventOptions
  );

  find("[data-chat-close]")
    ?.addEventListener(
      "click",
      onClose,
      eventOptions
    );

  // Cerrar el panel al abrir una sección
  // relacionada, cuando sea flotante.
  messages.addEventListener(
    "click",

    (event) => {
      if (
        event.target.closest(
          ".agrobot-related-link"
        )
      ) {
        onClose();
      }
    },

    eventOptions
  );

  initializeIcons();

  return function cleanup() {
    unsubscribe();

    events.abort();

    if (countdownTimer !== null) {
      clearInterval(
        countdownTimer
      );
    }
  };
}