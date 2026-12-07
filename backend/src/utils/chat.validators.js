import {
  ValidationError
} from "./validators.js";

// ========================================
// CONFIGURACIÓN
// ========================================

export const CHAT_LIMITS = Object.freeze({
  messageLength: 1000,
  historyLength: 10,
  historyMessageLength: 2000
});

const ALLOWED_ROLES = Object.freeze([
  "user",
  "assistant"
]);

// ========================================
// FUNCIONES AUXILIARES
// ========================================

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function invalid(message) {
  throw new ValidationError(
    "VALIDATION_ERROR",
    message
  );
}

function validateProperties(
  object,
  allowedProperties
) {
  for (const property of Object.keys(object)) {
    if (!allowedProperties.includes(property)) {
      invalid(
        "La solicitud contiene propiedades no permitidas."
      );
    }
  }
}

// ========================================
// VALIDACIÓN DE LA SOLICITUD
// ========================================

export function validateChatRequest(body) {
  if (!isObject(body)) {
    invalid(
      "El cuerpo de la solicitud debe ser un objeto JSON."
    );
  }

  validateProperties(body, [
    "message",
    "history"
  ]);

  // ========================================
  // VALIDAR PREGUNTA
  // ========================================

  if (
    typeof body.message !== "string" ||
    body.message.trim().length === 0
  ) {
    invalid(
      "La pregunta debe ser una cadena de texto no vacía."
    );
  }

  if (
    body.message.length >
    CHAT_LIMITS.messageLength
  ) {
    invalid(
      "La pregunta no puede superar los 1000 caracteres."
    );
  }

  const message = body.message.trim();

  // ========================================
  // VALIDAR HISTORIAL
  // ========================================

  const history = Object.hasOwn(body, "history")
    ? body.history
    : [];

  if (!Array.isArray(history)) {
    invalid(
      "El historial debe ser un arreglo."
    );
  }

  if (
    history.length >
    CHAT_LIMITS.historyLength
  ) {
    invalid(
      "El historial no puede superar los 10 mensajes."
    );
  }

  const normalizedHistory = history.map(
    (item, index) => {
      if (!isObject(item)) {
        invalid(
          `El mensaje histórico ${index + 1} no es válido.`
        );
      }

      validateProperties(item, [
        "role",
        "content"
      ]);

      if (!ALLOWED_ROLES.includes(item.role)) {
        invalid(
          "Los roles permitidos son user y assistant."
        );
      }

      if (
        typeof item.content !== "string" ||
        item.content.trim().length === 0
      ) {
        invalid(
          "El contenido del historial debe ser texto no vacío."
        );
      }

      if (
        item.content.length >
        CHAT_LIMITS.historyMessageLength
      ) {
        invalid(
          "Cada mensaje histórico puede contener hasta 2000 caracteres."
        );
      }

      return {
        role: item.role,
        content: item.content.trim()
      };
    }
  );

  // ========================================
  // SOLICITUD NORMALIZADA
  // ========================================

  return {
    message,
    history: normalizedHistory
  };
}