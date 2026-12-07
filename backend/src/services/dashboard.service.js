import {
  STATIONS_CONFIG
} from "../config/stations.config.js";

import {
  STATION_AVAILABILITY,
  buildStationAvailability
} from "../utils/station-availability.js";

import {
  isValidDate,
  isValidIsoTimestamp
} from "../utils/dates.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const ALLOWED_SOURCES = Object.freeze([
  "mock",
  "supabase"
]);

const ALLOWED_STATUSES = Object.freeze(
  Object.values(STATION_AVAILABILITY)
);

// ========================================
// FUNCIONES AUXILIARES
// ========================================

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function isPositiveInteger(value) {
  return (
    Number.isSafeInteger(value) &&
    value > 0
  );
}

// ========================================
// VALIDACIÓN DE CONFIGURACIÓN
// ========================================

function validateConfiguration({
  soilService,
  weatherService,
  analysisService,
  soilMaxAgeSeconds,
  weatherMaxAgeSeconds,
  nowFn
}) {
  if (
    !soilService ||
    typeof soilService.getLatestSnapshot !== "function"
  ) {
    throw new TypeError(
      "El servicio de suelo no es válido."
    );
  }

  if (
    !weatherService ||
    typeof weatherService.getLatestSnapshot !== "function"
  ) {
    throw new TypeError(
      "El servicio meteorológico no es válido."
    );
  }

  if (
    !analysisService ||
    typeof analysisService.analyze !== "function"
  ) {
    throw new TypeError(
      "El servicio de análisis no es válido."
    );
  }

  const services = [
    soilService,
    weatherService,
    analysisService
  ];

  for (const service of services) {
    if (
      !ALLOWED_SOURCES.includes(
        service.source
      )
    ) {
      throw new TypeError(
        "La fuente de datos de los servicios no es válida."
      );
    }
  }

  // No combinar información de distintas
  // fuentes de datos en el dashboard.
  if (
    soilService.source !==
      weatherService.source ||

    soilService.source !==
      analysisService.source
  ) {
    throw new TypeError(
      "Los servicios del dashboard deben utilizar " +
      "la misma fuente de datos."
    );
  }

  if (!isPositiveInteger(soilMaxAgeSeconds)) {
    throw new TypeError(
      "La antigüedad máxima de suelo no es válida."
    );
  }

  if (!isPositiveInteger(weatherMaxAgeSeconds)) {
    throw new TypeError(
      "La antigüedad máxima meteorológica no es válida."
    );
  }

  if (typeof nowFn !== "function") {
    throw new TypeError(
      "El reloj del servicio del dashboard no es válido."
    );
  }
}

// ========================================
// VALIDACIÓN DE SNAPSHOTS RECIBIDOS
// ========================================

function validateSnapshot({
  snapshot,
  stationType,
  source,
  maxAgeSeconds
}) {
  const stationId =
    STATIONS_CONFIG[stationType].stationId;

  if (
    !isObject(snapshot) ||
    !Object.hasOwn(snapshot, "reading") ||
    !isObject(snapshot.availability)
  ) {
    throw new TypeError(
      `El snapshot de ${stationType} no es válido.`
    );
  }

  const {
    reading,
    availability
  } = snapshot;

  if (
    availability.stationId !== stationId ||
    availability.maxAgeSeconds !== maxAgeSeconds
  ) {
    throw new TypeError(
      `La configuración del snapshot de ${stationType} no coincide.`
    );
  }

  if (
    !ALLOWED_STATUSES.includes(
      availability.status
    )
  ) {
    throw new TypeError(
      `La disponibilidad de ${stationType} no es válida.`
    );
  }

  if (
    !isValidIsoTimestamp(
      availability.checkedAt
    )
  ) {
    throw new TypeError(
      `La fecha de verificación de ${stationType} no es válida.`
    );
  }

  const requiresReading =
    availability.status ===
      STATION_AVAILABILITY.AVAILABLE ||

    availability.status ===
      STATION_AVAILABILITY.STALE;

  if (!requiresReading) {
    if (
      reading !== null ||
      availability.lastMeasuredAt !== null ||
      availability.ageSeconds !== null
    ) {
      throw new TypeError(
        `El estado de ${stationType} no coincide con sus mediciones.`
      );
    }

    return;
  }

  if (
    !isObject(reading) ||
    reading.stationId !== stationId ||
    reading.stationType !== stationType ||
    reading.source !== source
  ) {
    throw new TypeError(
      `La medición de ${stationType} no es válida.`
    );
  }

  if (
    !isValidIsoTimestamp(
      reading.measuredAt
    )
  ) {
    throw new TypeError(
      `La fecha de medición de ${stationType} no es válida.`
    );
  }

  // Verificar que el estado original
  // corresponda realmente a la medición.
  const expectedAvailability =
    buildStationAvailability({
      stationId,
      reading,

      checkedAt: new Date(
        availability.checkedAt
      ),

      maxAgeSeconds
    });

  for (const property of [
    "status",
    "lastMeasuredAt",
    "ageSeconds"
  ]) {
    if (
      availability[property] !==
      expectedAvailability[property]
    ) {
      throw new TypeError(
        `La disponibilidad de ${stationType} es inconsistente.`
      );
    }
  }
}

