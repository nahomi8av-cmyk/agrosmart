import assert from "node:assert/strict";

import {
  createWeatherService
} from "../src/services/weather.service.js";

import {
  createWeatherRepository
} from "../src/repositories/weather.repository.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN DE PRUEBA
// ========================================

const NOW = new Date(
  "2026-12-05T06:00:00.000Z"
);

const MAX_AGE_SECONDS = 600;

// ========================================
// REGISTRO METEOROLÓGICO DE REFERENCIA
// ========================================

function createRawReading(
  ageSeconds = 60,
  overrides = {}
) {
  return {
    id: 670,

    created_at: new Date(
      NOW.getTime() - ageSeconds * 1000
    ).toISOString(),

    temperatura: 24.22,
    humedad: 52.66,

    wind_speed: 10.3,
    wind_direction: 270,

    rainfall: 1.2,
    rainfall_last_hour: 2.5,
    rainfall_last_day: 8.2,

    luminosidad: 0.07,

    ...overrides
  };
}

// ========================================
// PROVEEDOR SIMULADO
// ========================================

function createTestService({
  latest = createRawReading(),
  error = null,
  maxAgeSeconds = MAX_AGE_SECONDS
} = {}) {
  const provider = {
    source: "supabase",

    async getLatest(stationType) {
      assert.equal(stationType, "weather");

      if (error) {
        throw error;
      }

      return latest;
    },

    async getHistory() {
      return [];
    }
  };

  const repository = createWeatherRepository({
    provider
  });

  return createWeatherService({
    repository,
    maxAgeSeconds,

    nowFn: () => new Date(
      NOW.getTime()
    )
  });
}

// ========================================
// MOSTRAR RESULTADOS
// ========================================

function printSnapshot(snapshot) {
  console.log("\nStationSnapshot:");

  console.dir(snapshot, {
    depth: null
  });

  console.log("\nDisponibilidad:");

  console.table([
    snapshot.availability
  ]);

  if (snapshot.reading !== null) {
    console.log("\nMediciones:");

    console.table(
      Object.keys(snapshot.reading.measurements)
        .map((variable) => ({
          variable,

          valor:
            snapshot.reading.measurements[variable],

          unidad:
            snapshot.reading.units[variable],

          calidad:
            snapshot.reading.quality[variable]
        }))
    );

    console.log("\nMetadatos:");

    console.dir(
      snapshot.reading.metadata,
      { depth: null }
    );
  }
}

// ========================================
// EJECUTAR ESCENARIO
// ========================================

async function executeScenario(scenario) {
  console.log("\n========================================");
  console.log(scenario.name);
  console.log("========================================");

  const service = createTestService(
    scenario.options
  );

  const snapshot =
    await service.getLatestSnapshot();

  printSnapshot(snapshot);

  // Verificar el estado esperado.
  assert.equal(
    snapshot.availability.status,
    scenario.expectedStatus
  );

  assert.equal(
    snapshot.reading !== null,
    scenario.hasReading
  );

  assert.equal(
    snapshot.availability.stationId,
    "weather-01"
  );

  assert.equal(
    snapshot.availability.checkedAt,
    NOW.toISOString()
  );

  if (scenario.expectedAge !== undefined) {
    assert.equal(
      snapshot.availability.ageSeconds,
      scenario.expectedAge
    );
  }

  if (scenario.verify) {
    scenario.verify(snapshot);
  }

  console.log("\nResultado: CORRECTO");
}

// ========================================
// ESCENARIOS DE PRUEBA
// ========================================

