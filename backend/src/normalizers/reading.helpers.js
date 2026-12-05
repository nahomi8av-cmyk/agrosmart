import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

export function createReadingError(
  source,
  stationType,
  message
) {
  return new ProviderError(
    PROVIDER_ERROR_CODES.INVALID_DATA,
    message,
    {
      source,
      stationType
    }
  );
}

// ========================================
// IDENTIFICADORES
// ========================================

export function isValidReadingId(value) {
  return typeof value === "string" &&
    value.trim().length > 0;
}

export function isValidDatabaseId(value) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) &&
      value > 0;
  }

  if (typeof value === "string") {
    return /^[1-9]\d*$/.test(value);
  }

  return false;
}

// ========================================
// NORMALIZACIÓN DE FECHAS
// ========================================

export function normalizeReadingTimestamp(
  value,
  {
    source,
    stationType,
    fieldName,
    nullable = false
  }
) {
  if (nullable && value === null) {
    return null;
  }

  if (
    typeof value !== "string" ||
    !value.trim() ||
    !/(Z|[+-]\d{2}:\d{2})$/i.test(value) ||
    !Number.isFinite(Date.parse(value))
  ) {
    throw createReadingError(
      source,
      stationType,
      `La fecha ${fieldName} del registro no es válida.`
    );
  }

  return new Date(value).toISOString();
}