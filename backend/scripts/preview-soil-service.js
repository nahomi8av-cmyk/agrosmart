import {
  createSoilService
} from "../src/services/soil.service.js";

import {
  normalizeSoilReading
} from "../src/normalizers/soil.normalizer.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../src/repositories/providers/provider.error.js";

const CHECKED_AT = new Date(
  "2026-12-04T18:00:00.000Z"
);

const MAX_AGE_SECONDS = 600;

const BASE_READING = Object.freeze({
  id: 41,
  device_id: "SENSOR_02",
  humedad: 29.8,
  temperatura: 18.3,
  ph: 7,
  ec: 605,
  nitrogeno: 43,
  fosforo: 60,
  potasio: 121,
  tiempo_ms: 2041
});

// ========================================
// GENERAR MEDICIONES NORMALIZADAS
// ========================================

function createReading(
  ageSeconds,
  overrides = {}
) {
  const createdAt = new Date(
    CHECKED_AT.getTime() -
    ageSeconds * 1000
  ).toISOString();

  return normalizeSoilReading(
    {
      ...BASE_READING,
      created_at: createdAt,
      ...overrides
    },
    "supabase"
  );
}

// ========================================
// REPOSITORIO SIMULADO
// ========================================

function createTestRepository({
  reading = null,
  error = null
} = {}) {
  return {
    source: "supabase",

    async getLatest() {
      if (error) {
        throw error;
      }

      return reading;
    }
  };
}

// ========================================
// ESCENARIOS
// ========================================

const scenarios = [
  {
    id: "complete",
    name: "Medición reciente y completa",
    reading: createReading(60)
  },

  {
    id: "missing",
    name: "Medición con valores faltantes",
    reading: createReading(60, {
      nitrogeno: null,
      fosforo: null
    })
  },

  {
    id: "invalid",
    name: "Medición con valores inválidos",
    reading: createReading(60, {
      humedad: 130,
      ph: 18
    })
  },

  {
    id: "stale",
    name: "Medición desactualizada",
    reading: createReading(1800)
  },

  {
    id: "empty",
    name: "Estación sin registros",
    reading: null
  },

  {
    id: "error",
    name: "Error de conexión",

    error: new ProviderError(
      PROVIDER_ERROR_CODES.CONNECTION_ERROR,
      "Error de conexión simulado.",
      {
        source: "supabase",
        stationType: "soil",
        retryable: true
      }
    )
  },

  {
    id: "future",
    name: "Medición con fecha futura",
    reading: createReading(-60)
  },

  {
    id: "zero",
    name: "Medición con valores cero",
    reading: createReading(60, {
      humedad: 0,
      nitrogeno: 0,
      ec: 0
    })
  }
];

// ========================================
// EJECUTAR ESCENARIOS
// ========================================

async function main() {
  const mode = process.argv[2] ?? "all";

  const selected = mode === "all"
    ? scenarios
    : scenarios.filter(
      (scenario) => scenario.id === mode
    );

  if (selected.length === 0) {
    console.error("Escenario no reconocido.");

    console.log(
      "Escenarios:",
      scenarios.map((s) => s.id).join(", ")
    );

    process.exitCode = 1;
    return;
  }

  console.log("========================================");
  console.log("AGROSMART - SERVICIO DE SUELO");
  console.log("========================================");

  console.log(
    "Fecha de comprobación:",
    CHECKED_AT.toISOString()
  );

  const results = [];

  for (const scenario of selected) {
    console.log(`\n=== ${scenario.name} ===`);

    const repository = createTestRepository({
      reading: scenario.reading,
      error: scenario.error
    });

    const service = createSoilService({
      repository,
      maxAgeSeconds: MAX_AGE_SECONDS,
      nowFn: () => new Date(CHECKED_AT)
    });

    const snapshot = await service.getLatestSnapshot();

    console.dir(snapshot, {
      depth: null
    });

    const qualities = Object.values(
      snapshot.reading?.quality ?? {}
    );

    results.push({
      escenario: scenario.id,
      estado: snapshot.availability.status,
      antiguedad: snapshot.availability.ageSeconds,
      lectura: snapshot.reading !== null,

      validas: qualities.filter(
        (quality) => quality === "valid"
      ).length,

      faltantes: qualities.filter(
        (quality) => quality === "missing"
      ).length,

      invalidas: qualities.filter(
        (quality) => quality === "invalid"
      ).length
    });
  }

  console.log("\n========================================");
  console.log("RESUMEN DE ESCENARIOS");
  console.log("========================================");

  console.table(results);
}

main().catch((error) => {
  console.error(error.name, error.code);
  console.error(error.message);

  process.exitCode = 1;
});