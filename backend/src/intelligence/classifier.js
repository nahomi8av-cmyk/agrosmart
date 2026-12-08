import { getReference } from "./knowledge/thresholds.js";

// =============================================
// ESTADOS DE CLASIFICACIÓN
// =============================================

export const AssessmentStatus = Object.freeze({
  NORMAL: "normal",
  WARNING: "warning",
  CRITICAL: "critical",
  NO_DATA: "no_data",
  STALE: "stale",
  INVALID: "invalid",
  NO_REFERENCE: "no_reference"
});

// =============================================
// VARIABLES MONITOREADAS
// =============================================

export const stationVariables = Object.freeze({
  soil: Object.freeze([
    "soilTemperature",
    "soilMoisture",
    "ph",
    "electricalConductivity",
    "nitrogen",
    "phosphorus",
    "potassium"
  ]),

  weather: Object.freeze([
    "airTemperature",
    "airHumidity",
    "windSpeed",
    "windDirection",
    "rainfall",
    "luminosity"
  ])
});

const variableNames = Object.freeze({
  soilTemperature: "La temperatura del suelo",
  soilMoisture: "La humedad del suelo",
  ph: "El pH del suelo",
  electricalConductivity: "La conductividad eléctrica",
  nitrogen: "El nivel de nitrógeno",
  phosphorus: "El nivel de fósforo",
  potassium: "El nivel de potasio",

  airTemperature: "La temperatura ambiental",
  airHumidity: "La humedad ambiental",
  windSpeed: "La velocidad del viento",
  windDirection: "La dirección del viento",
  rainfall: "La precipitación",
  luminosity: "La luminosidad"
});

