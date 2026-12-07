import {
  sendChatMessage
} from "./api.js";

export const CHAT_CONFIG = Object.freeze({
  maxMessageLength: 1000,
  maxHistoryMessages: 10,
  maxHistoryContentLength: 2000,
  maxStoredMessages: 100,
  storageKey: "agrosmart-chat-v1"
});

export const SUGGESTED_QUESTIONS = Object.freeze([
  "¿Cómo está mi planta?",
  "¿Necesito regarla?",
  "¿Cómo están los nutrientes del suelo?",
  "¿Qué alertas existen?",
  "¿Qué recomendaciones me das?",
  "¿Ha llovido recientemente?"
]);

// ========================================
// VALIDACIONES
// ========================================

export function normalizeChatMessage(message) {
  if (typeof message !== "string") {
    throw new TypeError(
      "Escribe una pregunta válida."
    );
  }

  const normalized = message.trim();

  if (!normalized) {
    throw new TypeError(
      "Escribe una pregunta antes de enviarla."
    );
  }

  if (
    normalized.length >
    CHAT_CONFIG.maxMessageLength
  ) {
    throw new TypeError(
      "La pregunta no puede superar los 1000 caracteres."
    );
  }

  return normalized;
}

// ========================================
// HISTORIAL PARA EL BACKEND
// ========================================

export function buildConversationHistory(messages) {
  return messages
    .filter(
      (message) =>
        ["user", "assistant"].includes(message.role) &&
        typeof message.content === "string" &&
        message.content.trim()
    )
    .slice(-CHAT_CONFIG.maxHistoryMessages)
    .map((message) => ({
      role: message.role,

      content: message.content.slice(
        0,
        CHAT_CONFIG.maxHistoryContentLength
      )
    }));
}

// ========================================
// VALIDAR RESPUESTA
// ========================================

export function normalizeChatResponse(result) {
  const data = result?.data;

  if (
    typeof data?.answer !== "string" ||
    !data.answer.trim() ||
    !["gemini", "rules"].includes(data.provider) ||
    typeof data.fallback !== "boolean" ||
    (data.provider === "rules") !== data.fallback ||
    !Array.isArray(data.relatedAlertIds) ||
    !Array.isArray(data.relatedRecommendationIds) ||
    !Number.isFinite(Date.parse(data.evaluatedAt)) ||
    !["mock", "supabase"].includes(result?.meta?.source)
  ) {
    throw new Error(
      "AgroBot devolvió una respuesta inesperada."
    );
  }

  return {
    role: "assistant",

    content: data.answer,
    provider: data.provider,
    fallback: data.fallback,

    source:
      result.meta.source,

    evaluatedAt:
      data.evaluatedAt,

    relatedAlertIds:
      data.relatedAlertIds.filter(
        (id) => typeof id === "string"
      ),

    relatedRecommendationIds:
      data.relatedRecommendationIds.filter(
        (id) => typeof id === "string"
      )
  };
}

// ========================================
// ALMACENAMIENTO DE SESIÓN
// ========================================

function getSessionStorage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function loadMessages(storage) {
  try {
    const raw = storage?.getItem(
      CHAT_CONFIG.storageKey
    );

    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item) =>
        item &&
        ["user", "assistant"].includes(item.role) &&
        typeof item.content === "string"
    ).slice(
      -CHAT_CONFIG.maxStoredMessages
    );

  } catch {
    return [];
  }
}

// ========================================
// ESTADO CONVERSACIONAL
// ========================================

export function createChatState({
  request = sendChatMessage,

  storage = getSessionStorage(),

  nowFn = Date.now
} = {}) {
  let messages =
    loadMessages(storage);

  let processing = false;
  let error = null;
  let pendingMessage = null;
  let retryAt = null;

  const listeners = new Set();

  function persist() {
    try {
      storage?.setItem(
        CHAT_CONFIG.storageKey,

        JSON.stringify(
          messages.slice(
            -CHAT_CONFIG.maxStoredMessages
          )
        )
      );
    } catch {
      // La conversación continúa funcionando
      // aunque el almacenamiento no esté disponible.
    }
  }

  function getState() {
    return {
      messages: structuredClone(messages),

      processing,
      error,
      pendingMessage,

      retryAfterSeconds:
        retryAt === null

          ? 0

          : Math.max(
              0,
              Math.ceil(
                (retryAt - nowFn()) / 1000
              )
            )
    };
  }

  function notify() {
    for (const listener of listeners) {
      listener(getState());
    }
  }

  function subscribe(listener) {
    listeners.add(listener);

    listener(getState());

    return () => {
      listeners.delete(listener);
    };
  }

  // ========================================
  // ENVIAR PREGUNTA
  // ========================================

  async function send(message) {
    if (processing) {
      return false;
    }

    if (getState().retryAfterSeconds > 0) {
      return false;
    }

    let normalized;

    try {
      normalized =
        normalizeChatMessage(message);

    } catch (validationError) {
      error = validationError.message;

      notify();

      return false;
    }

    const history =
      buildConversationHistory(messages);

    processing = true;
    pendingMessage = normalized;
    error = null;

    notify();

    try {
      const result =
        await request(
          normalized,
          history
        );

      const assistant =
        normalizeChatResponse(result);

      messages.push(
        {
          role: "user",
          content: normalized
        },

        assistant
      );

      messages = messages.slice(
        -CHAT_CONFIG.maxStoredMessages
      );

      pendingMessage = null;
      retryAt = null;

      persist();

      return true;

    } catch (requestError) {
      error =
        requestError.message ??
        "No fue posible obtener una respuesta.";

      if (
        requestError.code === "CHAT_RATE_LIMIT"
      ) {
        const seconds =
          requestError.retryAfterSeconds ?? 60;

        retryAt =
          nowFn() +
          Math.max(1, seconds) * 1000;
      }

      return false;

    } finally {
      processing = false;

      notify();
    }
  }

  // ========================================
  // REINTENTAR PREGUNTA
  // ========================================

  async function retry() {
    if (!pendingMessage) {
      return false;
    }

    return send(pendingMessage);
  }

  // ========================================
  // NUEVA CONVERSACIÓN
  // ========================================

  function reset() {
    if (processing) {
      return false;
    }

    messages = [];
    pendingMessage = null;
    error = null;

    // No eliminar el límite de frecuencia
    // al iniciar una nueva conversación.

    persist();
    notify();

    return true;
  }

  return Object.freeze({
    getState,
    subscribe,
    send,
    retry,
    reset
  });
}

// Una sola conversación compartida
// por toda la aplicación.
export const chatState = createChatState();