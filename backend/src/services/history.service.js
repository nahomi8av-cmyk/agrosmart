import {
  HISTORY_CONFIG
} from "../config/history.config.js";

import {
  STATIONS_CONFIG
} from "../config/stations.config.js";

import {
  isValidDate
} from "../utils/dates.js";

import {
  validateHistoryParameters
} from "../utils/validators.js";

import {
  calculateStatistics
} from "./statistics.service.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

// ========================================
// CREACIÓN DEL SERVICIO HISTÓRICO
// ========================================

export function createHistoryService({
  stationType,
  repository,
  nowFn = () => new Date()
} = {}) {
  // ========================================
  // VALIDAR TIPO DE ESTACIÓN
  // ========================================

  if (
    typeof stationType !== "string" ||
    !Object.hasOwn(
      STATIONS_CONFIG,
      stationType
    )
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "El tipo de estación del servicio histórico no es válido."
    );
  }

  const source =
    repository?.source ?? null;

  const errorOptions = {
    source,
    stationType
  };

  // ========================================
  // VALIDAR REPOSITORIO
  // ========================================

  if (
    !repository ||
    typeof repository.getHistoryPage !== "function" ||
    !["mock", "supabase"].includes(source)
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "El repositorio del servicio histórico no es válido.",
      errorOptions
    );
  }

  // ========================================
  // VALIDAR FUNCIÓN TEMPORAL
  // ========================================

  if (typeof nowFn !== "function") {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "La función de referencia temporal del servicio histórico no es válida.",
      errorOptions
    );
  }

  // ========================================
  // OBTENER FECHA DE REFERENCIA
  // ========================================

  function getCurrentDate() {
    const now = nowFn();

    if (!isValidDate(now)) {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
        "La fecha de referencia del servicio histórico no es válida.",
        errorOptions
      );
    }

    return now;
  }

  // ========================================
  // CONSULTAR HISTORIAL
  // ========================================

  async function getHistory(query = {}) {
    // 1. Obtener el momento de la solicitud.
    const requestedAt = getCurrentDate();

    // 2. Validar los parámetros y resolver
    //    las fechas del periodo solicitado.
    const {
      period,
      from,
      to,
      limit
    } = validateHistoryParameters(
      query,

      {
        now: requestedAt
      }
    );

    // 3. Recuperar registros normalizados.
    const result =
      await repository.getHistoryPage({
        from,
        to,
        limit
      });

    // 4. Validar la respuesta del repositorio.
    if (
      !result ||
      typeof result !== "object" ||
      Array.isArray(result) ||
      !Array.isArray(result.records) ||
      typeof result.truncated !== "boolean" ||
      result.records.length > limit ||
      (
        result.truncated &&
        result.records.length !== limit
      )
    ) {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.INVALID_DATA,
        "La respuesta del repositorio histórico no es válida.",
        errorOptions
      );
    }

    const {
      records,
      truncated
    } = result;

    // 5. Verificar la estación y fuente
    //    correspondientes a los registros.
    const stationId =
      STATIONS_CONFIG[stationType].stationId;

    for (const record of records) {
      if (
        !record ||
        typeof record !== "object" ||
        record.stationType !== stationType ||
        record.stationId !== stationId ||
        record.source !== source
      ) {
        throw new ProviderError(
          PROVIDER_ERROR_CODES.INVALID_DATA,
          "El historial contiene registros de una estación o fuente incorrecta.",
          errorOptions
        );
      }
    }

    // 6. Calcular estadísticas exclusivamente
    //    sobre los registros devueltos.
    const statistics =
      calculateStatistics({
        stationType,
        records
      });

    // 7. Obtener la fecha de generación
    //    después de completar el procesamiento.
    const generatedAt =
      getCurrentDate().toISOString();

    // 8. Construir el resultado histórico.
    return {
      data: {
        stationType,
        records,
        statistics
      },

      meta: {
        source,
        generatedAt,

        period,
        from,
        to,
        limit,

        returnedCount: records.length,

        truncated,

        statisticsScope:
          HISTORY_CONFIG.statisticsScope
      }
    };
  }

  // ========================================
  // INTERFAZ PÚBLICA
  // ========================================

  return Object.freeze({
    source,
    stationType,
    getHistory
  });
}