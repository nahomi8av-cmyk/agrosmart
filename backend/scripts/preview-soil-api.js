import { once } from "node:events";

import { createApp } from "../src/app.js";

import {
  createDependencies
} from "../src/config/dependencies.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const MAX_AGE_SECONDS = 600;

const BASE_READING = Object.freeze({
  id: 41,
  device_id: "SENSOR_02",
  temperatura: 18.3,
  humedad: 29.8,
  ph: 7,
  ec: 605,
  nitrogeno: 43,
  fosforo: 60,
  potasio: 121,
  tiempo_ms: 2041
});

// ========================================
// GENERAR REGISTROS DE PRUEBA
// ========================================

function createReading(
  ageSeconds,
  overrides = {}
) {
  return {
    ...BASE_READING,

    created_at: new Date(
      Date.now() - ageSeconds * 1000
    ).toISOString(),

    ...overrides
  };
}

// ========================================
// ESCENARIOS DE INTEGRACIÓN
// ========================================

const scenarios = [
  {
    id: "complete",
    name: "Medición completa",

    getReading() {
      return createReading(60);
    },

    expectedHttp: 200,
    expectedStatus: "available"
  },

  {
    id: "stale",
    name: "Medición desactualizada",

    getReading() {
      return createReading(1800);
    },

    expectedHttp: 200,
    expectedStatus: "stale"
  },

  {
    id: "missing",
    name: "Mediciones faltantes",

    getReading() {
      return createReading(60, {
        nitrogeno: null,
        fosforo: null,
        potasio: undefined
      });
    },

    expectedHttp: 200,
    expectedStatus: "available"
  },

  {
    id: "invalid",
    name: "Mediciones inválidas",

    getReading() {
      return createReading(60, {
        humedad: 130,
        ph: 18,
        ec: -605
      });
    },

    expectedHttp: 200,
    expectedStatus: "available"
  },

  {
    id: "zero",
    name: "Mediciones con valor cero",

    getReading() {
      return createReading(60, {
        humedad: 0,
        nitrogeno: 0,
        ec: 0
      });
    },

    expectedHttp: 200,
    expectedStatus: "available"
  },

  {
    id: "empty",
    name: "Estación sin registros",

    getReading() {
      return null;
    },

    expectedHttp: 200,
    expectedStatus: "unavailable"
  },

  {
    id: "error",
    name: "Error de conexión",

    getReading() {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.CONNECTION_ERROR,
        "Error de conexión simulado.",
        {
          source: "supabase",
          stationType: "soil",
          retryable: true
        }
      );
    },

    expectedHttp: 503,
    expectedCode: "DATA_SOURCE_ERROR"
  },

  {
    id: "future",
    name: "Medición con fecha futura",

    getReading() {
      return createReading(-60);
    },

    expectedHttp: 503,
    expectedCode: "DATA_SOURCE_ERROR"
  },

  {
    id: "unexpected",
    name: "Excepción inesperada",

    getReading() {
      throw new Error(
        "Error interno simulado."
      );
    },

    expectedHttp: 500,
    expectedCode: "INTERNAL_ERROR"
  }
];

// ========================================
// PROVEEDOR SIMULADO
// ========================================

function createTestProvider(scenario) {
  return {
    source: "supabase",

    async getLatest(stationType) {
      if (stationType !== "soil") {
        throw new Error(
          "Estación inesperada."
        );
      }

      return scenario.getReading();
    },

    async getHistory() {
      return [];
    }
  };
}

// ========================================
// VERIFICAR CALIDAD DE LAS MEDICIONES
// ========================================

function verifyMeasurements(scenario, body) {
  const reading = body.data?.reading;

  if (scenario.id === "empty") {
    return reading === null;
  }

  if (!reading) {
    return false;
  }

  const {
    measurements,
    quality,
    units
  } = reading;

  if (
    Object.keys(measurements).length !== 7 ||
    Object.keys(quality).length !== 7 ||
    Object.keys(units).length !== 7
  ) {
    return false;
  }

  if (scenario.id === "missing") {
    return [
      "nitrogen",
      "phosphorus",
      "potassium"
    ].every((variable) =>
      measurements[variable] === null &&
      quality[variable] === "missing"
    );
  }

  if (scenario.id === "invalid") {
    return [
      "soilMoisture",
      "ph",
      "electricalConductivity"
    ].every((variable) =>
      measurements[variable] === null &&
      quality[variable] === "invalid"
    );
  }

  if (scenario.id === "zero") {
    return [
      "soilMoisture",
      "nitrogen",
      "electricalConductivity"
    ].every((variable) =>
      measurements[variable] === 0 &&
      quality[variable] === "valid"
    );
  }

  return (
    measurements.electricalConductivity === 0.605 &&
    units.electricalConductivity === "dS/m" &&
    Object.values(quality).every(
      (value) => value === "valid"
    )
  );
}

// ========================================
// EJECUTAR ESCENARIO HTTP
// ========================================

async function runScenario(scenario) {
  console.log(`\n=== ${scenario.name} ===`);

  const dependencies = await createDependencies({
    config: {
      dataSource: "supabase",
      soilMaxAgeSeconds: MAX_AGE_SECONDS
    },

    providerFactory: async () =>
      createTestProvider(scenario)
  });

  const app = createApp({
    soilRoutes: dependencies.soilRoutes
  });

  // Utilizar un puerto local disponible.
  const server = app.listen(0, "127.0.0.1");

  try {
    await once(server, "listening");

    const { port } = server.address();

    const response = await fetch(
      `http://127.0.0.1:${port}/api/v1/soil/latest`,
      {
        signal: AbortSignal.timeout(5000)
      }
    );

    const body = await response.json();

    console.log("HTTP:", response.status);

    console.log(
      JSON.stringify(body, null, 2)
    );

    const httpCorrect =
      response.status === scenario.expectedHttp;

    let bodyCorrect;

    if (scenario.expectedHttp === 200) {
      bodyCorrect =
        body.success === true &&
        body.data?.availability?.status ===
          scenario.expectedStatus &&
        body.meta?.source === "supabase" &&
        verifyMeasurements(scenario, body);
    } else {
      bodyCorrect =
        body.success === false &&
        body.error?.code === scenario.expectedCode;
    }

    return {
      escenario: scenario.id,
      http: response.status,

      estado:
        body.data?.availability?.status ??
        body.error?.code ??
        "unknown",

      resultado: httpCorrect && bodyCorrect
        ? "Correcto"
        : "Incorrecto"
    };
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });

      server.closeAllConnections();
    });
  }
}

// ========================================
// PROGRAMA PRINCIPAL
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
      scenarios.map((scenario) => scenario.id).join(", ")
    );

    process.exitCode = 1;
    return;
  }

  console.log("========================================");
  console.log("AGROSMART - INTEGRACIÓN API DE SUELO");
  console.log("========================================");
  console.log("Proveedor simulado, sin conexión externa.");

  const results = [];

  for (const scenario of selected) {
    results.push(
      await runScenario(scenario)
    );
  }

  console.log("\n========================================");
  console.log("RESUMEN DE INTEGRACIÓN");
  console.log("========================================");

  console.table(results);

  const passed = results.filter(
    (result) => result.resultado === "Correcto"
  ).length;

  console.log(
    `Escenarios correctos: ${passed}/${results.length}`
  );

  process.exitCode =
    passed === results.length ? 0 : 1;
}

main().catch((error) => {
  console.error(
    "No fue posible completar las pruebas de integración."
  );

  console.error(error.name);

  process.exitCode = 1;
});