const variableUnits = Object.freeze({
  soilTemperature: "°C",
  soilMoisture: "%",
  ph: null,
  electricalConductivity: "dS/m",
  nitrogen: "mg/kg",
  phosphorus: "mg/kg",
  potassium: "mg/kg",

  airTemperature: "°C",
  airHumidity: "%",
  windSpeed: "km/h",
  windDirection: "°",
  rainfall: "mm",
  luminosity: "lx"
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

function validateEvaluationOptions(
  stationType,
  evaluatedAt,
  maxAgeSeconds
) {
  if (!Object.hasOwn(stationVariables, stationType)) {
    throw new Error(
      `Tipo de estación no válido: ${stationType}`
    );
  }

  if (parseTimestamp(evaluatedAt) === null) {
    throw new Error(
      "La fecha de evaluación no es válida."
    );
  }

  if (
    !Number.isSafeInteger(maxAgeSeconds) ||
    maxAgeSeconds < 0
  ) {
    throw new Error(
      "La antigüedad máxima no es válida."
    );
  }
}

function isPhysicallyAdmissible(variable, value, unit) {
  if (!Number.isFinite(value)) {
    return false;
  }

  // Los límites físicos siguientes se aplican
  // únicamente en las unidades esperadas.
  if (unit !== variableUnits[variable]) {
    return true;
  }

  switch (variable) {
    case "soilMoisture":
    case "airHumidity":
      return value >= 0 && value <= 100;

    case "ph":
      return value >= 0 && value <= 14;

    case "windDirection":
      return value >= 0 && value < 360;

    case "electricalConductivity":
    case "nitrogen":
    case "phosphorus":
    case "potassium":
    case "windSpeed":
    case "rainfall":
    case "luminosity":
      return value >= 0;

    case "soilTemperature":
    case "airTemperature":
      return value >= -273.15;

    default:
      return true;
  }
}

function summarizeReference(reference) {
  if (!reference) {
    return null;
  }

  return {
    min: reference.min,
    max: reference.max,
    unit: reference.unit,
    isDemo: reference.isDemo
  };
}

// =============================================
// CLASIFICACIÓN NUMÉRICA
// =============================================

export function classifyValue(value, reference) {
  if (!Number.isFinite(value)) {
    return AssessmentStatus.INVALID;
  }

  if (!reference) {
    return AssessmentStatus.NO_REFERENCE;
  }

  const {
    min,
    max,
    criticalMin,
    criticalMax
  } = reference;

  // Evaluar primero los límites críticos.
  const belowCritical =
    Number.isFinite(criticalMin) &&
    value <= criticalMin;

  const aboveCritical =
    Number.isFinite(criticalMax) &&
    value >= criticalMax;

  if (belowCritical || aboveCritical) {
    return AssessmentStatus.CRITICAL;
  }

  // Los límites normales son inclusivos.
  if (value < min || value > max) {
    return AssessmentStatus.WARNING;
  }

  return AssessmentStatus.NORMAL;
}

// =============================================
// GENERACIÓN DE MENSAJES
// =============================================

function createMessage(variable, status, value, reference) {
  const name = variableNames[variable];

  const referenceLabel = reference?.isDemo
  ? " de demostración"
  : reference?.referenceType === "general_guidance"
    ? " orientativo de cultivo de la cebolla"
    : "";

  switch (status) {
    case AssessmentStatus.NORMAL:
      return `${name} está dentro del rango de referencia${referenceLabel}.`;

    case AssessmentStatus.WARNING:
      if (value < reference.min) {
        return `${name} está por debajo del rango de referencia${referenceLabel}.`;
      }

      return `${name} está por encima del rango de referencia${referenceLabel}.`;

    case AssessmentStatus.CRITICAL:
      if (
        Number.isFinite(reference.criticalMin) &&
        value <= reference.criticalMin
      ) {
        return `${name} alcanzó o descendió por debajo del límite crítico inferior${referenceLabel}.`;
      }

      return `${name} alcanzó o superó el límite crítico superior${referenceLabel}.`;

    case AssessmentStatus.NO_DATA:
      return `No se dispone de una medición para ${name.toLowerCase().replace(/^(la|el) /, "")}.`;

    case AssessmentStatus.STALE:
      return `${name} corresponde a una medición desactualizada.`;

    case AssessmentStatus.INVALID:
      return `${name} no puede evaluarse debido a problemas de calidad o consistencia de la medición.`;

    case AssessmentStatus.NO_REFERENCE:
      return `${name} no cuenta con una referencia agronómica aplicable.`;

    default:
      throw new Error(
        `Estado de clasificación no válido: ${status}`
      );
  }
}

// =============================================
// CLASIFICACIÓN DE UNA MEDICIÓN
// =============================================

export function classifyMeasurement({
  reading,
  stationType,
  variable,
  evaluatedAt,
  maxAgeSeconds,
  plantConfig
}) {
  validateEvaluationOptions(
    stationType,
    evaluatedAt,
    maxAgeSeconds
  );

  if (!stationVariables[stationType].includes(variable)) {
    throw new Error(
      `Variable no válida para la estación ${stationType}: ${variable}`
    );
  }

  const rawValue =
    reading?.measurements?.[variable];

  const quality =
    reading?.quality?.[variable];

  const unit = reading?.units &&
    Object.hasOwn(reading.units, variable)
      ? reading.units[variable]
      : null;

  const measuredAt =
    parseTimestamp(reading?.measuredAt) !== null
      ? reading.measuredAt
      : null;

  // Construcción uniforme del resultado.
  function assessment(
    status,
    reference = null,
    value = null
  ) {
    return {
      variable,
      stationType,
      value,
      unit,
      status,
      measuredAt,
      reference: summarizeReference(reference),
      message: createMessage(
        variable,
        status,
        value,
        reference
      )
    };
  }

  // 1. No existe un registro de la estación.
  if (reading === null || reading === undefined) {
    return assessment(AssessmentStatus.NO_DATA);
  }

  // 2. Verificar la consistencia del registro.
  if (
    reading.stationType !== stationType ||
    !["mock", "supabase"].includes(reading.source)
  ) {
    return assessment(AssessmentStatus.INVALID);
  }

  // 3. Una medición inválida tiene prioridad
  // sobre una medición ausente.
  if (quality === "invalid") {
    return assessment(AssessmentStatus.INVALID);
  }

  // 4. Verificar si la medición está disponible.
  if (
    quality === "missing" ||
    rawValue === null ||
    rawValue === undefined
  ) {
    return assessment(AssessmentStatus.NO_DATA);
  }

  // 5. Verificar calidad y consistencia numérica.
  if (
    quality !== "valid" ||
    !isPhysicallyAdmissible(variable, rawValue, unit)
  ) {
    return assessment(AssessmentStatus.INVALID);
  }

  // 6. Validar la fecha de medición.
  const measuredAtMs = parseTimestamp(measuredAt);
  const evaluatedAtMs = parseTimestamp(evaluatedAt);

  if (
    measuredAtMs === null ||
    measuredAtMs > evaluatedAtMs
  ) {
    return assessment(AssessmentStatus.INVALID);
  }

  // 7. Verificar la antigüedad.
  const ageSeconds =
    (evaluatedAtMs - measuredAtMs) / 1000;

  if (ageSeconds > maxAgeSeconds) {
    return assessment(
      AssessmentStatus.STALE,
      null,
      rawValue
    );
  }

  // 8. Consultar la base de conocimiento.
  const hasUnit =
    reading.units &&
    Object.hasOwn(reading.units, variable);

  const reference = hasUnit
    ? getReference({
        stationType,
        variable,
        unit,
        dataSource: reading.source,
        plantConfig
      })
    : null;

  if (!reference) {
    return assessment(
      AssessmentStatus.NO_REFERENCE,
      null,
      rawValue
    );
  }

  // 9. Clasificar utilizando la referencia.
  const status = classifyValue(
    rawValue,
    reference
  );

  return assessment(
    status,
    reference,
    rawValue
  );
}

// =============================================
// CLASIFICACIÓN DE UNA ESTACIÓN COMPLETA
// =============================================

export function classifyStation({
  reading,
  stationType,
  evaluatedAt,
  maxAgeSeconds,
  plantConfig
}) {
  validateEvaluationOptions(
    stationType,
    evaluatedAt,
    maxAgeSeconds
  );

  return stationVariables[stationType].map(
    (variable) =>
      classifyMeasurement({
        reading,
        stationType,
        variable,
        evaluatedAt,
        maxAgeSeconds,
        plantConfig
      })
  );
}