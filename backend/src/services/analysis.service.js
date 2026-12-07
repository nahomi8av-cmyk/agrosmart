import {
  analyzeMeasurements
} from "../intelligence/engine.js";

import {
  getPlantConfig
} from "../config/plant.config.js";

import {
  STATIONS_CONFIG
} from "../config/stations.config.js";

import {
  STATION_AVAILABILITY
} from "../utils/station-availability.js";

import {
  isValidDate,
  isValidIsoTimestamp,
  normalizeIsoTimestamp
} from "../utils/dates.js";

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
  source,
  soilMaxAgeSeconds,
  weatherMaxAgeSeconds,
  maxStationTimeSkewSeconds,
  nowFn,
  analyzer
}) {
  if (!ALLOWED_SOURCES.includes(source)) {
    throw new TypeError(
      "La fuente de datos del servicio de análisis no es válida."
    );
  }

  const temporalParameters = {
    soilMaxAgeSeconds,
    weatherMaxAgeSeconds,
    maxStationTimeSkewSeconds
  };

  for (const [
    parameter,
    value
  ] of Object.entries(temporalParameters)) {
    if (!isPositiveInteger(value)) {
      throw new TypeError(
        `El parámetro ${parameter} no es válido.`
      );
    }
  }

  if (typeof nowFn !== "function") {
    throw new TypeError(
      "El reloj del servicio de análisis no es válido."
    );
  }

  if (typeof analyzer !== "function") {
    throw new TypeError(
      "El motor inteligente no es válido."
    );
  }
}

// ========================================
// VALIDACIÓN DE SNAPSHOTS
// ========================================

function validateSnapshot({
  snapshot,
  stationType,
  source,
  maxAgeSeconds
}) {
  const stationId =
    STATIONS_CONFIG[stationType].stationId;

  if (!isObject(snapshot)) {
    throw new TypeError(
      `El snapshot de ${stationType} no es válido.`
    );
  }

  if (
    !Object.hasOwn(snapshot, "reading") ||
    !Object.hasOwn(snapshot, "availability")
  ) {
    throw new TypeError(
      `El snapshot de ${stationType} está incompleto.`
    );
  }

  const {
    reading,
    availability
  } = snapshot;

  if (!isObject(availability)) {
    throw new TypeError(
      `La disponibilidad de ${stationType} no es válida.`
    );
  }

  if (availability.stationId !== stationId) {
    throw new TypeError(
      `El identificador de disponibilidad de ${stationType} no es válido.`
    );
  }

  if (
    !ALLOWED_STATUSES.includes(
      availability.status
    )
  ) {
    throw new TypeError(
      `El estado de disponibilidad de ${stationType} no es válido.`
    );
  }

  if (
    availability.maxAgeSeconds !==
    maxAgeSeconds
  ) {
    throw new TypeError(
      `La configuración de antigüedad de ${stationType} no coincide.`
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

  // ========================================
  // ESTACIONES SIN MEDICIONES
  // ========================================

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

  // ========================================
  // ESTACIONES CON MEDICIONES
  // ========================================

  if (!isObject(reading)) {
    throw new TypeError(
      `La medición de ${stationType} no es válida.`
    );
  }

  if (
    reading.stationType !== stationType ||
    reading.stationId !== stationId
  ) {
    throw new TypeError(
      `La medición no pertenece a la estación ${stationType}.`
    );
  }

  if (reading.source !== source) {
    throw new TypeError(
      `La fuente de la medición de ${stationType} no coincide.`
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

  if (
    availability.lastMeasuredAt !==
    reading.measuredAt
  ) {
    throw new TypeError(
      `La disponibilidad de ${stationType} corresponde a otra medición.`
    );
  }

  if (
    !Number.isFinite(
      availability.ageSeconds
    ) ||
    availability.ageSeconds < 0
  ) {
    throw new TypeError(
      `La antigüedad de ${stationType} no es válida.`
    );
  }
}

// ========================================
// SERVICIO DE ANÁLISIS
// ========================================

export function createAnalysisService({
  source,
  soilMaxAgeSeconds = 600,
  weatherMaxAgeSeconds = 600,
  maxStationTimeSkewSeconds = 300,

  nowFn = () => new Date(),

  analyzer = analyzeMeasurements
} = {}) {
  validateConfiguration({
    source,
    soilMaxAgeSeconds,
    weatherMaxAgeSeconds,
    maxStationTimeSkewSeconds,
    nowFn,
    analyzer
  });

  // Obtener las referencias correspondientes
  // a la fuente de datos utilizada.
  const plantConfig =
    getPlantConfig(source);

  // ========================================
  // RESOLVER FECHA DE EVALUACIÓN
  // ========================================

  function resolveEvaluationDate(evaluatedAt) {
    if (evaluatedAt !== undefined) {
      return normalizeIsoTimestamp(
        evaluatedAt
      );
    }

    const currentDate = nowFn();

    if (!isValidDate(currentDate)) {
      throw new TypeError(
        "La fecha de evaluación no es válida."
      );
    }

    return currentDate.toISOString();
  }

  // ========================================
  // EJECUTAR ANÁLISIS
  // ========================================

  function analyze({
    soil,
    weather,
    evaluatedAt
  } = {}) {
    // Validar los snapshots recibidos
    // sin realizar nuevas consultas.
    validateSnapshot({
      snapshot: soil,
      stationType: "soil",
      source,
      maxAgeSeconds: soilMaxAgeSeconds
    });

    validateSnapshot({
      snapshot: weather,
      stationType: "weather",
      source,
      maxAgeSeconds: weatherMaxAgeSeconds
    });

    const analysisDate =
      resolveEvaluationDate(
        evaluatedAt
      );

    // El análisis no puede realizarse
    // antes de verificar las estaciones.
    const evaluationTimestamp =
      Date.parse(analysisDate);

    for (const snapshot of [
      soil,
      weather
    ]) {
      if (
        evaluationTimestamp <
        Date.parse(
          snapshot.availability.checkedAt
        )
      ) {
        throw new RangeError(
          "La evaluación no puede ser anterior " +
          "a la verificación de las estaciones."
        );
      }
    }

    // Ejecutar el motor utilizando exactamente
    // las mediciones recibidas.
    return analyzer({
      soil: soil.reading,

      weather: weather.reading,

      evaluatedAt: analysisDate,

      plantConfig,

      soilMaxAgeSeconds,
      weatherMaxAgeSeconds,
      maxStationTimeSkewSeconds,

      stationStatuses: {
        soil: soil.availability.status,
        weather: weather.availability.status
      }
    });
  }

  // ========================================
  // INTERFAZ PÚBLICA
  // ========================================

  return Object.freeze({
    source,
    analyze
  });
}