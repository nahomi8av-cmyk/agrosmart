import {
  GoogleGenAI
} from "@google/genai";

// =============================================
// CONFIGURACIÓN PREDETERMINADA
// =============================================

const DEFAULT_TIMEOUT_MS = 15000;

const DEFAULT_MAX_OUTPUT_TOKENS = 2048;

// =============================================
// CÓDIGOS DE ERROR DEL PROVEEDOR
// =============================================

export const GeminiErrorCode = Object.freeze({
  DISABLED: "AI_DISABLED",
  NOT_CONFIGURED: "AI_NOT_CONFIGURED",
  INVALID_REQUEST: "AI_INVALID_REQUEST",
  AUTH_ERROR: "AI_AUTH_ERROR",
  MODEL_NOT_FOUND: "AI_MODEL_NOT_FOUND",
  RATE_LIMIT: "AI_RATE_LIMIT",
  TIMEOUT: "AI_TIMEOUT",
  EMPTY_RESPONSE: "AI_EMPTY_RESPONSE",
  RESPONSE_INCOMPLETE: "AI_RESPONSE_INCOMPLETE",
  UNAVAILABLE: "AI_UNAVAILABLE"
});

// =============================================
// ERROR CONTROLADO DEL PROVEEDOR
// =============================================

export class GeminiProviderError extends Error {
  constructor(
    code,
    message,
    { retryable = false, status = null } = {}
  ) {
    super(message);

    this.name = "GeminiProviderError";
    this.code = code;
    this.retryable = retryable;
    this.status = status;
  }
}

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function isNonEmptyString(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}

function isPositiveInteger(value) {
  return (
    Number.isSafeInteger(value) &&
    value > 0
  );
}

// Crear el cliente oficial de Gemini.
//
// Esta función puede sustituirse durante
// las pruebas para evitar consultas reales.

function defaultClientFactory({ apiKey }) {
  return new GoogleGenAI({
    apiKey,
    vertexai: false
  });
}

// =============================================
// VALIDACIÓN DE CONFIGURACIÓN
// =============================================

function validateProviderOptions({
  enabled,
  timeoutMs,
  maxOutputTokens,
  clientFactory
}) {
  if (typeof enabled !== "boolean") {
    throw new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,
      "La habilitación del proveedor no es válida."
    );
  }

  if (
    !isPositiveInteger(timeoutMs) ||
    timeoutMs > 2147483647
  ) {
    throw new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,
      "El tiempo máximo de espera no es válido."
    );
  }

  if (!isPositiveInteger(maxOutputTokens)) {
    throw new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,
      "El límite de tokens de salida no es válido."
    );
  }

  if (typeof clientFactory !== "function") {
    throw new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,
      "La fábrica del cliente no es válida."
    );
  }
}

// =============================================
// VALIDACIÓN DE SOLICITUDES
// =============================================

function validateGenerateRequest({
  systemInstruction,
  contents,
  responseJsonSchema
}) {
  if (!isNonEmptyString(systemInstruction)) {
    throw new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,
      "Las instrucciones del sistema son obligatorias."
    );
  }

  if (!isNonEmptyString(contents)) {
    throw new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,
      "El contenido de la solicitud es obligatorio."
    );
  }

  if (
    responseJsonSchema !== null &&
    (
      typeof responseJsonSchema !== "object" ||
      Array.isArray(responseJsonSchema)
    )
  ) {
    throw new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,
      "El esquema de respuesta no es válido."
    );
  }
}

// =============================================
// NORMALIZACIÓN DE ERRORES EXTERNOS
// =============================================

function normalizeProviderError(error) {
  // Conservar los errores internos controlados.
  if (error instanceof GeminiProviderError) {
    return error;
  }

  const rawStatus = error?.status;

  const numericStatus =
    typeof rawStatus === "number" ||
    typeof rawStatus === "string"
      ? Number(rawStatus)
      : NaN;

  const status =
    Number.isInteger(numericStatus) &&
    numericStatus >= 100 &&
    numericStatus <= 599
      ? numericStatus
      : null;

  // Tiempo de espera agotado.
  if (
    error?.name === "AbortError" ||
    error?.name === "TimeoutError" ||
    status === 408 ||
    status === 504
  ) {
    return new GeminiProviderError(
      GeminiErrorCode.TIMEOUT,
      "Gemini superó el tiempo máximo de espera.",
      {
        retryable: true,
        status
      }
    );
  }

  // Credenciales o permisos.
  if (status === 401 || status === 403) {
    return new GeminiProviderError(
      GeminiErrorCode.AUTH_ERROR,
      "No fue posible autenticar el acceso a Gemini.",
      {
        status
      }
    );
  }

  // Modelo o recurso no disponible.
  if (status === 404) {
    return new GeminiProviderError(
      GeminiErrorCode.MODEL_NOT_FOUND,
      "El modelo de Gemini configurado no está disponible.",
      {
        status
      }
    );
  }

  // Cuota o límite de solicitudes.
  if (status === 429) {
    return new GeminiProviderError(
      GeminiErrorCode.RATE_LIMIT,
      "Se alcanzó un límite de uso de Gemini.",
      {
        retryable: true,
        status
      }
    );
  }

  // Solicitud rechazada por el proveedor.
  if (status === 400) {
    return new GeminiProviderError(
      GeminiErrorCode.INVALID_REQUEST,
      "Gemini rechazó la solicitud generada.",
      {
        status
      }
    );
  }

  // Fallos de red, servidor u otros errores.
  return new GeminiProviderError(
    GeminiErrorCode.UNAVAILABLE,
    "No fue posible obtener una respuesta de Gemini.",
    {
      retryable: status === null || status >= 500,
      status
    }
  );
}

