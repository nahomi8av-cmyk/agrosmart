// =============================================
// CONFIGURACIÓN
// =============================================

const MAX_ANSWER_LENGTH = 2000;

const MAX_RESPONSE_LENGTH = 20000;

const REQUIRED_FIELDS = Object.freeze([
  "answer",
  "relatedAlertIds",
  "relatedRecommendationIds"
]);

// =============================================
// ESQUEMA JSON DE RESPUESTA
// =============================================

export const AGROBOT_RESPONSE_SCHEMA = Object.freeze({
  type: "object",

  properties: Object.freeze({
    answer: Object.freeze({
      type: "string"
    }),

    relatedAlertIds: Object.freeze({
      type: "array",

      items: Object.freeze({
        type: "string"
      })
    }),

    relatedRecommendationIds: Object.freeze({
      type: "array",

      items: Object.freeze({
        type: "string"
      })
    })
  }),

  required: REQUIRED_FIELDS,

  additionalProperties: false
});

// =============================================
// CÓDIGOS DE ERROR
// =============================================

export const ResponseValidationErrorCode = Object.freeze({
  INVALID_CONTEXT: "AI_INVALID_CONTEXT",

  INVALID_JSON: "AI_INVALID_JSON",

  INVALID_STRUCTURE: "AI_INVALID_RESPONSE_STRUCTURE",

  INVALID_ANSWER: "AI_INVALID_ANSWER",

  INVALID_IDENTIFIERS: "AI_INVALID_IDENTIFIERS",

  UNKNOWN_ALERT_ID: "AI_UNKNOWN_ALERT_ID",

  UNKNOWN_RECOMMENDATION_ID:
    "AI_UNKNOWN_RECOMMENDATION_ID",

  DUPLICATE_IDENTIFIER: "AI_DUPLICATE_IDENTIFIER",

  RESPONSE_TOO_LARGE: "AI_RESPONSE_TOO_LARGE"
});

// =============================================
// ERROR CONTROLADO DE VALIDACIÓN
// =============================================

export class ResponseValidationError extends Error {
  constructor(code, message) {
    super(message);

    this.name = "ResponseValidationError";
    this.code = code;
    this.retryable = false;
  }
}

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function isNonEmptyString(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}

// =============================================
// VALIDACIÓN DEL CONTEXTO
// =============================================

function validateContext(context) {
  if (
    !isObject(context) ||
    !Array.isArray(context.alerts) ||
    !Array.isArray(context.recommendations)
  ) {
    throw new ResponseValidationError(
      ResponseValidationErrorCode.INVALID_CONTEXT,

      "El contexto de validación no es válido."
    );
  }

  for (const items of [
    context.alerts,
    context.recommendations
  ]) {
    const ids = new Set();

    for (const item of items) {
      if (
        !isObject(item) ||
        !isNonEmptyString(item.id) ||
        ids.has(item.id)
      ) {
        throw new ResponseValidationError(
          ResponseValidationErrorCode.INVALID_CONTEXT,

          "El contexto contiene identificadores no válidos."
        );
      }

      ids.add(item.id);
    }
  }
}

// =============================================
// INTERPRETACIÓN DEL JSON
// =============================================

function parseResponse(text) {
  if (!isNonEmptyString(text)) {
    throw new ResponseValidationError(
      ResponseValidationErrorCode.INVALID_JSON,

      "La respuesta no contiene JSON utilizable."
    );
  }

  if (text.length > MAX_RESPONSE_LENGTH) {
    throw new ResponseValidationError(
      ResponseValidationErrorCode.RESPONSE_TOO_LARGE,

      "La respuesta supera el tamaño máximo permitido."
    );
  }

  try {
    return JSON.parse(text);

  } catch {
    throw new ResponseValidationError(
      ResponseValidationErrorCode.INVALID_JSON,

      "La respuesta no contiene JSON válido."
    );
  }
}

// =============================================
// VALIDACIÓN DE LA ESTRUCTURA
// =============================================

function validateStructure(response) {
  if (!isObject(response)) {
    throw new ResponseValidationError(
      ResponseValidationErrorCode.INVALID_STRUCTURE,

      "La respuesta debe ser un objeto JSON."
    );
  }

  const keys = Object.keys(response);

  const hasAllFields = REQUIRED_FIELDS.every(
    (field) => Object.hasOwn(response, field)
  );

  if (
    keys.length !== REQUIRED_FIELDS.length ||
    !hasAllFields
  ) {
    throw new ResponseValidationError(
      ResponseValidationErrorCode.INVALID_STRUCTURE,

      "La respuesta no cumple el contrato establecido."
    );
  }
}

// =============================================
// VALIDACIÓN DEL TEXTO
// =============================================

function validateAnswer(answer) {
  if (
    !isNonEmptyString(answer) ||
    answer.length > MAX_ANSWER_LENGTH
  ) {
    throw new ResponseValidationError(
      ResponseValidationErrorCode.INVALID_ANSWER,

      "El contenido de la respuesta no es válido."
    );
  }

  return answer.trim();
}

// =============================================
// VALIDACIÓN DE IDENTIFICADORES
// =============================================

function validateIdentifiers({
  identifiers,
  allowedIds,
  unknownIdentifierCode
}) {
  if (!Array.isArray(identifiers)) {
    throw new ResponseValidationError(
      ResponseValidationErrorCode.INVALID_IDENTIFIERS,

      "Los identificadores deben proporcionarse en un arreglo."
    );
  }

  const seen = new Set();

  for (const id of identifiers) {
    if (
      !isNonEmptyString(id) ||
      id !== id.trim()
    ) {
      throw new ResponseValidationError(
        ResponseValidationErrorCode.INVALID_IDENTIFIERS,

        "La respuesta contiene identificadores no válidos."
      );
    }

    if (seen.has(id)) {
      throw new ResponseValidationError(
        ResponseValidationErrorCode.DUPLICATE_IDENTIFIER,

        "La respuesta contiene identificadores duplicados."
      );
    }

    if (!allowedIds.has(id)) {
      throw new ResponseValidationError(
        unknownIdentifierCode,

        "La respuesta contiene identificadores ausentes del contexto."
      );
    }

    seen.add(id);
  }

  return [...identifiers];
}

// =============================================
// VALIDACIÓN PRINCIPAL
// =============================================

export function validateChatResponse({
  text,
  context
} = {}) {
  validateContext(context);

  const response = parseResponse(text);

  validateStructure(response);

  const answer = validateAnswer(
    response.answer
  );

  const allowedAlertIds = new Set(
    context.alerts.map(
      (alert) => alert.id
    )
  );

  const allowedRecommendationIds = new Set(
    context.recommendations.map(
      (recommendation) => recommendation.id
    )
  );

  const relatedAlertIds = validateIdentifiers({
    identifiers: response.relatedAlertIds,

    allowedIds: allowedAlertIds,

    unknownIdentifierCode:
      ResponseValidationErrorCode.UNKNOWN_ALERT_ID
  });

  const relatedRecommendationIds =
    validateIdentifiers({
      identifiers: response.relatedRecommendationIds,

      allowedIds: allowedRecommendationIds,

      unknownIdentifierCode:
        ResponseValidationErrorCode.UNKNOWN_RECOMMENDATION_ID
    });

  return {
    answer,
    relatedAlertIds,
    relatedRecommendationIds
  };
}