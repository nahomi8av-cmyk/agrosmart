import {
  normalizeWeatherReading
} from "../normalizers/weather.normalizer.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "./providers/provider.error.js";

import {
  getNormalizedHistoryPage
} from "./history.repository.helpers.js";

const STATION_TYPE = "weather";

// ========================================
// CREACIÓN DEL REPOSITORIO
// ========================================

export function createWeatherRepository({
  provider
} = {}) {
  // Validar el proveedor recibido.
  if (
    !provider ||
    typeof provider.getLatest !== "function" ||
    typeof provider.getHistory !== "function" ||
    !["mock", "supabase"].includes(provider.source)
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "El proveedor de datos del repositorio meteorológico no es válido.",
      {
        stationType: STATION_TYPE
      }
    );
  }

  const source = provider.source;

  // ========================================
  // ÚLTIMA MEDICIÓN
  // ========================================

  async function getLatest() {
    const record = await provider.getLatest(
      STATION_TYPE
    );

    // La ausencia de registros no es un error.
    if (record === null) {
      return null;
    }

    return normalizeWeatherReading(
      record,
      source
    );
  }

  // ========================================
  // HISTORIAL DE MEDICIONES
  // ========================================

  async function getHistory({
    from,
    to,
    limit
  } = {}) {
    const records = await provider.getHistory(
      STATION_TYPE,
      {
        from,
        to,
        limit
      }
    );

    if (!Array.isArray(records)) {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.INVALID_DATA,
        "El historial meteorológico debe contener un arreglo de registros.",
        {
          source,
          stationType: STATION_TYPE
        }
      );
    }

    return records.map((record) =>
      normalizeWeatherReading(
        record,
        source
      )
    );
  }

  // ========================================
// HISTORIAL PAGINADO
// ========================================

async function getHistoryPage({
  from,
  to,
  limit
} = {}) {
  return getNormalizedHistoryPage({
    provider,

    stationType: STATION_TYPE,

    normalizeReading: normalizeWeatherReading,

    query: {
      from,
      to,
      limit
    }
  });
}

  // ========================================
  // INTERFAZ PÚBLICA
  // ========================================

  return Object.freeze({
  source,
  getLatest,
  getHistory,
  getHistoryPage
});
}