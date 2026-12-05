import {
  STATIONS_CONFIG
} from "../config/stations.config.js";

import {
  buildStationAvailability
} from "../utils/station-availability.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

import {
  createHistoryService
} from "./history.service.js";

const STATION = STATIONS_CONFIG.soil;

// ========================================
// CREACIÓN DEL SERVICIO
// ========================================

export function createSoilService({
  repository,
  maxAgeSeconds = 600,
  nowFn = () => new Date()
} = {}) {
  // Validar el repositorio recibido.
  if (
    !repository ||
    typeof repository.getLatest !== "function" ||
    !["mock", "supabase"].includes(repository.source)
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "El repositorio del servicio de suelo no es válido.",
      {
        stationType: STATION.stationType
      }
    );
  }

  // Validar el límite de antigüedad.
  if (
    !Number.isSafeInteger(maxAgeSeconds) ||
    maxAgeSeconds < 1
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "La antigüedad máxima de suelo no es válida.",
      {
        source: repository.source,
        stationType: STATION.stationType
      }
    );
  }

  // Validar la función de referencia temporal.
  if (typeof nowFn !== "function") {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "La función de referencia temporal no es válida.",
      {
        source: repository.source,
        stationType: STATION.stationType
      }
    );
  }

  const source = repository.source;

  // ========================================
  // FECHA DE COMPROBACIÓN
  // ========================================

  function getCheckedAt() {
    const checkedAt = nowFn();

    if (
      !(checkedAt instanceof Date) ||
      !Number.isFinite(checkedAt.getTime())
    ) {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
        "La fecha de comprobación no es válida.",
        {
          source,
          stationType: STATION.stationType
        }
      );
    }

    return checkedAt;
  }

  // ========================================
  // SNAPSHOT CON ERROR
  // ========================================

  function createErrorSnapshot(checkedAt) {
    return {
      reading: null,

      availability: buildStationAvailability({
        stationId: STATION.stationId,
        checkedAt,
        maxAgeSeconds,
        hasError: true
      })
    };
  }

  // ========================================
  // ÚLTIMO SNAPSHOT DE SUELO
  // ========================================

  async function getLatestSnapshot() {
    let reading;

    // Consultar el repositorio.
    try {
      reading = await repository.getLatest();
    } catch (error) {
      if (
        error instanceof ProviderError &&
        error.code !== PROVIDER_ERROR_CODES.INVALID_CONFIGURATION
      ) {
        return createErrorSnapshot(
          getCheckedAt()
        );
      }

      throw error;
    }

    // Obtener la fecha después de finalizar
    // la consulta al repositorio.
    const checkedAt = getCheckedAt();

    // Construir el estado de disponibilidad.
    let availability;

    try {
      availability = buildStationAvailability({
        stationId: STATION.stationId,
        reading,
        checkedAt,
        maxAgeSeconds
      });
    } catch (error) {
      // Controlar registros con fechas o
      // identificadores incorrectos.
      if (
        error instanceof TypeError ||
        error instanceof RangeError
      ) {
        return createErrorSnapshot(
          checkedAt
        );
      }

      throw error;
    }

    return {
      reading,
      availability
    };
  }

  // ========================================
// CONSULTAS HISTÓRICAS
// ========================================

let historyService = null;

async function getHistory(query = {}) {
  if (historyService === null) {
    historyService = createHistoryService({
      stationType: STATION.stationType,
      repository,
      nowFn
    });
  }

  return historyService.getHistory(query);
}
  // ========================================
  // INTERFAZ PÚBLICA
  // ========================================

  return Object.freeze({
  source,
  getLatestSnapshot,
  getHistory
});
}