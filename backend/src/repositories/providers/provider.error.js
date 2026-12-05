export const PROVIDER_ERROR_CODES = Object.freeze({
  INVALID_CONFIGURATION: "INVALID_CONFIGURATION",
  INVALID_STATION: "INVALID_STATION",
  INVALID_QUERY: "INVALID_QUERY",
  FILE_NOT_FOUND: "FILE_NOT_FOUND",
  INVALID_DATA: "INVALID_DATA",
  AUTH_ERROR: "AUTH_ERROR",
  ACCESS_DENIED: "ACCESS_DENIED",
  CONNECTION_ERROR: "CONNECTION_ERROR",
  TIMEOUT: "TIMEOUT",
  QUERY_ERROR: "QUERY_ERROR",
  RATE_LIMIT: "RATE_LIMIT"
});

export class ProviderError extends Error {
  constructor(
    code,
    message,
    {
      source = null,
      stationType = null,
      retryable = false
    } = {}
  ) {
    super(message);

    this.name = "ProviderError";
    this.code = code;
    this.source = source;
    this.stationType = stationType;
    this.retryable = retryable;
  }
}

export function mapSupabaseError(
  error,
  {
    stationType,
    status = null,
    timedOut = false
  } = {}
) {
  const options = {
    source: "supabase",
    stationType
  };

  if (
    timedOut ||
    error?.name === "TimeoutError" ||
    status === 408 ||
    status === 504 ||
    error?.code === "57014"
  ) {
    return new ProviderError(
      PROVIDER_ERROR_CODES.TIMEOUT,
      "La consulta excedió el tiempo máximo de espera.",
      {
        ...options,
        retryable: true
      }
    );
  }

  if (
    status === 401 ||
    error?.code === "PGRST301" ||
    error?.code === "PGRST302"
  ) {
    return new ProviderError(
      PROVIDER_ERROR_CODES.AUTH_ERROR,
      "Las credenciales de Supabase fueron rechazadas.",
      options
    );
  }

  if (
    status === 403 ||
    error?.code === "42501"
  ) {
    return new ProviderError(
      PROVIDER_ERROR_CODES.ACCESS_DENIED,
      "No existen permisos suficientes para consultar las mediciones.",
      options
    );
  }

  if (status === 429) {
    return new ProviderError(
      PROVIDER_ERROR_CODES.RATE_LIMIT,
      "Se alcanzó el límite de solicitudes de la fuente de datos.",
      {
        ...options,
        retryable: true
      }
    );
  }

  if (
    status === 0 ||
    status === 502 ||
    status === 503 ||
    error instanceof TypeError
  ) {
    return new ProviderError(
      PROVIDER_ERROR_CODES.CONNECTION_ERROR,
      "No fue posible establecer comunicación con Supabase.",
      {
        ...options,
        retryable: true
      }
    );
  }

  return new ProviderError(
    PROVIDER_ERROR_CODES.QUERY_ERROR,
    "No fue posible ejecutar la consulta en Supabase.",
    {
      ...options,
      retryable: Number.isInteger(status) &&
        status >= 500 &&
        status < 600
    }
  );
}