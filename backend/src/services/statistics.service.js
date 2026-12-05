import {
  MEASUREMENTS_CONFIG,
  MEASUREMENT_QUALITY
} from "../config/measurements.config.js";

import {
  isObject,
  isValidMeasurement
} from "../normalizers/measurement.helpers.js";

// ========================================
// VALIDACIÓN DE REGISTROS
// ========================================

function validateInput(stationType, records) {
  if (
    typeof stationType !== "string" ||
    !Object.hasOwn(
      MEASUREMENTS_CONFIG,
      stationType
    )
  ) {
    throw new TypeError(
      "El tipo de estación no es válido."
    );
  }

  if (!Array.isArray(records)) {
    throw new TypeError(
      "Los registros históricos deben proporcionarse mediante un arreglo."
    );
  }

  for (const record of records) {
    if (
      !isObject(record) ||
      record.stationType !== stationType ||
      !isObject(record.measurements) ||
      !isObject(record.units) ||
      !isObject(record.quality)
    ) {
      throw new TypeError(
        "El historial contiene un registro normalizado incorrecto."
      );
    }
  }
}

// ========================================
// VALIDAR MEDICIÓN UTILIZABLE
// ========================================

function isUsableMeasurement(
  record,
  variable,
  config
) {
  // Comprobar que las propiedades existan.
  if (
    !Object.hasOwn(
      record.measurements,
      variable
    ) ||
    !Object.hasOwn(
      record.units,
      variable
    ) ||
    !Object.hasOwn(
      record.quality,
      variable
    )
  ) {
    return false;
  }

  // Comprobar la calidad original.
  if (
    record.quality[variable] !==
    MEASUREMENT_QUALITY.VALID
  ) {
    return false;
  }

  // Comprobar compatibilidad de unidades.
  if (
    record.units[variable] !==
    config.unit
  ) {
    return false;
  }

  // Comprobar valor y límites técnicos.
  return isValidMeasurement(
    record.measurements[variable],
    config
  );
}

// ========================================
// CALCULAR PROMEDIO
// ========================================

function calculateAverage(values) {
  if (values.length === 0) {
    return null;
  }

  // Escalar los valores antes de sumarlos
  // para evitar desbordamientos numéricos.
  let scale = 0;

  for (const value of values) {
    scale = Math.max(
      scale,
      Math.abs(value)
    );
  }

  // Todos los valores son cero.
  if (scale === 0) {
    return 0;
  }

  let scaledSum = 0;

  for (const value of values) {
    scaledSum += value / scale;
  }

  // Mantener la media escalada dentro
  // de sus límites matemáticos.
  const scaledAverage = Math.max(
    -1,

    Math.min(
      1,
      scaledSum / values.length
    )
  );

  return scaledAverage * scale;
}

// ========================================
// ESTADÍSTICAS DE UNA VARIABLE
// ========================================

function calculateVariableStatistics({
  stationType,
  variable,
  config,
  records
}) {
  const values = [];

  let min = null;
  let max = null;

  // ========================================
  // RECUPERAR MEDICIONES VÁLIDAS
  // ========================================

  for (const record of records) {
    if (
      !isUsableMeasurement(
        record,
        variable,
        config
      )
    ) {
      continue;
    }

    const value =
      record.measurements[variable];

    values.push(value);

    if (
      min === null ||
      value < min
    ) {
      min = value;
    }

    if (
      max === null ||
      value > max
    ) {
      max = value;
    }
  }

  // ========================================
  // CONTADORES
  // ========================================

  const validCount = values.length;

  const discardedCount =
    records.length - validCount;

  // ========================================
  // VARIABLES CIRCULARES
  // ========================================

  const isCircularVariable =
    stationType === "weather" &&
    variable === "windDirection";

  // ========================================
  // RESULTADO
  // ========================================

  return {
    variable,

    unit: config.unit,

    min: isCircularVariable
      ? null
      : min,

    max: isCircularVariable
      ? null
      : max,

    average: isCircularVariable
      ? null
      : calculateAverage(values),

    validCount,

    discardedCount
  };
}

// ========================================
// SERVICIO REUTILIZABLE DE ESTADÍSTICAS
// ========================================

export function calculateStatistics({
  stationType,
  records
} = {}) {
  validateInput(
    stationType,
    records
  );

  // Una consulta sin registros devuelve
  // un arreglo de estadísticas vacío.
  if (records.length === 0) {
    return [];
  }

  const configuration =
    MEASUREMENTS_CONFIG[stationType];

  return Object.entries(configuration)
    .map(([variable, config]) =>
      calculateVariableStatistics({
        stationType,
        variable,
        config,
        records
      })
    );
}