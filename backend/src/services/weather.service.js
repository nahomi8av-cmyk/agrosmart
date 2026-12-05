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

const STATION = STATIONS_CONFIG.weather;

// ========================================
// CREACIÓN DEL SERVICIO
// ========================================

export function createWeatherService({
  repository,
  maxAgeSeconds = 600,
  nowFn = () => new Date()
} = {}) {
  // Validar el repositorio.
  if (
    !repository ||
    typeof repository.getLatest !== "function" ||
    !["mock", "supabase"].includes(repository.source)
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "El repositorio meteorológico no es válido.",
      {
        stationType: STATION.stationType
      }
    );
  }

  const source = repository.source;

  // Validar el límite de antigüedad.
  if (
    !Number.isSafeInteger(maxAgeSeconds) ||
    maxAgeSeconds < 1
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "El límite de antigüedad meteorológica no es válido.",
      {
        source,
        stationType: STATION.stationType
      }
    );
  }

  // Validar la función de tiempo.
  if (typeof nowFn !== "function") {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "La función de tiempo del servicio meteorológico no es válida.",
      {
        source,
        stationType: STATION.stationType
      }
    );
  }

  // ========================================
  // FECHA DE VERIFICACIÓN
  // ========================================

  function getCheckedAt() {
    const checkedAt = nowFn();

    if (
      !(checkedAt instanceof Date) ||
      !Number.isFinite(checkedAt.getTime())
    ) {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
        "La fecha de verificación meteorológica no es válida.",
        {
          source,
          stationType: STATION.stationType
        }
      );
    }

    return checkedAt;
  }

  // ========================================
  // SNAPSHOT DE ERROR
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
  // ÚLTIMA MEDICIÓN Y DISPONIBILIDAD
  // ========================================

  async function getLatestSnapshot() {
    let reading;

    try {
      reading = await repository.getLatest();
    } catch (error) {
      // Convertir errores controlados del
      // proveedor en un estado de disponibilidad.
      if (
        error instanceof ProviderError &&
        error.code !==
          PROVIDER_ERROR_CODES.INVALID_CONFIGURATION
      ) {
        return createErrorSnapshot(
          getCheckedAt()
        );
      }

      // Propagar errores inesperados o
      // errores de configuración.
      throw error;
    }

    // Obtener la fecha después de consultar
    // el repositorio.
    const checkedAt = getCheckedAt();

    // El repositorio debe devolver una
    // lectura normalizada o null.
    if (reading === undefined) {
      return createErrorSnapshot(checkedAt);
    }

    let availability;

    try {
      availability = buildStationAvailability({
        stationId: STATION.stationId,
        reading,
        checkedAt,
        maxAgeSeconds
      });
    } catch (error) {
      // Controlar lecturas con fechas
      // incorrectas, futuras o estructuras
      // incompatibles.
      if (
        error instanceof TypeError ||
        error instanceof RangeError
      ) {
        return createErrorSnapshot(checkedAt);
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