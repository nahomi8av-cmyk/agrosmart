import {
  WEATHER_MEASUREMENTS,
  WEATHER_VARIABLES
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

const STATION = STATIONS_CONFIG.weather;

// ========================================
// COLUMNAS ORIGINALES DE SUPABASE
// ========================================

const SUPABASE_COLUMNS = Object.freeze({
  airTemperature: "temperatura",
  airHumidity: "humedad",
  windSpeed: "wind_speed",
  windDirection: "wind_direction",
  rainfall: "rainfall",
  luminosity: "luminosidad"
});

const RAINFALL_ACCUMULATIONS = Object.freeze({
  rainfallLastHour: "rainfall_last_hour",
  rainfallLastDay: "rainfall_last_day"
});

// ========================================
// NORMALIZACIÓN DE MEDICIONES
// ========================================

function normalizeMeasurements(
  values,
  {
    source,
    originalQuality = {},
    originalUnits = null
  }
) {
  const measurements = {};
  const units = {};
  const quality = {};
  const ambiguousZeroVariables = [];

  for (const variable of WEATHER_VARIABLES) {
    const config = WEATHER_MEASUREMENTS[variable];

    let value = values[variable];

    let measurementQuality =
      originalQuality[variable];

    let originalUnit = config.unit;

    // Comprobar las unidades originales
    // de los registros simulados.
    if (originalUnits !== null) {
      originalUnit = Object.hasOwn(
        originalUnits,
        variable
      ) && originalUnits[variable] !== undefined
        ? originalUnits[variable]
        : Symbol("missing-unit");
    }

    // Identificar ceros ambiguos procedentes
    // de la estación meteorológica real.
    if (
      source === "supabase" &&
      value === 0
    ) {
      ambiguousZeroVariables.push(variable);

      value = null;
      measurementQuality = "invalid";
    }

    // Normalizar la dirección equivalente
    // a cero grados.
    if (
      variable === "windDirection" &&
      value === 360
    ) {
      value = 0;
    }

    const result = normalizeMeasurement(
      value,
      config,
      {
        originalQuality: measurementQuality,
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
    quality,
    ambiguousZeroVariables
  };
}

// ========================================
// ACUMULADOS DE PRECIPITACIÓN
// ========================================

function normalizeRainfallAccumulations(
  record
) {
  const accumulations = {};
  const ambiguousZeroVariables = [];

  for (const [variable, column] of Object.entries(
    RAINFALL_ACCUMULATIONS
  )) {
    const value = record[column];

    // Un acumulado igual a cero también
    // puede proceder de una lectura fallida.
    if (value === 0) {
      accumulations[variable] = null;

      ambiguousZeroVariables.push(variable);

      continue;
    }

    const result = normalizeMeasurement(
      value,
      WEATHER_MEASUREMENTS.rainfall
    );

    accumulations[variable] = result.value;
  }

  return {
    accumulations,
    ambiguousZeroVariables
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
      "El registro meteorológico simulado tiene una estructura incorrecta."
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

  const {
    measurements,
    units,
    quality
  } = normalizeMeasurements(
    record.measurements,
    {
      source,
      originalQuality: record.quality,
      originalUnits: record.units
    }
  );

  const reading = {
    id: record.id,
    stationId: STATION.stationId,
    stationType: STATION.stationType,
    measuredAt,
    receivedAt,
    source,
    measurements,
    units,
    quality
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
      "El identificador del registro meteorológico no es válido."
    );
  }

  // created_at representa el momento
  // de almacenamiento del registro.
  const timestamp = normalizeReadingTimestamp(
    record.created_at,
    {
      source,
      stationType: STATION.stationType,
      fieldName: "created_at"
    }
  );

  const values = {};

  for (const variable of WEATHER_VARIABLES) {
    const column = SUPABASE_COLUMNS[variable];

    values[variable] = record[column];
  }

  const {
    measurements,
    units,
    quality,
    ambiguousZeroVariables
  } = normalizeMeasurements(
    values,
    { source }
  );

  const rainfallMetadata =
    normalizeRainfallAccumulations(record);

  return {
    id: `weather-supabase-${record.id}`,
    stationId: STATION.stationId,
    stationType: STATION.stationType,

    measuredAt: timestamp,
    receivedAt: timestamp,

    source,

    measurements,
    units,
    quality,

    metadata: {
      timestampBasis: "received_at",
      measuredAtEstimated: true,

      rainfallMode: "unknown",

      ...rainfallMetadata.accumulations,

      rainfallAccumulationUnit: "mm",

      ambiguousZeroVariables: [
        ...ambiguousZeroVariables,
        ...rainfallMetadata.ambiguousZeroVariables
      ]
    }
  };
}

// ========================================
// NORMALIZADOR PRINCIPAL
// ========================================

export function normalizeWeatherReading(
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
      "El registro meteorológico debe ser un objeto."
    );
  }

  if (source === "mock") {
    return normalizeMockReading(record);
  }

  return normalizeSupabaseReading(record);
}