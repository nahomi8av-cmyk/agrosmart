import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "./provider.error.js";
import {
  HISTORY_CONFIG
} from "../../config/history.config.js";

export const STATION_TYPES = Object.freeze([
  "soil",
  "weather"
]);

export const MAX_HISTORY_LIMIT =
  HISTORY_CONFIG.maxLimit;

export function validateStationType(
  stationType,
  source
) {
  if (!STATION_TYPES.includes(stationType)) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_STATION,
      "La estación solicitada no es válida.",
      { source }
    );
  }

  return stationType;
}

function parseTimestamp(value) {
  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return NaN;
  }

  return Date.parse(value);
}

export function validateHistoryQuery(
  query,
  {
    source,
    stationType
  } = {}
) {
  const { from, to, limit } = query ?? {};

  const fromTimestamp = parseTimestamp(from);
  const toTimestamp = parseTimestamp(to);

  const options = {
    source,
    stationType
  };

  if (
    !Number.isFinite(fromTimestamp) ||
    !Number.isFinite(toTimestamp)
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_QUERY,
      "Las fechas del historial no son válidas.",
      options
    );
  }

  if (fromTimestamp >= toTimestamp) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_QUERY,
      "La fecha inicial debe ser anterior a la fecha final.",
      options
    );
  }

  if (
  !Number.isSafeInteger(limit) ||
  limit < HISTORY_CONFIG.minLimit ||
  limit > MAX_HISTORY_LIMIT
) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_QUERY,
      `El límite debe ser un entero entre 1 y ${MAX_HISTORY_LIMIT}.`,
      options
    );
  }

  return {
    from: new Date(fromTimestamp).toISOString(),
    to: new Date(toTimestamp).toISOString(),
    limit
  };
}