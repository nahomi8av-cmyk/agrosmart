import {
  SOIL_MEASUREMENTS,
  SOIL_VARIABLES
} from "../config/measurements.config.js";

import {
  STATIONS_CONFIG
} from "../config/stations.config.js";

import {
  isObject,
  normalizeMeasurement
} from "./measurement.helpers.js";

import {
  createReadingError,
  isValidReadingId,
  isValidDatabaseId,
  normalizeReadingTimestamp
} from "./reading.helpers.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

const STATION = STATIONS_CONFIG.soil;

// ========================================
// COLUMNAS ORIGINALES DE SUPABASE
// ========================================

const SUPABASE_COLUMNS = Object.freeze({
  soilTemperature: "temperatura",
  soilMoisture: "humedad",
  ph: "ph",
  electricalConductivity: "ec",
  nitrogen: "nitrogeno",
  phosphorus: "fosforo",
  potassium: "potasio"
});

// ========================================
// NORMALIZACIÓN DE MEDICIONES
// ========================================

function normalizeMeasurements(
  values,
  originalQuality = {},
  originalUnits = null
) {
  const measurements = {};
  const units = {};
  const quality = {};

  for (const variable of SOIL_VARIABLES) {
    const config = SOIL_MEASUREMENTS[variable];

    let originalUnit = config.unit;

    if (originalUnits !== null) {
      originalUnit = Object.hasOwn(
        originalUnits,
        variable
      ) && originalUnits[variable] !== undefined
        ? originalUnits[variable]
        : Symbol("missing-unit");
    }

    const result = normalizeMeasurement(
      values[variable],
      config,
      {
        originalQuality: originalQuality[variable],
        originalUnit
      }
    );

    measurements[variable] = result.value;
    units[variable] = config.unit;
    quality[variable] = result.quality;
  }

  return {
    measurements,
    units,
    quality
  };
}

// ========================================
// NORMALIZACIÓN DE REGISTROS MOCK
// ========================================

function normalizeMockReading(record) {
  const source = "mock";

  if (
    !isValidReadingId(record.id) ||
    record.stationId !== STATION.stationId ||
    record.stationType !== STATION.stationType ||
    record.source !== source ||
    !isObject(record.measurements) ||
    !isObject(record.units) ||
    !isObject(record.quality)
  ) {
    throw createReadingError(
      source,
      STATION.stationType,
      "El registro simulado de suelo tiene una estructura incorrecta."
    );
  }

  const measuredAt = normalizeReadingTimestamp(
    record.measuredAt,
    {
      source,
      stationType: STATION.stationType,
      fieldName: "measuredAt"
    }
  );

  const receivedAt = normalizeReadingTimestamp(
    record.receivedAt,
    {
      source,
      stationType: STATION.stationType,
      fieldName: "receivedAt",
      nullable: true
    }
  );

  const normalized = normalizeMeasurements(
    record.measurements,
    record.quality,
    record.units
  );

  const reading = {
    id: record.id,
    stationId: STATION.stationId,
    stationType: STATION.stationType,
    measuredAt,
    receivedAt,
    source,

    ...normalized
  };

  if (isObject(record.metadata)) {
    reading.metadata = structuredClone(
      record.metadata
    );
  }

  return reading;
}

// ========================================
// NORMALIZACIÓN DE REGISTROS SUPABASE
// ========================================

function normalizeSupabaseReading(record) {
  const source = "supabase";

  if (!isValidDatabaseId(record.id)) {
    throw createReadingError(
      source,
      STATION.stationType,
      "El identificador del registro de suelo no es válido."
    );
  }

  if (record.device_id !== STATION.deviceId) {
    throw createReadingError(
      source,
      STATION.stationType,
      "El registro no corresponde al dispositivo de suelo configurado."
    );
  }

  const timestamp = normalizeReadingTimestamp(
    record.created_at,
    {
      source,
      stationType: STATION.stationType,
      fieldName: "created_at"
    }
  );

  const values = {};

  for (const variable of SOIL_VARIABLES) {
    const column = SUPABASE_COLUMNS[variable];

    values[variable] = record[column];
  }

  // Convertir µS/cm a dS/m.
  // No convertir valores nulos ni cadenas.
  if (
    Number.isFinite(
      values.electricalConductivity
    )
  ) {
    values.electricalConductivity /= 1000;
  }

  const normalized = normalizeMeasurements(
    values
  );

  const uptimeMs =
    Number.isSafeInteger(record.tiempo_ms) &&
    record.tiempo_ms >= 0
      ? record.tiempo_ms
      : null;

  return {
    id: `soil-supabase-${record.id}`,
    stationId: STATION.stationId,
    stationType: STATION.stationType,

    measuredAt: timestamp,
    receivedAt: timestamp,

    source,

    ...normalized,

    metadata: {
      deviceId: record.device_id,
      uptimeMs,
      timestampApproximation: true
    }
  };
}

// ========================================
// NORMALIZADOR PRINCIPAL
// ========================================

export function normalizeSoilReading(
  record,
  source
) {
  if (
    source !== "mock" &&
    source !== "supabase"
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "La fuente de normalización no es válida.",
      {
        stationType: STATION.stationType
      }
    );
  }

  if (!isObject(record)) {
    throw createReadingError(
      source,
      STATION.stationType,
      "El registro de suelo debe ser un objeto."
    );
  }

  if (source === "mock") {
    return normalizeMockReading(record);
  }

  return normalizeSupabaseReading(record);
}