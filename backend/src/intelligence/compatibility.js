// Validación de compatibilidad entre las estaciones
// de monitoreo de suelo y meteorología.

// =============================================
// MOTIVOS DE INCOMPATIBILIDAD
// =============================================

export const CompatibilityReason = Object.freeze({
  SOIL_UNAVAILABLE: "soil_unavailable",
  WEATHER_UNAVAILABLE: "weather_unavailable",

  SOIL_INVALID_TIMESTAMP: "soil_invalid_timestamp",
  WEATHER_INVALID_TIMESTAMP: "weather_invalid_timestamp",

  SOIL_STALE: "soil_stale",
  WEATHER_STALE: "weather_stale",

  SPATIAL_INCOMPATIBLE: "spatial_incompatible",
  SOURCE_INCOMPATIBLE: "source_incompatible",

  TIME_SKEW_EXCEEDED: "time_skew_exceeded"
});

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function parseTimestamp(value) {
  if (typeof value !== "string") {
    return null;
  }

  const timestamp = Date.parse(value);

  return Number.isFinite(timestamp)
    ? timestamp
    : null;
}

function validateOptions({
  evaluatedAt,
  soilMaxAgeSeconds,
  weatherMaxAgeSeconds,
  maxStationTimeSkewSeconds
}) {
  if (parseTimestamp(evaluatedAt) === null) {
    throw new Error(
      "La fecha de evaluación no es válida."
    );
  }

  for (const [name, value] of [
    ["soilMaxAgeSeconds", soilMaxAgeSeconds],
    ["weatherMaxAgeSeconds", weatherMaxAgeSeconds],
    ["maxStationTimeSkewSeconds", maxStationTimeSkewSeconds]
  ]) {
    if (
      !Number.isSafeInteger(value) ||
      value < 0
    ) {
      throw new Error(
        `El parámetro ${name} no es válido.`
      );
    }
  }
}

// Evaluar disponibilidad y vigencia de un registro.
function inspectReading({
  reading,
  evaluatedAtMs,
  maxAgeSeconds
}) {
  const available =
    reading !== null &&
    reading !== undefined;

  if (!available) {
    return {
      available: false,
      timestampValid: false,
      timestamp: null,
      ageSeconds: null,
      fresh: false
    };
  }

  const timestamp = parseTimestamp(
    reading.measuredAt
  );

  if (
    timestamp === null ||
    timestamp > evaluatedAtMs
  ) {
    return {
      available: true,
      timestampValid: false,
      timestamp: null,
      ageSeconds: null,
      fresh: false
    };
  }

  const ageSeconds =
    (evaluatedAtMs - timestamp) / 1000;

  return {
    available: true,
    timestampValid: true,
    timestamp,
    ageSeconds,

    fresh: ageSeconds <= maxAgeSeconds
  };
}

// =============================================
// EVALUACIÓN DE COMPATIBILIDAD
// =============================================

export function evaluateStationCompatibility({
  soil = null,
  weather = null,
  evaluatedAt,
  plantConfig,
  soilMaxAgeSeconds = 600,
  weatherMaxAgeSeconds = 600,
  maxStationTimeSkewSeconds = 300
}) {
  validateOptions({
    evaluatedAt,
    soilMaxAgeSeconds,
    weatherMaxAgeSeconds,
    maxStationTimeSkewSeconds
  });

  const evaluatedAtMs = parseTimestamp(
    evaluatedAt
  );

  // ===========================================
  // 1. INSPECCIONAR AMBOS REGISTROS
  // ===========================================

  const soilInfo = inspectReading({
    reading: soil,
    evaluatedAtMs,
    maxAgeSeconds: soilMaxAgeSeconds
  });

  const weatherInfo = inspectReading({
    reading: weather,
    evaluatedAtMs,
    maxAgeSeconds: weatherMaxAgeSeconds
  });

  const reasons = [];

  // ===========================================
  // 2. VALIDAR DISPONIBILIDAD Y VIGENCIA
  // ===========================================

  if (!soilInfo.available) {
    reasons.push(
      CompatibilityReason.SOIL_UNAVAILABLE
    );
  } else if (!soilInfo.timestampValid) {
    reasons.push(
      CompatibilityReason.SOIL_INVALID_TIMESTAMP
    );
  } else if (!soilInfo.fresh) {
    reasons.push(
      CompatibilityReason.SOIL_STALE
    );
  }

  if (!weatherInfo.available) {
    reasons.push(
      CompatibilityReason.WEATHER_UNAVAILABLE
    );
  } else if (!weatherInfo.timestampValid) {
    reasons.push(
      CompatibilityReason.WEATHER_INVALID_TIMESTAMP
    );
  } else if (!weatherInfo.fresh) {
    reasons.push(
      CompatibilityReason.WEATHER_STALE
    );
  }

  // ===========================================
  // 3. VALIDAR COMPATIBILIDAD ESPACIAL
  // ===========================================

  const spatiallyCompatible =
    plantConfig?.stationCompatibility
      ?.spatiallyCompatible === true;

  if (!spatiallyCompatible) {
    reasons.push(
      CompatibilityReason.SPATIAL_INCOMPATIBLE
    );
  }

  // ===========================================
  // 4. VALIDAR FUENTES DE DATOS
  // ===========================================

  const allowedSources = [
    "mock",
    "supabase"
  ];

  const sourcesCompatible =
    soilInfo.available &&
    weatherInfo.available &&
    allowedSources.includes(soil?.source) &&
    allowedSources.includes(weather?.source) &&
    soil.source === weather.source;

  // No generar un motivo adicional de fuentes
  // incompatibles si falta alguna estación.
  if (
    soilInfo.available &&
    weatherInfo.available &&
    !sourcesCompatible
  ) {
    reasons.push(
      CompatibilityReason.SOURCE_INCOMPATIBLE
    );
  }

  // ===========================================
  // 5. CALCULAR DIFERENCIA TEMPORAL
  // ===========================================

  let timeSkewSeconds = null;

  if (
    soilInfo.timestampValid &&
    weatherInfo.timestampValid
  ) {
    timeSkewSeconds =
      Math.abs(
        soilInfo.timestamp -
        weatherInfo.timestamp
      ) / 1000;
  }

  const temporallyCompatible =
    timeSkewSeconds !== null &&
    timeSkewSeconds <= maxStationTimeSkewSeconds;

  // Registrar el desfase únicamente cuando
  // ambos registros contienen fechas válidas.
  if (
    timeSkewSeconds !== null &&
    !temporallyCompatible
  ) {
    reasons.push(
      CompatibilityReason.TIME_SKEW_EXCEEDED
    );
  }

  // ===========================================
  // 6. DETERMINAR COMPATIBILIDAD GENERAL
  // ===========================================

  const canCombine =
    soilInfo.available &&
    weatherInfo.available &&
    soilInfo.fresh &&
    weatherInfo.fresh &&
    spatiallyCompatible &&
    temporallyCompatible &&
    sourcesCompatible;

  return {
    spatiallyCompatible,
    temporallyCompatible,
    sourcesCompatible,

    soilAvailable: soilInfo.available,
    weatherAvailable: weatherInfo.available,

    soilFresh: soilInfo.fresh,
    weatherFresh: weatherInfo.fresh,

    timeSkewSeconds,

    maxTimeSkewSeconds:
      maxStationTimeSkewSeconds,

    canCombine,

    reasons
  };
}