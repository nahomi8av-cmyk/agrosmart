import {
  API_CONFIG
} from "./config.js";

// ========================================
// MENSAJES DE ERROR
// ========================================

const ERROR_MESSAGES = Object.freeze({
  NETWORK_ERROR:
    "No fue posible conectar con el servidor.",

  REQUEST_TIMEOUT:
    "El servidor tardó demasiado en responder.",

  REQUEST_ABORTED:
    "La solicitud fue cancelada.",

  INVALID_RESPONSE:
    "El servidor devolvió una respuesta inesperada.",

  VALIDATION_ERROR:
    "La información proporcionada no es válida.",

  INVALID_PARAMETER:
    "Los parámetros de consulta no son válidos.",

  INVALID_DATE_RANGE:
    "El periodo seleccionado no es válido.",

  DATA_SOURCE_ERROR:
    "No fue posible consultar la fuente de datos.",

  DATA_UNAVAILABLE:
    "No existe información suficiente para realizar esta operación.",

  CHAT_RATE_LIMIT:
    "Se alcanzó el límite de solicitudes de AgroBot.",

  EMAIL_RATE_LIMIT:
    "Espera antes de solicitar otro envío.",

  EMAIL_DISABLED:
    "El servicio de correo electrónico no está habilitado.",

  EMAIL_SEND_ERROR:
    "No fue posible enviar el reporte por correo electrónico.",

  PAYLOAD_TOO_LARGE:
    "La solicitud supera el tamaño permitido.",

  FORBIDDEN:
    "No tienes autorización para realizar esta operación.",

  INTERNAL_ERROR:
    "Ocurrió un error interno en el servidor."
});

// ========================================
// ERROR PERSONALIZADO
// ========================================

