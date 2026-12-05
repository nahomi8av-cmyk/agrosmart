import {
  STATIONS_CONFIG
} from "../../config/stations.config.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES,
  mapSupabaseError
} from "./provider.error.js";

import {
  validateStationType,
  validateHistoryQuery
} from "./provider.helpers.js";

import {
  HISTORY_CONFIG
} from "../../config/history.config.js";

import {
  isValidDatabaseId
} from "../../normalizers/reading.helpers.js";

const SOURCE = "supabase";

const DEFAULT_TIMEOUT_MS = 10000;

// ========================================
// CREACIÓN DEL PROVEEDOR
// ========================================

export function createSupabaseProvider({
  soilClient,
  weatherClient,
  timeoutMs = DEFAULT_TIMEOUT_MS
} = {}) {
  if (
    typeof soilClient?.from !== "function" ||
    typeof weatherClient?.from !== "function" ||
    soilClient === weatherClient
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "Se requieren dos clientes independientes de Supabase.",
      { source: SOURCE }
    );
  }

  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 60000
  ) {
    throw new ProviderError(
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      "El tiempo máximo de espera no es válido.",
      { source: SOURCE }
    );
  }

  const clients = Object.freeze({
    soil: soilClient,
    weather: weatherClient
  });

  // ========================================
  // CONSTRUCCIÓN DE CONSULTAS
  // ========================================

  function createQuery(stationType) {
  const station = STATIONS_CONFIG[stationType];

  const client = stationType === "soil"
    ? soilClient
    : weatherClient;

  let query = client
    .from(station.table)
    .select(station.columns.join(","));

  // Filtrar el dispositivo de suelo.
  if (stationType === "soil") {
    query = query.eq(
      station.deviceColumn,
      station.deviceId
    );
  }

  // Excluir registros meteorológicos sin fecha.
  if (stationType === "weather") {
    query = query.not(
      station.timestampColumn,
      "is",
      null
    );
  }

  return query;
}

  // ========================================
  // EJECUCIÓN SEGURA DE CONSULTAS
  // ========================================

  async function executeQuery(
    stationType,
    buildQuery
  ) {
    const signal = AbortSignal.timeout(
      timeoutMs
    );

    try {
      const query = buildQuery();

      const result = await query.abortSignal(
        signal
      );

      if (signal.aborted) {
        throw mapSupabaseError(null, {
          stationType,
          timedOut: true
        });
      }

      if (result?.error) {
        throw mapSupabaseError(
          result.error,
          {
            stationType,
            status: result.status,
            timedOut: signal.aborted
          }
        );
      }

      if (!Array.isArray(result?.data)) {
        throw new ProviderError(
          PROVIDER_ERROR_CODES.INVALID_DATA,
          "Supabase devolvió una estructura de datos incorrecta.",
          {
            source: SOURCE,
            stationType
          }
        );
      }

      return result.data;
    } catch (error) {
      if (error instanceof ProviderError) {
        throw error;
      }

      throw mapSupabaseError(error, {
        stationType,
        timedOut: signal.aborted
      });
    }
  }

  // ========================================
  // ÚLTIMA MEDICIÓN
  // ========================================

  async function getLatest(stationType) {
    validateStationType(
      stationType,
      SOURCE
    );

    const config = STATIONS_CONFIG[stationType];

    const records = await executeQuery(
      stationType,

      () => createQuery(stationType)
        .order(config.timestampColumn, {
          ascending: false
        })
        .order(config.idColumn, {
          ascending: false
        })
        .limit(1)
    );

    return records[0] ?? null;
  }

  // ========================================
  // HISTORIAL DE MEDICIONES
  // ========================================

  async function getHistory(
    stationType,
    query
  ) {
    validateStationType(
      stationType,
      SOURCE
    );

    const {
      from,
      to,
      limit
    } = validateHistoryQuery(query, {
      source: SOURCE,
      stationType
    });

    const config = STATIONS_CONFIG[stationType];

    const records = await executeQuery(
      stationType,

      () => createQuery(stationType)
        .gte(config.timestampColumn, from)
        .lt(config.timestampColumn, to)
        .order(config.timestampColumn, {
          ascending: false
        })
        .order(config.idColumn, {
          ascending: false
        })
        .limit(limit)
    );

    // Supabase recupera primero los registros más
    // recientes. Invertimos el resultado para
    // devolverlos en orden cronológico ascendente.
    return [...records].reverse();
  }

  // ========================================
