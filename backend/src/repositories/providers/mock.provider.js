import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  alignMockHistories
} from "../../utils/mock-dates.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "./provider.error.js";

import {
  validateStationType,
  validateHistoryQuery
} from "./provider.helpers.js";

import {
  HISTORY_CONFIG
} from "../../config/history.config.js";

const SOURCE = "mock";

const DEFAULT_MOCK_DIRECTORY = fileURLToPath(
  new URL(
    "../../../../database/mock/",
    import.meta.url
  )
);

const STATION_FILES = Object.freeze({
  soil: "soil.json",
  weather: "weather.json"
});

// ========================================
// CARGA DE ARCHIVOS
// ========================================

async function loadStationRecords({
  stationType,
  mockDirectory,
  readFileFn
}) {
  const filePath = path.join(
    mockDirectory,
    STATION_FILES[stationType]
  );

  const errorOptions = {
    source: SOURCE,
    stationType
  };

  let content;

  try {
    content = await readFileFn(
      filePath,
      "utf8"
    );
  } catch (error) {
    throw new ProviderError(
      error?.code === "ENOENT"
        ? PROVIDER_ERROR_CODES.FILE_NOT_FOUND
        : PROVIDER_ERROR_CODES.QUERY_ERROR,

      error?.code === "ENOENT"
        ? "No se encontró el archivo de mediciones simuladas."
        : "No fue posible leer las mediciones simuladas.",

      errorOptions
    );
  }

  let records;

  try {
    records = JSON.parse(content);
  } catch {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_DATA,
      "El archivo de mediciones no contiene JSON válido.",
      errorOptions
    );
  }

  validateRecords(
    records,
    stationType
  );

  return records;
}

// ========================================
// VALIDACIÓN ESTRUCTURAL
// ========================================

function isObject(value) {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value);
}

function isValidTimestamp(value) {
  return typeof value === "string" &&
    Number.isFinite(Date.parse(value));
}

function validateRecords(records, stationType) {
  const errorOptions = {
    source: SOURCE,
    stationType
  };

  if (!Array.isArray(records)) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_DATA,
      "El archivo simulado debe contener un arreglo de mediciones.",
      errorOptions
    );
  }

  const identifiers = new Set();

  for (const record of records) {
    if (
      !isObject(record) ||
      typeof record.id !== "string" ||
      !record.id.trim() ||
      record.stationType !== stationType ||
      record.source !== SOURCE ||
      !isValidTimestamp(record.measuredAt) ||
      !isValidTimestamp(record.receivedAt) ||
      !isObject(record.measurements) ||
      !isObject(record.units) ||
      !isObject(record.quality)
    ) {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.INVALID_DATA,
        "El archivo contiene mediciones con una estructura incorrecta.",
        errorOptions
      );
    }

    if (identifiers.has(record.id)) {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.INVALID_DATA,
        "El archivo contiene identificadores duplicados.",
        errorOptions
      );
    }

    identifiers.add(record.id);
  }
}

// ========================================
// ORDEN CRONOLÓGICO
// ========================================

function sortRecords(records) {
  return [...records].sort((a, b) => {
    const difference =
      Date.parse(a.measuredAt) -
      Date.parse(b.measuredAt);

    return difference ||
      a.id.localeCompare(b.id);
  });
}

// ========================================
// CREACIÓN DEL PROVEEDOR
// ========================================

export async function createMockProvider({
  mockDirectory = DEFAULT_MOCK_DIRECTORY,
  now = new Date(),
  latestAgeSeconds = 60,
  readFileFn = readFile
} = {}) {
  if (
    !Number.isSafeInteger(latestAgeSeconds) ||
    latestAgeSeconds < 0 ||
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime())
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "La configuración temporal del proveedor mock no es válida.",
      { source: SOURCE }
    );
  }

  const results = await Promise.allSettled([
    loadStationRecords({
      stationType: "soil",
      mockDirectory,
      readFileFn
    }),

    loadStationRecords({
      stationType: "weather",
      mockDirectory,
      readFileFn
    })
  ]);

  const soilResult = results[0];
  const weatherResult = results[1];

  const stationErrors = {
    soil: soilResult.status === "rejected"
      ? soilResult.reason
      : null,

    weather: weatherResult.status === "rejected"
      ? weatherResult.reason
      : null
  };

  const soilRecords = soilResult.status === "fulfilled"
    ? soilResult.value
    : [];

  const weatherRecords = weatherResult.status === "fulfilled"
    ? weatherResult.value
    : [];

  let aligned;

  try {
    aligned = alignMockHistories({
      soilRecords,
      weatherRecords,
      now,
      latestAgeSeconds
    });
  } catch {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_DATA,
      "No fue posible ajustar las fechas de las mediciones simuladas.",
      { source: SOURCE }
    );
  }

  const recordsByStation = {
    soil: sortRecords(aligned.soilRecords),
    weather: sortRecords(aligned.weatherRecords)
  };

  function getStationRecords(stationType) {
    validateStationType(
      stationType,
      SOURCE
    );

    if (stationErrors[stationType]) {
      throw stationErrors[stationType];
    }

    return recordsByStation[stationType];
  }

  // ========================================
  // ÚLTIMA MEDICIÓN
  // ========================================

  async function getLatest(stationType) {
    const records = getStationRecords(
      stationType
    );

    const latest = records.at(-1);

    return latest
      ? structuredClone(latest)
      : null;
  }

  // ========================================
  // HISTORIAL DE MEDICIONES
  // ========================================

  // ========================================
// FILTRADO HISTÓRICO COMPARTIDO
// ========================================

function filterHistory(stationType, query) {
  const records = getStationRecords(
    stationType
  );

  const {
    from,
    to,
    limit
  } = validateHistoryQuery(query, {
    source: SOURCE,
    stationType
  });

  const fromTimestamp = Date.parse(from);
  const toTimestamp = Date.parse(to);

  const filtered = records.filter((record) => {
    const timestamp = Date.parse(
      record.measuredAt
    );

    return timestamp >= fromTimestamp &&
      timestamp < toTimestamp;
  });

  return {
    filtered,
    limit
  };
}

// ========================================
// HISTORIAL DE MEDICIONES
// ========================================

async function getHistory(
  stationType,
  query
) {
  const {
    filtered,
    limit
  } = filterHistory(
    stationType,
    query
  );

  return structuredClone(
    filtered.slice(-limit)
  );
}

// ========================================
// HISTORIAL CON DETECCIÓN DE TRUNCAMIENTO
// ========================================

async function getHistoryPage(
  stationType,
  query
) {
  const {
    filtered,
    limit
  } = filterHistory(
    stationType,
    query
  );

  const lookaheadLimit =
    limit + HISTORY_CONFIG.lookaheadRecords;

  const selected = filtered.slice(
    -lookaheadLimit
  );

  const truncated =
    selected.length > limit;

  return {
    records: structuredClone(
      selected.slice(-limit)
    ),

    truncated
  };
}

  return Object.freeze({
  source: SOURCE,
  getLatest,
  getHistory,
  getHistoryPage
});
}