export class ApiError extends Error {
  constructor(
    code,
    message,
    {
      status = null,
      details = null,
      meta = null,
      retryAfterSeconds = null
    } = {}
  ) {
    super(message);

    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
    this.meta = meta;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function createApiError(code, options = {}) {
  return new ApiError(
    code,

    ERROR_MESSAGES[code] ??
      "No fue posible completar la solicitud.",

    options
  );
}

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

// ========================================
// PARÁMETROS DE CONSULTA
// ========================================

function buildQueryString(parameters = {}) {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(
    parameters
  )) {
    if (
      value !== undefined &&
      value !== null &&
      value !== ""
    ) {
      search.set(
        key,
        String(value)
      );
    }
  }

  const query = search.toString();

  return query
    ? `?${query}`
    : "";
}

// ========================================
// TIEMPO DE REINTENTO
// ========================================

function getRetryAfterSeconds(response, payload) {
  const seconds =
    payload?.meta?.retryAfterSeconds;

  if (
    Number.isFinite(seconds) &&
    seconds >= 0
  ) {
    return Math.ceil(seconds);
  }

  const header =
    response.headers.get("Retry-After");

  if (header === null) {
    return null;
  }

  if (/^\d+$/.test(header)) {
    return Number(header);
  }

  const date = Date.parse(header);

  if (Number.isFinite(date)) {
    return Math.max(
      0,
      Math.ceil((date - Date.now()) / 1000)
    );
  }

  return null;
}

// ========================================
// SOLICITUD HTTP CENTRALIZADA
// ========================================

export async function requestApi(
  path,
  {
    method = "GET",
    body,
    query,
    signal,
    timeoutMs = API_CONFIG.timeoutMs
  } = {}
) {
  // Aceptar exclusivamente rutas internas.
  if (
    typeof path !== "string" ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("..")
  ) {
    throw new TypeError(
      "La ruta de la API no es válida."
    );
  }

  const timeoutSignal =
    AbortSignal.timeout(timeoutMs);

  const requestSignal = signal
    ? AbortSignal.any([
        signal,
        timeoutSignal
      ])
    : timeoutSignal;

  const url =
    `${API_CONFIG.basePath}${path}` +
    buildQueryString(query);

  const headers = {
    Accept: "application/json"
  };

  const options = {
    method,
    headers,
    signal: requestSignal,
    cache: "no-store",
    credentials: "same-origin"
  };

  if (body !== undefined) {
    headers["Content-Type"] =
      "application/json";

    options.body =
      JSON.stringify(body);
  }

  try {
    // ========================================
    // EJECUTAR SOLICITUD
    // ========================================

    const response = await fetch(
      url,
      options
    );

    let payload;

    try {
      payload = await response.json();
    } catch (error) {
      if (requestSignal.aborted) {
        throw error;
      }

      throw createApiError(
        "INVALID_RESPONSE",
        {
          status: response.status
        }
      );
    }

    // ========================================
    // PROCESAR ERRORES HTTP
    // ========================================

    if (!response.ok) {
      const error = payload?.error;

      const code =
        typeof error?.code === "string"
          ? error.code
          : `HTTP_${response.status}`;

      const message =
        ERROR_MESSAGES[code] ??
        `No fue posible completar la solicitud (HTTP ${response.status}).`;

      throw new ApiError(
        code,
        message,
        {
          status: response.status,

          details:
            error?.details ?? null,

          meta:
            payload?.meta ?? null,

          retryAfterSeconds:
            getRetryAfterSeconds(
              response,
              payload
            )
        }
      );
    }

    // ========================================
    // VALIDAR CONTRATO EXITOSO
    // ========================================

    if (
      !isObject(payload) ||
      payload.success !== true ||
      !Object.hasOwn(payload, "data")
    ) {
      throw createApiError(
        "INVALID_RESPONSE",
        {
          status: response.status
        }
      );
    }

    // Conservar la respuesta completa,
    // incluyendo data y meta.
    return payload;

  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (requestSignal.aborted) {
      if (
        requestSignal.reason?.name === "TimeoutError"
      ) {
        throw createApiError(
          "REQUEST_TIMEOUT"
        );
      }

      throw createApiError(
        "REQUEST_ABORTED"
      );
    }

    throw createApiError(
      "NETWORK_ERROR"
    );
  }
}

// ========================================
// ESTADO DEL SISTEMA
// ========================================

export function getHealth(options = {}) {
  return requestApi("/health", {
    signal: options.signal,

    timeoutMs:
      API_CONFIG.healthTimeoutMs
  });
}

// ========================================
// DASHBOARD
// ========================================

export function getDashboard(options = {}) {
  return requestApi("/dashboard", {
    signal: options.signal
  });
}

// ========================================
// ESTACIÓN DE SUELO
// ========================================

export function getLatestSoil(options = {}) {
  return requestApi("/soil/latest", {
    signal: options.signal
  });
}

export function getSoilHistory({
  period,
  from,
  to,
  limit,
  signal
} = {}) {
  return requestApi("/soil/history", {
    query: {
      period,
      from,
      to,
      limit
    },

    signal
  });
}

// ========================================
// ESTACIÓN METEOROLÓGICA
// ========================================

export function getLatestWeather(options = {}) {
  return requestApi("/weather/latest", {
    signal: options.signal
  });
}

export function getWeatherHistory({
  period,
  from,
  to,
  limit,
  signal
} = {}) {
  return requestApi("/weather/history", {
    query: {
      period,
      from,
      to,
      limit
    },

    signal
  });
}

// ========================================
// ANÁLISIS Y ALERTAS
// ========================================

export function getAnalysis(options = {}) {
  return requestApi("/analysis", {
    signal: options.signal
  });
}

export function getAlerts({
  severity,
  category,
  signal
} = {}) {
  return requestApi("/alerts", {
    query: {
      severity,
      category
    },

    signal
  });
}

// ========================================
// AGROBOT
// ========================================

export function sendChatMessage(
  message,
  history = [],
  options = {}
) {
  return requestApi("/chat", {
    method: "POST",

    body: {
      message,
      history
    },

    signal: options.signal,

    timeoutMs:
      API_CONFIG.chatTimeoutMs
  });
}

// ========================================
// REPORTES
// ========================================

export function getDailyReport(options = {}) {
  return requestApi("/reports/daily", {
    signal: options.signal
  });
}

export function sendDailyReport(options = {}) {
  return requestApi("/reports/send", {
    method: "POST",

    body: {
      reportType: "daily"
    },

    signal: options.signal,

    timeoutMs:
      API_CONFIG.emailTimeoutMs
  });
}