// HISTORIAL CON DETECCIÓN DE TRUNCAMIENTO
// ========================================

async function getHistoryPage(
  stationType,
  query
) {
  validateStationType(
    stationType,
    SOURCE
  );

  const {
    from,
    to,
    limit
  } = validateHistoryQuery(query, {
    source: SOURCE,
    stationType
  });

  const config = STATIONS_CONFIG[stationType];

  const targetCount =
    limit + HISTORY_CONFIG.lookaheadRecords;

  // Los registros se recuperan inicialmente
  // en orden cronológico descendente.
  const collected = [];

  const identifiers = new Set();

  const errorOptions = {
    source: SOURCE,
    stationType
  };

  while (collected.length < targetCount) {
    // Solicitar únicamente los registros
    // que todavía necesitamos recuperar.
    const remaining =
      targetCount - collected.length;

    const pageSize = Math.min(
      remaining,
      HISTORY_CONFIG.queryPageSize
    );

    const start = collected.length;

    // range() utiliza ambos extremos inclusivos.
    const end = start + pageSize - 1;

    const page = await executeQuery(
      stationType,

      () => createQuery(stationType)
        .gte(config.timestampColumn, from)
        .lt(config.timestampColumn, to)
        .order(config.timestampColumn, {
          ascending: false
        })
        .order(config.idColumn, {
          ascending: false
        })
        .range(start, end)
    );

    // Una respuesta vacía indica que no
    // existen más registros accesibles.
    if (page.length === 0) {
      break;
    }

    // Evitar respuestas que incumplan
    // el límite solicitado.
    if (page.length > pageSize) {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.INVALID_DATA,
        "Supabase devolvió más registros de los solicitados.",
        errorOptions
      );
    }

    for (const record of page) {
      if (
        record === null ||
        typeof record !== "object" ||
        Array.isArray(record) ||
        !isValidDatabaseId(
          record[config.idColumn]
        )
      ) {
        throw new ProviderError(
          PROVIDER_ERROR_CODES.INVALID_DATA,
          "El historial contiene un registro con identificador incorrecto.",
          errorOptions
        );
      }

      const id = String(
        record[config.idColumn]
      );

      // Detectar duplicados dentro de una
      // página o entre páginas diferentes.
      if (identifiers.has(id)) {
        throw new ProviderError(
          PROVIDER_ERROR_CODES.INVALID_DATA,
          "El historial contiene identificadores duplicados.",
          errorOptions
        );
      }

      const timestamp =
        record[config.timestampColumn];

      const timestampMs = Date.parse(
        timestamp
      );

      // Validar que la fecha sea confiable
      // y corresponda al periodo solicitado.
      if (
        typeof timestamp !== "string" ||
        !/(Z|[+-]\d{2}:\d{2})$/.test(timestamp) ||
        !Number.isFinite(timestampMs) ||
        timestampMs < Date.parse(from) ||
        timestampMs >= Date.parse(to)
      ) {
        throw new ProviderError(
          PROVIDER_ERROR_CODES.INVALID_DATA,
          "El historial contiene una fecha incorrecta o fuera del periodo solicitado.",
          errorOptions
        );
      }

      identifiers.add(id);

      collected.push(record);
    }
  }

  const truncated =
    collected.length > limit;

  // Eliminar el registro adicional y
  // devolver los resultados en orden ascendente.
  const records = collected
    .slice(0, limit)
    .reverse();

  return {
    records,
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