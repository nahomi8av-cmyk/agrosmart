import assert from "node:assert/strict";

import { createApp } from "../src/app.js";

import {
  createDependencies
} from "../src/config/dependencies.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

import {
  listenTestServer,
  closeTestServer
} from "../test/helpers/http-server.js";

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
      Date.now() - ageSeconds * 1000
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

function createTestProvider({
  latest,
  error = null
}) {
  return {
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
}

// ========================================
// EJECUCIÓN DE ESCENARIOS HTTP
// ========================================

async function executeScenario(scenario) {
  const provider = createTestProvider(
    scenario.options
  );

  const dependencies = await createDependencies({
    config: {
      dataSource: "supabase",
      soilMaxAgeSeconds: 600,
      weatherMaxAgeSeconds: 600
    },

    providerFactory: async () => provider
  });

  const app = createApp({
    soilRoutes: dependencies.soilRoutes,
    weatherRoutes: dependencies.weatherRoutes
  });

  const {
    server,
    baseUrl
  } = await listenTestServer(app);

  try {
    const response = await fetch(
      `${baseUrl}/api/v1/weather/latest`,
      {
        signal: AbortSignal.timeout(5000)
      }
    );

    const body = await response.json();

    console.log("\n========================================");
    console.log(scenario.name);
    console.log("========================================");

    console.log("HTTP:", response.status);

    console.dir(body, {
      depth: null
    });

    assert.equal(
      response.status,
      scenario.expectedHttp
    );

    if (scenario.expectedHttp === 200) {
      assert.equal(body.success, true);

      assert.equal(
        body.meta.source,
        "supabase"
      );

      assert.equal(
        body.data.availability.stationId,
        "weather-01"
      );

      assert.equal(
        body.data.availability.status,
        scenario.expectedStatus
      );
    } else {
      assert.equal(body.success, false);

      assert.equal(
        body.error.code,
        scenario.expectedCode
      );

      assert.equal(
        Object.hasOwn(body, "data"),
        false
      );
    }

    if (scenario.verify) {
      scenario.verify(body);
    }

    console.log("\nResultado: CORRECTO");
  } finally {
    await closeTestServer(server);
  }
}

// ========================================
// ESCENARIOS
// ========================================

const scenarios = [
  {
    name: "CASO 1 - MEDICIÓN COMPLETA",

    options: {
      latest: createRawReading()
    },

    expectedHttp: 200,
    expectedStatus: "available",

    verify(body) {
      const { reading } = body.data;

      assert.equal(
        Object.keys(reading.measurements).length,
        6
      );

      assert.equal(
        reading.id,
        "weather-supabase-670"
      );

      assert.equal(
        reading.metadata.measuredAtEstimated,
        true
      );

      assert.equal(
        reading.metadata.rainfallLastHour,
        2.5
      );

      assert.equal(
        reading.metadata.rainfallLastDay,
        8.2
      );
    }
  },

  {
    name: "CASO 2 - MEDICIONES FALTANTES",

    options: {
      latest: createRawReading(60, {
        temperatura: null,
        humedad: null
      })
    },

    expectedHttp: 200,
    expectedStatus: "available",

    verify(body) {
      const { reading } = body.data;

      for (const variable of [
        "airTemperature",
        "airHumidity"
      ]) {
        assert.equal(
          reading.measurements[variable],
          null
        );

        assert.equal(
          reading.quality[variable],
          "missing"
        );
      }
    }
  },

  {
    name: "CASO 3 - MEDICIONES INVÁLIDAS",

    options: {
      latest: createRawReading(60, {
        humedad: 130,
        wind_speed: -5,
        wind_direction: 361
      })
    },

    expectedHttp: 200,
    expectedStatus: "available",

    verify(body) {
      const { reading } = body.data;

      for (const variable of [
        "airHumidity",
        "windSpeed",
        "windDirection"
      ]) {
        assert.equal(
          reading.measurements[variable],
          null
        );

        assert.equal(
          reading.quality[variable],
          "invalid"
        );
      }
    }
  },

  {
    name: "CASO 4 - CEROS AMBIGUOS",

    options: {
      latest: createRawReading(60, {
        wind_speed: 0,
        rainfall: 0,
        rainfall_last_hour: 0,
        rainfall_last_day: 0
      })
    },

    expectedHttp: 200,
    expectedStatus: "available",

    verify(body) {
      const { reading } = body.data;

      for (const variable of [
        "windSpeed",
        "rainfall"
      ]) {
        assert.equal(
          reading.measurements[variable],
          null
        );

        assert.equal(
          reading.quality[variable],
          "invalid"
        );
      }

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
    name: "CASO 5 - DIRECCIÓN DE 360 GRADOS",

    options: {
      latest: createRawReading(60, {
        wind_direction: 360
      })
    },

    expectedHttp: 200,
    expectedStatus: "available",

    verify(body) {
      const { reading } = body.data;

      assert.equal(
        reading.measurements.windDirection,
        0
      );

      assert.equal(
        reading.quality.windDirection,
        "valid"
      );

      assert.equal(
        reading.metadata.ambiguousZeroVariables
          .includes("windDirection"),
        false
      );
    }
  },

  {
    name: "CASO 6 - MEDICIÓN DESACTUALIZADA",

    options: {
      latest: createRawReading(1800)
    },

    expectedHttp: 200,
    expectedStatus: "stale",

    verify(body) {
      assert.notEqual(
        body.data.reading,
        null
      );

      assert.ok(
        body.data.availability.ageSeconds >= 1800
      );
    }
  },

  {
    name: "CASO 7 - ESTACIÓN SIN REGISTROS",

    options: {
      latest: null
    },

    expectedHttp: 200,
    expectedStatus: "unavailable",

    verify(body) {
      assert.equal(body.data.reading, null);

      assert.equal(
        body.data.availability.ageSeconds,
        null
      );

      assert.equal(
        body.data.availability.lastMeasuredAt,
        null
      );
    }
  },

  {
    name: "CASO 8 - REGISTRO SIN FECHA",

    options: {
      latest: createRawReading(60, {
        created_at: null
      })
    },

    expectedHttp: 503,
    expectedCode: "DATA_SOURCE_ERROR"
  },

  {
    name: "CASO 9 - FECHA INCORRECTA",

    options: {
      latest: createRawReading(60, {
        created_at: "invalid-date"
      })
    },

    expectedHttp: 503,
    expectedCode: "DATA_SOURCE_ERROR"
  },

  {
    name: "CASO 10 - MEDICIÓN FUTURA",

    options: {
      latest: createRawReading(-60)
    },

    expectedHttp: 503,
    expectedCode: "DATA_SOURCE_ERROR"
  },

  {
    name: "CASO 11 - ERROR DE CONEXIÓN",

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

    expectedHttp: 503,
    expectedCode: "DATA_SOURCE_ERROR"
  },

  {
    name: "CASO 12 - ERROR INESPERADO",

    options: {
      error: new Error(
        "Unexpected private error"
      )
    },

    expectedHttp: 500,
    expectedCode: "INTERNAL_ERROR",

    verify(body) {
      assert.equal(
        JSON.stringify(body)
          .includes("Unexpected private error"),
        false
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

      console.error(error.message);

      results.push({
        escenario: scenario.name,
        resultado: "INCORRECTO"
      });
    }
  }

  console.log("\n========================================");
  console.log("RESUMEN DE LA API METEOROLÓGICA");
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