// =============================================
// VALIDACIÓN DE LA RESPUESTA DEL SDK
// =============================================

function extractResponseText(response) {
  const candidate = response?.candidates?.[0];

  const finishReason = candidate?.finishReason;

  const blockReason =
    response?.promptFeedback?.blockReason;

  // No utilizar respuestas bloqueadas.
  if (
    blockReason &&
    blockReason !== "BLOCK_REASON_UNSPECIFIED"
  ) {
    throw new GeminiProviderError(
      GeminiErrorCode.RESPONSE_INCOMPLETE,
      "Gemini no pudo completar la generación solicitada."
    );
  }

  // No utilizar respuestas truncadas o
  // generaciones terminadas por otras causas.
  if (
    finishReason &&
    finishReason !== "STOP" &&
    finishReason !== "FINISH_REASON_UNSPECIFIED"
  ) {
    throw new GeminiProviderError(
      GeminiErrorCode.RESPONSE_INCOMPLETE,
      "La respuesta de Gemini está incompleta."
    );
  }

  const text = response?.text;

  if (!isNonEmptyString(text)) {
    throw new GeminiProviderError(
      GeminiErrorCode.EMPTY_RESPONSE,
      "Gemini no generó una respuesta utilizable."
    );
  }

  return text.trim();
}

// =============================================
// CREACIÓN DEL PROVEEDOR
// =============================================

export function createGeminiProvider({
  enabled = false,
  apiKey = "",
  model = "",
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxOutputTokens = DEFAULT_MAX_OUTPUT_TOKENS,
  clientFactory = defaultClientFactory
} = {}) {
  validateProviderOptions({
    enabled,
    timeoutMs,
    maxOutputTokens,
    clientFactory
  });

  const configuredModel =
    isNonEmptyString(model)
      ? model.trim()
      : "";

  const configuredApiKey =
    isNonEmptyString(apiKey)
      ? apiKey.trim()
      : "";

  // El cliente se creará únicamente cuando
  // se realice la primera solicitud.
  let client = null;

  // ===========================================
  // DISPONIBILIDAD
  // ===========================================

  function isAvailable() {
    return (
      enabled === true &&
      configuredApiKey.length > 0 &&
      configuredModel.length > 0
    );
  }

  function ensureAvailability() {
    if (!enabled) {
      throw new GeminiProviderError(
        GeminiErrorCode.DISABLED,
        "La integración con Gemini está deshabilitada."
      );
    }

    if (!isAvailable()) {
      throw new GeminiProviderError(
        GeminiErrorCode.NOT_CONFIGURED,
        "La integración con Gemini no está configurada."
      );
    }
  }

  // ===========================================
  // INICIALIZACIÓN DIFERIDA
  // ===========================================

  function getClient() {
    if (client === null) {
      client = clientFactory({
        apiKey: configuredApiKey
      });
    }

    return client;
  }

  // ===========================================
  // GENERACIÓN DE RESPUESTAS
  // ===========================================

  async function generate({
    systemInstruction,
    contents,
    responseJsonSchema = null
  } = {}) {
    ensureAvailability();

    validateGenerateRequest({
      systemInstruction,
      contents,
      responseJsonSchema
    });

    const controller = new AbortController();

    let timeoutId;

    try {
      const sdkClient = getClient();

      const config = {
        systemInstruction,

        maxOutputTokens,

        abortSignal: controller.signal,

        httpOptions: {
          timeout: timeoutMs
        }
      };

      // Activar salida JSON estructurada
      // únicamente cuando se proporcione un esquema.
      if (responseJsonSchema !== null) {
        config.responseMimeType =
          "application/json";

        config.responseJsonSchema =
          responseJsonSchema;
      }

      // Establecer un límite local de espera,
      // independiente del comportamiento del SDK.
      const timeoutPromise = new Promise(
        (_, reject) => {
          timeoutId = setTimeout(() => {
            reject(
              new GeminiProviderError(
                GeminiErrorCode.TIMEOUT,
                "Gemini superó el tiempo máximo de espera.",
                {
                  retryable: true
                }
              )
            );

            controller.abort();
          }, timeoutMs);
        }
      );

      const response = await Promise.race([
        timeoutPromise,

        Promise.resolve().then(() =>
          sdkClient.models.generateContent({
            model: configuredModel,
            contents,
            config
          })
        )
      ]);

      const text = extractResponseText(response);

      return {
        provider: "gemini",
        model: configuredModel,
        text
      };

    } catch (error) {
      throw normalizeProviderError(error);

    } finally {
      clearTimeout(timeoutId);
    }
  }

  // Exponer exclusivamente las operaciones
  // necesarias, nunca las credenciales.
  return Object.freeze({
    isAvailable,
    generate
  });
}