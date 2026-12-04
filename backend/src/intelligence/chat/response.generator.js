import {
  buildChatPrompt
} from "./prompt.builder.js";

import {
  AGROBOT_RESPONSE_SCHEMA,
  validateChatResponse
} from "./response.validator.js";

import {
  GeminiProviderError,
  GeminiErrorCode
} from "./providers/gemini.provider.js";

// =============================================
// VALIDACIÓN DEL PROVEEDOR
// =============================================

function validateProvider(provider) {
  if (
    !provider ||
    typeof provider.isAvailable !== "function" ||
    typeof provider.generate !== "function"
  ) {
    throw new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,

      "El proveedor de generación no es válido."
    );
  }
}

// =============================================
// VALIDACIÓN DEL RESULTADO DEL PROVEEDOR
// =============================================

function validateProviderResult(result) {
  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result) ||
    result.provider !== "gemini" ||
    typeof result.model !== "string" ||
    result.model.trim().length === 0 ||
    typeof result.text !== "string"
  ) {
    throw new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,

      "El resultado del proveedor no cumple el contrato."
    );
  }
}

// =============================================
// GENERACIÓN DE RESPUESTA INTELIGENTE
// =============================================

export async function generateChatResponse({
  message,
  history = [],
  context,
  provider
} = {}) {
  validateProvider(provider);

  // Construir el prompt utilizando únicamente
  // el contexto previamente seleccionado.

  const prompt = buildChatPrompt({
    message,
    history,
    context
  });

  // Conservar una copia del contexto exacto
  // enviado al proveedor para validar su respuesta.

  const sentContext = JSON.parse(
    prompt.contents
  ).context;

  // Solicitar una respuesta estructurada.

  const result = await provider.generate({
    ...prompt,

    responseJsonSchema:
      AGROBOT_RESPONSE_SCHEMA
  });

  validateProviderResult(result);

  // Validar el contenido generado por Gemini.

  const validatedResponse = validateChatResponse({
    text: result.text,

    context: sentContext
  });

  // Devolver exclusivamente el resultado
  // interno validado.

  return {
    ...validatedResponse,

    provider: result.provider,

    model: result.model
  };
}