import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "./providers/provider.error.js";

import {
  validateHistoryQuery
} from "./providers/provider.helpers.js";

import {
  isObject
} from "../normalizers/measurement.helpers.js";

// ========================================
// NORMALIZACIÓN DE HISTORIAL PAGINADO
// ========================================

export async function getNormalizedHistoryPage({
  provider,
  stationType,
  normalizeReading,
  query
}) {
  const source = provider.source;

  const errorOptions = {
    source,
    stationType
  };

  // Verificar que el proveedor implemente
  // la nueva operación histórica.
  if (
    typeof provider.getHistoryPage !== "function"
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "El proveedor no admite consultas históricas paginadas.",
      errorOptions
    );
  }

  // ========================================
  // VALIDAR CONSULTA
  // ========================================

  const {
    from,
    to,
    limit
  } = validateHistoryQuery(
    query,
    errorOptions
  );

  // ========================================
  // CONSULTAR PROVEEDOR
  // ========================================

  const result = await provider.getHistoryPage(
    stationType,

    {
      from,
      to,
      limit
    }
  );

  // ========================================
  // VALIDAR ESTRUCTURA DE RESPUESTA
  // ========================================

  if (
    !isObject(result) ||
    !Array.isArray(result.records) ||
    typeof result.truncated !== "boolean"
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_DATA,
      "La respuesta del historial paginado no es válida.",
      errorOptions
    );
  }

  if (result.records.length > limit) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_DATA,
      "El historial supera el límite de registros solicitado.",
      errorOptions
    );
  }

  if (
    result.truncated &&
    result.records.length !== limit
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_DATA,
      "El indicador de truncamiento no es consistente con los registros recuperados.",
      errorOptions
    );
  }

  // ========================================
  // NORMALIZAR Y VALIDAR REGISTROS
  // ========================================

  const identifiers = new Set();

  const fromTimestamp = Date.parse(from);
  const toTimestamp = Date.parse(to);

  let previousTimestamp = null;

  const records = result.records.map(
    (record) => {
      const reading = normalizeReading(
        record,
        source
      );

      // Identificar registros duplicados.
      if (identifiers.has(reading.id)) {
        throw new ProviderError(
          PROVIDER_ERROR_CODES.INVALID_DATA,
          "El historial contiene identificadores duplicados.",
          errorOptions
        );
      }

      identifiers.add(reading.id);

      // Verificar pertenencia al periodo.
      const timestamp = Date.parse(
        reading.measuredAt
      );

      if (
        !Number.isFinite(timestamp) ||
        timestamp < fromTimestamp ||
        timestamp >= toTimestamp
      ) {
        throw new ProviderError(
          PROVIDER_ERROR_CODES.INVALID_DATA,
          "El historial contiene una medición fuera del periodo solicitado.",
          errorOptions
        );
      }

      // Verificar orden cronológico.
      if (
        previousTimestamp !== null &&
        timestamp < previousTimestamp
      ) {
        throw new ProviderError(
          PROVIDER_ERROR_CODES.INVALID_DATA,
          "Los registros históricos no están ordenados cronológicamente.",
          errorOptions
        );
      }

      previousTimestamp = timestamp;

      return reading;
    }
  );

  // ========================================
  // RESULTADO NORMALIZADO
  // ========================================

  return {
    records,
    truncated: result.truncated
  };
}