const scenarios = [
  {
    name: "CASO 1 - MEDICIÓN DISPONIBLE",

    options: {
      latest: createRawReading(60)
    },

    expectedStatus: "available",
    expectedAge: 60,
    hasReading: true
  },

  {
    name: "CASO 2 - MEDICIÓN EN EL LÍMITE",

    options: {
      latest: createRawReading(600)
    },

    expectedStatus: "available",
    expectedAge: 600,
    hasReading: true
  },

  {
    name: "CASO 3 - MEDICIÓN DESACTUALIZADA",

    options: {
      latest: createRawReading(1800)
    },

    expectedStatus: "stale",
    expectedAge: 1800,
    hasReading: true
  },

  {
    name: "CASO 4 - ESTACIÓN SIN REGISTROS",

    options: {
      latest: null
    },

    expectedStatus: "unavailable",
    expectedAge: null,
    hasReading: false
  },

  {
    name: "CASO 5 - ERROR DE CONEXIÓN",

    options: {
      error: new ProviderError(
        "CONNECTION_ERROR",
        "Error de conexión simulado.",
        {
          source: "supabase",
          stationType: "weather",
          retryable: true
        }
      )
    },

    expectedStatus: "error",
    expectedAge: null,
    hasReading: false
  },

  {
    name: "CASO 6 - MEDICIÓN CON CEROS AMBIGUOS",

    options: {
      latest: createRawReading(60, {
        wind_speed: 0,
        rainfall: 0,
        rainfall_last_hour: 0,
        rainfall_last_day: 0
      })
    },

    expectedStatus: "available",
    expectedAge: 60,
    hasReading: true,

    verify(snapshot) {
      const { reading } = snapshot;

      assert.equal(
        reading.measurements.windSpeed,
        null
      );

      assert.equal(
        reading.quality.windSpeed,
        "invalid"
      );

      assert.equal(
        reading.measurements.rainfall,
        null
      );

      assert.equal(
        reading.quality.rainfall,
        "invalid"
      );

      assert.equal(
        reading.metadata.rainfallLastHour,
        null
      );

      assert.equal(
        reading.metadata.rainfallLastDay,
        null
      );

      assert.deepEqual(
        reading.metadata.ambiguousZeroVariables,
        [
          "windSpeed",
          "rainfall",
          "rainfallLastHour",
          "rainfallLastDay"
        ]
      );
    }
  },

  {
    name: "CASO 7 - MEDICIONES FALTANTES E INVÁLIDAS",

    options: {
      latest: createRawReading(60, {
        temperatura: null,
        humedad: 130,
        luminosidad: null
      })
    },

    expectedStatus: "available",
    expectedAge: 60,
    hasReading: true,

    verify(snapshot) {
      const { reading } = snapshot;

      assert.equal(
        reading.measurements.airTemperature,
        null
      );

      assert.equal(
        reading.quality.airTemperature,
        "missing"
      );

      assert.equal(
        reading.measurements.airHumidity,
        null
      );

      assert.equal(
        reading.quality.airHumidity,
        "invalid"
      );

      assert.equal(
        reading.quality.luminosity,
        "missing"
      );
    }
  },

  {
    name: "CASO 8 - FECHA DE MEDICIÓN FUTURA",

    options: {
      latest: createRawReading(-60)
    },

    expectedStatus: "error",
    expectedAge: null,
    hasReading: false
  },

  {
    name: "CASO 9 - REGISTRO SIN FECHA CONFIABLE",

    options: {
      latest: createRawReading(60, {
        created_at: null
      })
    },

    expectedStatus: "error",
    expectedAge: null,
    hasReading: false
  },

  {
    name: "CASO 10 - ANTIGÜEDAD CONFIGURABLE",

    options: {
      latest: createRawReading(300),
      maxAgeSeconds: 120
    },

    expectedStatus: "stale",
    expectedAge: 300,
    hasReading: true,

    verify(snapshot) {
      assert.equal(
        snapshot.availability.maxAgeSeconds,
        120
      );
    }
  },

  {
    name: "CASO 11 - CONSERVACIÓN DE METADATOS",

    options: {
      latest: createRawReading(60)
    },

    expectedStatus: "available",
    expectedAge: 60,
    hasReading: true,

    verify(snapshot) {
      const { metadata } = snapshot.reading;

      assert.equal(
        metadata.timestampBasis,
        "received_at"
      );

      assert.equal(
        metadata.measuredAtEstimated,
        true
      );

      assert.equal(
        metadata.rainfallMode,
        "unknown"
      );

      assert.equal(
        metadata.rainfallLastHour,
        2.5
      );

      assert.equal(
        metadata.rainfallLastDay,
        8.2
      );
    }
  },

  {
    name: "CASO 12 - LECTURA RECIENTE SIN VARIABLES VÁLIDAS",

    options: {
      latest: createRawReading(60, {
        temperatura: null,
        humedad: null,
        wind_speed: null,
        wind_direction: null,
        rainfall: null,
        luminosidad: null
      })
    },

    expectedStatus: "available",
    expectedAge: 60,
    hasReading: true,

    verify(snapshot) {
      assert.ok(
        Object.values(
          snapshot.reading.quality
        ).every(
          (quality) => quality === "missing"
        )
      );
    }
  }
];

// ========================================
// PROGRAMA PRINCIPAL
// ========================================

async function main() {
  let passed = 0;
  let failed = 0;

  const results = [];

  for (const scenario of scenarios) {
    try {
      await executeScenario(scenario);

      passed++;

      results.push({
        escenario: scenario.name,
        resultado: "CORRECTO"
      });
    } catch (error) {
      failed++;

      console.error(
        "\nResultado: INCORRECTO"
      );

      console.error(error.message);

      results.push({
        escenario: scenario.name,
        resultado: "INCORRECTO"
      });
    }
  }

  console.log("\n========================================");
  console.log("RESUMEN DEL SERVICIO METEOROLÓGICO");
  console.log("========================================");

  console.table(results);

  console.log("Escenarios:", scenarios.length);
  console.log("Correctos:", passed);
  console.log("Incorrectos:", failed);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);

  process.exitCode = 1;
});