// ========================================
// ACTUALIZACIÓN DE DISPONIBILIDAD
// ========================================

function synchronizeSnapshot({
  snapshot,
  stationType,
  checkedAt,
  maxAgeSeconds
}) {
  const stationId =
    STATIONS_CONFIG[stationType].stationId;

  // La referencia común no puede ser
  // anterior a la consulta original.
  if (
    checkedAt.getTime() <
    Date.parse(
      snapshot.availability.checkedAt
    )
  ) {
    throw new RangeError(
      `La referencia temporal de ${stationType} no es válida.`
    );
  }

  return {
    // Conservar exactamente la misma medición.
    reading: snapshot.reading,

    // Recalcular únicamente la disponibilidad
    // utilizando una referencia temporal común.
    availability: buildStationAvailability({
      stationId,
      reading: snapshot.reading,
      checkedAt,
      maxAgeSeconds,

      hasError:
        snapshot.availability.status ===
        STATION_AVAILABILITY.ERROR
    })
  };
}

// ========================================
// SERVICIO DEL DASHBOARD
// ========================================

export function createDashboardService({
  soilService,
  weatherService,
  analysisService,

  soilMaxAgeSeconds = 600,
  weatherMaxAgeSeconds = 600,

  nowFn = () => new Date()
} = {}) {
  validateConfiguration({
    soilService,
    weatherService,
    analysisService,
    soilMaxAgeSeconds,
    weatherMaxAgeSeconds,
    nowFn
  });

  const source = soilService.source;

  // ========================================
  // REFERENCIA TEMPORAL
  // ========================================

  function getCurrentDate() {
    const currentDate = nowFn();

    if (!isValidDate(currentDate)) {
      throw new TypeError(
        "La referencia temporal del dashboard no es válida."
      );
    }

    return currentDate;
  }

  // ========================================
  // CONSULTAR EL DASHBOARD
  // ========================================

  async function getDashboard() {
    // Recuperar ambas estaciones
    // de manera concurrente.
    const [
      soilSnapshot,
      weatherSnapshot
    ] = await Promise.all([
      soilService.getLatestSnapshot(),
      weatherService.getLatestSnapshot()
    ]);

    // ========================================
    // VALIDAR RESULTADOS
    // ========================================

    validateSnapshot({
      snapshot: soilSnapshot,
      stationType: "soil",
      source,
      maxAgeSeconds: soilMaxAgeSeconds
    });

    validateSnapshot({
      snapshot: weatherSnapshot,
      stationType: "weather",
      source,
      maxAgeSeconds: weatherMaxAgeSeconds
    });

    // ========================================
    // FALLO DE AMBAS ESTACIONES
    // ========================================

    const bothStationsFailed =
      soilSnapshot.availability.status ===
        STATION_AVAILABILITY.ERROR &&

      weatherSnapshot.availability.status ===
        STATION_AVAILABILITY.ERROR;

    if (bothStationsFailed) {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.CONNECTION_ERROR,
        "No fue posible obtener información de ambas estaciones.",

        {
          source
        }
      );
    }

    // ========================================
    // SINCRONIZACIÓN TEMPORAL
    // ========================================

    const evaluatedAt = getCurrentDate();

    const soil = synchronizeSnapshot({
      snapshot: soilSnapshot,
      stationType: "soil",
      checkedAt: evaluatedAt,
      maxAgeSeconds: soilMaxAgeSeconds
    });

    const weather = synchronizeSnapshot({
      snapshot: weatherSnapshot,
      stationType: "weather",
      checkedAt: evaluatedAt,
      maxAgeSeconds: weatherMaxAgeSeconds
    });

    // ========================================
    // ANÁLISIS INTELIGENTE
    // ========================================

    const analysis = analysisService.analyze({
      soil,
      weather,

      evaluatedAt:
        evaluatedAt.toISOString()
    });

    // ========================================
    // FECHA DE GENERACIÓN
    // ========================================

    const generatedAt = getCurrentDate();

    if (
      generatedAt.getTime() <
      evaluatedAt.getTime()
    ) {
      throw new RangeError(
        "La fecha de generación del dashboard no es válida."
      );
    }

    // ========================================
    // RESPUESTA CONSOLIDADA
    // ========================================

    return {
      data: {
        soil,
        weather,
        analysis
      },

      meta: {
        source,

        generatedAt:
          generatedAt.toISOString()
      }
    };
  }

  // ========================================
  // INTERFAZ PÚBLICA
  // ========================================

  return Object.freeze({
    source,
    getDashboard
  });
}