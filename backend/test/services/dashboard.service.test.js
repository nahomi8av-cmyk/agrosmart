import test from "node:test";
import assert from "node:assert/strict";

import {
  readFile
} from "node:fs/promises";

import {
  createDashboardService
} from "../../src/services/dashboard.service.js";

import {
  createAnalysisService
} from "../../src/services/analysis.service.js";

import {
  buildStationAvailability
} from "../../src/utils/station-availability.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const scenarios = JSON.parse(
  await readFile(
    new URL(
      "../../../database/mock/scenarios.json",
      import.meta.url
    ),

    "utf8"
  )
);

const normalScenario = scenarios.find(
  (scenario) =>
    scenario.id === "MOCK-01"
);

assert.ok(normalScenario);

const NOW = new Date(
  normalScenario.evaluatedAt
);

const STATUSES = [
  "available",
  "stale",
  "unavailable",
  "error"
];

// ========================================
// CREACIÓN DE SNAPSHOTS
// ========================================

function createSnapshot(
  stationType,
  {
    status = "available",
    source = "mock",
    maxAgeSeconds = 600,
    checkedAt = NOW
  } = {}
) {
  let reading = null;

  if (
    status === "available" ||
    status === "stale"
  ) {
    reading = structuredClone(
      normalScenario[stationType]
    );

    reading.source = source;

    const ageSeconds =
      status === "stale"
        ? maxAgeSeconds + 60
        : Math.min(60, maxAgeSeconds);

    reading.measuredAt = new Date(
      checkedAt.getTime() -
      ageSeconds * 1000
    ).toISOString();

    reading.receivedAt =
      reading.measuredAt;
  }

  return {
    reading,

    availability: buildStationAvailability({
      stationId: `${stationType}-01`,
      reading,
      checkedAt,
      maxAgeSeconds,

      hasError:
        status === "error"
    })
  };
}

// ========================================
// SERVICIOS SIMULADOS
// ========================================

function createFixture({
  source = "mock",

  soilStatus = "available",
  weatherStatus = "available",

  soilMaxAgeSeconds = 600,
  weatherMaxAgeSeconds = 600,

  soilSnapshot = createSnapshot("soil", {
    status: soilStatus,
    source,
    maxAgeSeconds: soilMaxAgeSeconds
  }),

  weatherSnapshot = createSnapshot("weather", {
    status: weatherStatus,
    source,
    maxAgeSeconds: weatherMaxAgeSeconds
  }),

  nowFn = () => new Date(NOW),

  soilError = null,
  weatherError = null,
  analysisError = null,

  useRealAnalyzer = false
} = {}) {
  const calls = {
    soilLatest: 0,
    weatherLatest: 0,
    soilHistory: 0,
    weatherHistory: 0,
    analysis: []
  };

  const soilService = {
    source,

    async getLatestSnapshot() {
      calls.soilLatest++;

      if (soilError) {
        throw soilError;
      }

      return soilSnapshot;
    },

    async getHistory() {
      calls.soilHistory++;

      throw new Error(
        "No debe consultar el historial de suelo."
      );
    }
  };

  const weatherService = {
    source,

    async getLatestSnapshot() {
      calls.weatherLatest++;

      if (weatherError) {
        throw weatherError;
      }

      return weatherSnapshot;
    },

    async getHistory() {
      calls.weatherHistory++;

      throw new Error(
        "No debe consultar el historial meteorológico."
      );
    }
  };

  const realAnalysisService =
    createAnalysisService({
      source,
      soilMaxAgeSeconds,
      weatherMaxAgeSeconds
    });

  const analysisResult = {
    testResult: true
  };

  const analysisService = {
    source,

    analyze(options) {
      calls.analysis.push(options);

      if (analysisError) {
        throw analysisError;
      }

      if (useRealAnalyzer) {
        return realAnalysisService.analyze(
          options
        );
      }

      return analysisResult;
    }
  };

  const service =
    createDashboardService({
      soilService,
      weatherService,
      analysisService,
      soilMaxAgeSeconds,
      weatherMaxAgeSeconds,
      nowFn
    });

  return {
    service,
    soilService,
    weatherService,
    analysisService,
    soilSnapshot,
    weatherSnapshot,
    analysisResult,
    calls
  };
}

// ========================================
// VERIFICACIONES AUXILIARES
// ========================================

function assertLatestOnly(calls) {
  assert.equal(calls.soilLatest, 1);
  assert.equal(calls.weatherLatest, 1);

  assert.equal(calls.soilHistory, 0);
  assert.equal(calls.weatherHistory, 0);
}

// ========================================
// INTERFAZ PÚBLICA
// ========================================

for (const source of [
  "mock",
  "supabase"
]) {
  test(`${source}: interfaz pública inmutable`, () => {
    const { service } =
      createFixture({
        source
      });

    assert.equal(
      service.source,
      source
    );

    assert.equal(
      typeof service.getDashboard,
      "function"
    );

    assert.equal(
      Object.isFrozen(service),
      true
    );

    assert.deepEqual(
      Object.keys(service).sort(),

      ["source", "getDashboard"].sort()
    );
  });
}

test("No realiza consultas durante la inicialización", () => {
  const { calls } =
    createFixture();

  assert.deepEqual(
    calls,

    {
      soilLatest: 0,
      weatherLatest: 0,
      soilHistory: 0,
      weatherHistory: 0,
      analysis: []
    }
  );
});

// ========================================
// COMBINACIONES DE DISPONIBILIDAD
// ========================================

for (const source of [
  "mock",
  "supabase"
]) {
  for (const soilStatus of STATUSES) {
    for (const weatherStatus of STATUSES) {
      test(`${source}: suelo=${soilStatus}, clima=${weatherStatus}`, async () => {
        const fixture =
          createFixture({
            source,
            soilStatus,
            weatherStatus
          });

        const {
          service,
          calls,
          soilSnapshot,
          weatherSnapshot,
          analysisResult
        } = fixture;

        const bothFailed =
          soilStatus === "error" &&
          weatherStatus === "error";

        if (bothFailed) {
          await assert.rejects(
            () => service.getDashboard(),

            (error) => {
              assert.ok(
                error instanceof ProviderError
              );

              assert.equal(
                error.code,

                PROVIDER_ERROR_CODES
                  .CONNECTION_ERROR
              );

              assert.equal(
                error.source,
                source
              );

              return true;
            }
          );

          assertLatestOnly(calls);

          assert.equal(
            calls.analysis.length,
            0
          );

          return;
        }

        const result =
          await service.getDashboard();

        // ========================================
        // CONTRATO DE RESPUESTA
        // ========================================

        assert.deepEqual(
          Object.keys(result).sort(),

          ["data", "meta"]
        );

        assert.deepEqual(
          Object.keys(result.data).sort(),

          ["analysis", "soil", "weather"]
        );

        assert.deepEqual(
          result.meta,

          {
            source,
            generatedAt: NOW.toISOString()
          }
        );

        assert.equal(
          result.data.soil.availability.status,
          soilStatus
        );

        assert.equal(
          result.data.weather.availability.status,
          weatherStatus
        );

        // ========================================
        // IDENTIDAD DE MEDICIONES
        // ========================================

        assert.strictEqual(
          result.data.soil.reading,
          soilSnapshot.reading
        );

        assert.strictEqual(
          result.data.weather.reading,
          weatherSnapshot.reading
        );

        // ========================================
        // DELEGACIÓN AL MOTOR
        // ========================================

        assertLatestOnly(calls);

        assert.equal(
          calls.analysis.length,
          1
        );

        assert.strictEqual(
          calls.analysis[0].soil,
          result.data.soil
        );

        assert.strictEqual(
          calls.analysis[0].weather,
          result.data.weather
        );

        assert.equal(
          calls.analysis[0].evaluatedAt,
          NOW.toISOString()
        );

        assert.strictEqual(
          result.data.analysis,
          analysisResult
        );
      });
    }
  }
}

// ========================================
// INTEGRACIÓN CON MOTOR REAL
// ========================================

const analysisCases = [
  ["available", "available"],
  ["available", "unavailable"],
  ["unavailable", "available"],
  ["unavailable", "unavailable"],
  ["stale", "available"],
  ["available", "stale"],
  ["stale", "stale"],
  ["error", "available"],
  ["available", "error"],
  ["error", "unavailable"],
  ["unavailable", "error"]
];

for (const source of [
  "mock",
  "supabase"
]) {
  for (const [
    soilStatus,
    weatherStatus
  ] of analysisCases) {
    test(`${source}: análisis real de ${soilStatus}/${weatherStatus}`, async () => {
      const {
        service,
        calls
      } = createFixture({
        source,
        soilStatus,
        weatherStatus,

        useRealAnalyzer: true
      });

      const result =
        await service.getDashboard();

      const {
        soil,
        weather,
        analysis
      } = result.data;

      assert.equal(
        analysis.evaluatedAt,
        NOW.toISOString()
      );

      assert.equal(
        soil.availability.checkedAt,
        analysis.evaluatedAt
      );

      assert.equal(
        weather.availability.checkedAt,
        analysis.evaluatedAt
      );

      assert.equal(
  analysis.referenceMode,

  source === "mock"

    ? "demo"

    : soil.reading !== null ||
      weather.reading !== null

      ? "validated"

      : "unavailable"
);

      const expectedErrors = [
        soilStatus,
        weatherStatus
      ].filter(
        (status) =>
          status === "error"
      ).length;

      const errorAlerts =
        analysis.alerts.filter(
          (alert) =>
            alert.ruleId ===
            "RULE-STATION-007"
        );

      assert.equal(
        errorAlerts.length,
        expectedErrors
      );

      const expectedUnavailable = [
        soilStatus,
        weatherStatus
      ].filter(
        (status) =>
          status === "unavailable"
      ).length;

      assert.equal(
        analysis.alerts.filter(
          (alert) =>
            alert.ruleId ===
            "RULE-STATION-001"
        ).length,

        expectedUnavailable
      );

      if (
        soil.reading === null &&
        weather.reading === null
      ) {
        assert.equal(
          analysis.dataStatus,
          "unavailable"
        );

        assert.equal(
          analysis.overallStatus,
          "insufficient_data"
        );
      }

      assertLatestOnly(calls);

      assert.equal(
        calls.analysis.length,
        1
      );
    });
  }
}

// ========================================
// CONFIGURACIÓN INCORRECTA
// ========================================

for (const [
  serviceKey,
  method
] of [
  ["soilService", "getLatestSnapshot"],
  ["weatherService", "getLatestSnapshot"],
  ["analysisService", "analyze"]
]) {
  for (const [
    name,
    value
  ] of [
    ["ausente", undefined],
    ["nulo", null],
    ["vacío", {}],

    [
      "método incorrecto",
      {
        source: "mock",
        [method]: true
      }
    ],

    [
      "fuente incorrecta",
      {
        source: "unknown",
        [method]() {}
      }
    ],

    [
      "fuente incompatible",
      {
        source: "supabase",
        [method]() {}
      }
    ]
  ]) {
    test(`Rechaza ${serviceKey}: ${name}`, () => {
      const fixture =
        createFixture();

      const options = {
        soilService: fixture.soilService,

        weatherService:
          fixture.weatherService,

        analysisService:
          fixture.analysisService,

        [serviceKey]: value
      };

      assert.throws(
        () => createDashboardService(
          options
        ),

        TypeError
      );
    });
  }
}

for (const parameter of [
  "soilMaxAgeSeconds",
  "weatherMaxAgeSeconds"
]) {
  for (const value of [
    0,
    -1,
    2.5,
    "600",
    null,
    NaN,
    Infinity
  ]) {
    test(`Rechaza ${parameter}=${String(value)}`, () => {
      // Crear servicios y snapshots válidos.
      const fixture = createFixture();

      // Introducir el parámetro incorrecto
      // únicamente en el servicio del dashboard.
      const options = {
        soilService: fixture.soilService,
        weatherService: fixture.weatherService,
        analysisService: fixture.analysisService,

        soilMaxAgeSeconds: 600,
        weatherMaxAgeSeconds: 600,

        [parameter]: value
      };

      assert.throws(
        () => createDashboardService(options),

        {
          name: "TypeError",

          message:
            parameter === "soilMaxAgeSeconds"
              ? "La antigüedad máxima de suelo no es válida."
              : "La antigüedad máxima meteorológica no es válida."
        }
      );
    });
  }
}

for (const nowFn of [
  null,
  123,
  "invalid",
  {}
]) {
  test(`Rechaza reloj incorrecto: ${String(nowFn)}`, () => {
    assert.throws(
      () => createFixture({
        nowFn
      }),

      TypeError
    );
  });
}

// ========================================
// EXCEPCIONES INESPERADAS
// ========================================

for (const parameter of [
  "soilError",
  "weatherError",
  "analysisError"
]) {
  for (const error of [
    new Error(
      "Error inesperado."
    ),

    new TypeError(
      "Configuración incorrecta."
    ),

    new ProviderError(
      "INVALID_CONFIGURATION",
      "Proveedor incorrecto."
    )
  ]) {
    test(`${parameter}: propaga ${error.name}`, async () => {
      const {
        service,
        calls
      } = createFixture({
        [parameter]: error
      });

      await assert.rejects(
        () => service.getDashboard(),

        (receivedError) =>
          receivedError === error
      );

      assert.equal(
        calls.analysis.length,

        parameter === "analysisError"
          ? 1
          : 0
      );
    });
  }
}

// ========================================
// INTEGRIDAD DE LOS SNAPSHOTS
// ========================================

test("No modifica los snapshots originales", async () => {
  const {
    service,
    soilSnapshot,
    weatherSnapshot
  } = createFixture({
    useRealAnalyzer: true
  });

  const originalSoil =
    structuredClone(soilSnapshot);

  const originalWeather =
    structuredClone(weatherSnapshot);

  await service.getDashboard();

  assert.deepEqual(
    soilSnapshot,
    originalSoil
  );

  assert.deepEqual(
    weatherSnapshot,
    originalWeather
  );
});

test("Cada solicitud realiza nuevas consultas y análisis", async () => {
  const {
    service,
    calls
  } = createFixture();

  await service.getDashboard();
  await service.getDashboard();
  await service.getDashboard();

  assert.equal(calls.soilLatest, 3);
  assert.equal(calls.weatherLatest, 3);

  assert.equal(calls.soilHistory, 0);
  assert.equal(calls.weatherHistory, 0);

  assert.equal(calls.analysis.length, 3);
});

test("Rechaza creación sin servicios", () => {
  assert.throws(
    () => createDashboardService(),
    TypeError
  );
});

// ========================================
// PASO 5 - CONCURRENCIA Y CONSISTENCIA
// ========================================

// ========================================
// FUNCIONES AUXILIARES
// ========================================

// Permite controlar manualmente cuándo
// finaliza una operación asíncrona.
function createDeferred() {
  let resolve;
  let reject;

  const promise = new Promise(
    (resolvePromise, rejectPromise) => {
      resolve = resolvePromise;
      reject = rejectPromise;
    }
  );

  return {
    promise,
    resolve,
    reject
  };
}

// Crear una fecha relativa al escenario base.
function dateAt(seconds = 0) {
  return new Date(
    NOW.getTime() + seconds * 1000
  );
}

// Crear un snapshot con antigüedad exacta.
function createTimedSnapshot(
  stationType,
  {
    ageSeconds = 60,
    checkedAt = NOW,
    maxAgeSeconds = 600,
    source = "mock"
  } = {}
) {
  const reading = structuredClone(
    normalScenario[stationType]
  );

  reading.source = source;

  reading.measuredAt = new Date(
    checkedAt.getTime() -
    ageSeconds * 1000
  ).toISOString();

  reading.receivedAt =
    reading.measuredAt;

  return {
    reading,

    availability: buildStationAvailability({
      stationId: `${stationType}-01`,
      reading,
      checkedAt,
      maxAgeSeconds
    })
  };
}

// ========================================
// 1. EJECUCIÓN CONCURRENTE
// ========================================

for (const firstStation of [
  "soil",
  "weather"
]) {
  test(`Inicia ambas consultas sin esperar a ${firstStation}`, async () => {
    const fixture = createFixture();

    const soilDeferred =
      createDeferred();

    const weatherDeferred =
      createDeferred();

    const started = [];

    const soilService = {
      source: "mock",

      getLatestSnapshot() {
        started.push("soil");

        return soilDeferred.promise;
      }
    };

    const weatherService = {
      source: "mock",

      getLatestSnapshot() {
        started.push("weather");

        return weatherDeferred.promise;
      }
    };

    const service =
      createDashboardService({
        soilService,
        weatherService,

        analysisService:
          fixture.analysisService,

        nowFn: () => new Date(NOW)
      });

    const pending =
      service.getDashboard();

    // Ambas consultas deben haber comenzado
    // antes de resolver cualquiera de ellas.
    assert.deepEqual(
      [...started].sort(),
      ["soil", "weather"]
    );

    assert.equal(
      fixture.calls.analysis.length,
      0
    );

    if (firstStation === "soil") {
      soilDeferred.resolve(
        fixture.soilSnapshot
      );
    } else {
      weatherDeferred.resolve(
        fixture.weatherSnapshot
      );
    }

    // Permitir que continúe la ejecución
    // de las promesas ya resueltas.
    await Promise.resolve();

    // No analizar mientras falte una estación.
    assert.equal(
      fixture.calls.analysis.length,
      0
    );

    if (firstStation === "soil") {
      weatherDeferred.resolve(
        fixture.weatherSnapshot
      );
    } else {
      soilDeferred.resolve(
        fixture.soilSnapshot
      );
    }

    const result = await pending;

    assert.equal(
      fixture.calls.analysis.length,
      1
    );

    assert.strictEqual(
      result.data.soil.reading,
      fixture.soilSnapshot.reading
    );

    assert.strictEqual(
      result.data.weather.reading,
      fixture.weatherSnapshot.reading
    );
  });
}

// ========================================
// 2. CONSISTENCIA TEMPORAL
// ========================================

for (const firstStation of [
  "soil",
  "weather"
]) {
  test(`Sincroniza las fechas cuando ${firstStation} termina primero`, async () => {
    const secondStation =
      firstStation === "soil"
        ? "weather"
        : "soil";

    const snapshots = {
      [firstStation]:
        createTimedSnapshot(
          firstStation,

          {
            checkedAt: dateAt(0),
            ageSeconds: 60
          }
        ),

      [secondStation]:
        createTimedSnapshot(
          secondStation,

          {
            checkedAt: dateAt(4),
            ageSeconds: 60
          }
        )
    };

    const { service } =
      createFixture({
        soilSnapshot: snapshots.soil,

        weatherSnapshot:
          snapshots.weather,

        nowFn: () => dateAt(5),

        useRealAnalyzer: true
      });

    const result =
      await service.getDashboard();

    const expectedDate =
      dateAt(5).toISOString();

    assert.equal(
      result.data.soil.availability.checkedAt,
      expectedDate
    );

    assert.equal(
      result.data.weather.availability.checkedAt,
      expectedDate
    );

    assert.equal(
      result.data.analysis.evaluatedAt,
      expectedDate
    );

    assert.equal(
      result.data[firstStation]
        .availability.ageSeconds,
      65
    );

    assert.equal(
      result.data[secondStation]
        .availability.ageSeconds,
      61
    );

    // Las mediciones originales no cambian.
    for (const stationType of [
      "soil",
      "weather"
    ]) {
      assert.strictEqual(
        result.data[stationType].reading,
        snapshots[stationType].reading
      );
    }
  });
}

test("Distingue evaluatedAt de generatedAt", async () => {
  const dates = [
    dateAt(2),
    dateAt(5)
  ];

  let clockCalls = 0;

  const { service } =
    createFixture({
      nowFn() {
        return dates[clockCalls++];
      },

      useRealAnalyzer: true
    });

  const result =
    await service.getDashboard();

  assert.equal(clockCalls, 2);

  assert.equal(
    result.data.analysis.evaluatedAt,
    dateAt(2).toISOString()
  );

  assert.equal(
    result.meta.generatedAt,
    dateAt(5).toISOString()
  );

  assert.equal(
    result.data.soil.availability.checkedAt,
    result.data.analysis.evaluatedAt
  );

  assert.equal(
    result.data.weather.availability.checkedAt,
    result.data.analysis.evaluatedAt
  );
});

// ========================================
// 3. TRANSICIÓN AVAILABLE A STALE
// ========================================

const ageCases = [
  // Antigüedad inicial, tiempo transcurrido,
  // antigüedad final y estado esperado.

  [599, 0, 599, "available"],
  [599, 1, 600, "available"],
  [599, 2, 601, "stale"],

  [600, 0, 600, "available"],
  [600, 0.001, 600.001, "stale"],
  [600, 1, 601, "stale"],

  [601, 0, 601, "stale"],
  [601, 10, 611, "stale"]
];

for (const stationType of [
  "soil",
  "weather"
]) {
  for (const [
    initialAge,
    elapsed,
    expectedAge,
    expectedStatus
  ] of ageCases) {
    test(`${stationType}: antigüedad ${initialAge}s + ${elapsed}s`, async () => {
      const snapshot =
        createTimedSnapshot(
          stationType,

          {
            ageSeconds: initialAge
          }
        );

      const { service } =
        createFixture({
          [`${stationType}Snapshot`]:
            snapshot,

          nowFn: () =>
            dateAt(elapsed),

          useRealAnalyzer: true
        });

      const result =
        await service.getDashboard();

      const current =
        result.data[stationType];

      assert.equal(
        current.availability.status,
        expectedStatus
      );

      assert.ok(
        Math.abs(
          current.availability.ageSeconds -
          expectedAge
        ) < 1e-9
      );

      assert.strictEqual(
        current.reading,
        snapshot.reading
      );

      const staleAlert =
        result.data.analysis.alerts.some(
          (alert) =>
            alert.ruleId ===
              "RULE-STATION-002" &&

            alert.id.includes(
              `${stationType}-01`
            )
        );

      assert.equal(
        staleAlert,
        expectedStatus === "stale"
      );

      // El snapshot original conserva
      // la antigüedad inicial.
      assert.equal(
        snapshot.availability.ageSeconds,
        initialAge
      );
    });
  }
}

// ========================================
// 4. CONFIGURACIÓN INDEPENDIENTE
// ========================================

for (const [
  soilMaxAgeSeconds,
  weatherMaxAgeSeconds,
  expectedSoil,
  expectedWeather
] of [
  [300, 900, "stale", "available"],
  [900, 300, "available", "stale"],
  [300, 300, "stale", "stale"],
  [900, 900, "available", "available"],
  [600, 600, "available", "available"]
]) {
  test(`Límites independientes: suelo=${soilMaxAgeSeconds}, clima=${weatherMaxAgeSeconds}`, async () => {
    const soilSnapshot =
      createTimedSnapshot("soil", {
        ageSeconds: 600,
        maxAgeSeconds: soilMaxAgeSeconds
      });

    const weatherSnapshot =
      createTimedSnapshot("weather", {
        ageSeconds: 600,
        maxAgeSeconds: weatherMaxAgeSeconds
      });

    const { service } =
      createFixture({
        soilSnapshot,
        weatherSnapshot,

        soilMaxAgeSeconds,
        weatherMaxAgeSeconds,

        useRealAnalyzer: true
      });

    const result =
      await service.getDashboard();

    assert.equal(
      result.data.soil.availability.status,
      expectedSoil
    );

    assert.equal(
      result.data.weather.availability.status,
      expectedWeather
    );

    assert.equal(
      result.data.soil.availability.maxAgeSeconds,
      soilMaxAgeSeconds
    );

    assert.equal(
      result.data.weather.availability.maxAgeSeconds,
      weatherMaxAgeSeconds
    );

    for (const [
      stationType,
      expectedStatus
    ] of [
      ["soil", expectedSoil],
      ["weather", expectedWeather]
    ]) {
      const hasStaleAlert =
        result.data.analysis.alerts.some(
          (alert) =>
            alert.ruleId ===
              "RULE-STATION-002" &&

            alert.id.includes(
              `${stationType}-01`
            )
        );

      assert.equal(
        hasStaleAlert,
        expectedStatus === "stale"
      );
    }
  });
}

// ========================================
// 5. INTEGRIDAD DE SNAPSHOTS
// ========================================

const invalidDashboardSnapshots = [
  [
    "snapshot nulo",
    () => null
  ],

  [
    "snapshot como arreglo",
    () => []
  ],

  [
    "snapshot vacío",
    () => ({})
  ],

  [
    "sin reading",

    (snapshot) => {
      delete snapshot.reading;

      return snapshot;
    }
  ],

  [
    "sin availability",

    (snapshot) => {
      delete snapshot.availability;

      return snapshot;
    }
  ],

  [
    "disponibilidad nula",

    (snapshot) => ({
      ...snapshot,
      availability: null
    })
  ],

  [
    "identificador de disponibilidad incorrecto",

    (snapshot) => {
      snapshot.availability.stationId =
        "unknown-01";

      return snapshot;
    }
  ],

  [
    "límite de antigüedad incompatible",

    (snapshot) => {
      snapshot.availability.maxAgeSeconds =
        100;

      return snapshot;
    }
  ],

  [
    "estado desconocido",

    (snapshot) => {
      snapshot.availability.status =
        "unknown";

      return snapshot;
    }
  ],

  [
    "fecha de verificación inválida",

    (snapshot) => {
      snapshot.availability.checkedAt =
        "invalid";

      return snapshot;
    }
  ],

  [
    "available sin medición",

    (snapshot) => {
      snapshot.reading = null;

      return snapshot;
    }
  ],

  [
    "stale sin medición",

    (snapshot) => {
      snapshot.availability.status =
        "stale";

      snapshot.reading = null;

      return snapshot;
    }
  ],

  [
    "error con medición",

    (snapshot) => {
      snapshot.availability.status =
        "error";

      return snapshot;
    }
  ],

  [
    "unavailable con medición",

    (snapshot) => {
      snapshot.availability.status =
        "unavailable";

      return snapshot;
    }
  ],

  [
    "medición como arreglo",

    (snapshot) => {
      snapshot.reading = [];

      return snapshot;
    }
  ],

  [
    "identificador de medición incorrecto",

    (snapshot) => {
      snapshot.reading.stationId =
        "unknown-01";

      return snapshot;
    }
  ],

  [
    "tipo de estación incorrecto",

    (snapshot) => {
      snapshot.reading.stationType =
        "unknown";

      return snapshot;
    }
  ],

  [
    "fuente de medición incompatible",

    (snapshot) => {
      snapshot.reading.source =
        "supabase";

      return snapshot;
    }
  ],

  [
    "fecha de medición inválida",

    (snapshot) => {
      snapshot.reading.measuredAt =
        "invalid";

      return snapshot;
    }
  ],

  [
    "lastMeasuredAt inconsistente",

    (snapshot) => {
      snapshot.availability.lastMeasuredAt =
        dateAt(-120).toISOString();

      return snapshot;
    }
  ],

  [
    "ageSeconds inconsistente",

    (snapshot) => {
      snapshot.availability.ageSeconds =
        120;

      return snapshot;
    }
  ],

  [
    "ageSeconds negativo",

    (snapshot) => {
      snapshot.availability.ageSeconds =
        -1;

      return snapshot;
    }
  ],

  [
    "ageSeconds no finito",

    (snapshot) => {
      snapshot.availability.ageSeconds =
        Infinity;

      return snapshot;
    }
  ],

  [
    "estado stale incorrecto",

    (snapshot) => {
      snapshot.availability.status =
        "stale";

      return snapshot;
    }
  ]
];

for (const stationType of [
  "soil",
  "weather"
]) {
  for (const [
    name,
    modifySnapshot
  ] of invalidDashboardSnapshots) {
    test(`${stationType}: rechaza ${name}`, async () => {
      const snapshot =
        createTimedSnapshot(
          stationType
        );

      const invalidSnapshot =
        modifySnapshot(snapshot);

      const { service, calls } =
        createFixture({
          [`${stationType}Snapshot`]:
            invalidSnapshot
        });

      await assert.rejects(
        () => service.getDashboard(),

        TypeError
      );

      assertLatestOnly(calls);

      assert.equal(
        calls.analysis.length,
        0
      );
    });
  }
}

// ========================================
// 6. INTEGRIDAD SIN MEDICIONES
// ========================================

for (const stationType of [
  "soil",
  "weather"
]) {
  for (const status of [
    "error",
    "unavailable"
  ]) {
    for (const [
      property,
      value
    ] of [
      ["ageSeconds", 0],

      [
        "lastMeasuredAt",
        NOW.toISOString()
      ]
    ]) {
      test(`${stationType}/${status}: rechaza ${property} inconsistente`, async () => {
        const snapshot =
          createSnapshot(
            stationType,

            { status }
          );

        snapshot.availability[property] =
          value;

        const { service, calls } =
          createFixture({
            [`${stationType}Snapshot`]:
              snapshot
          });

        await assert.rejects(
          () => service.getDashboard(),

          TypeError
        );

        assert.equal(
          calls.analysis.length,
          0
        );

        assertLatestOnly(calls);
      });
    }
  }
}

// ========================================
// 7. REFERENCIAS TEMPORALES INVÁLIDAS
// ========================================

for (const stationType of [
  "soil",
  "weather"
]) {
  test(`${stationType}: rechaza mediciones futuras`, async () => {
    const snapshot =
      createTimedSnapshot(
        stationType
      );

    snapshot.reading.measuredAt =
      dateAt(10).toISOString();

    snapshot.availability.lastMeasuredAt =
      snapshot.reading.measuredAt;

    const { service, calls } =
      createFixture({
        [`${stationType}Snapshot`]:
          snapshot
      });

    await assert.rejects(
      () => service.getDashboard(),

      RangeError
    );

    assert.equal(
      calls.analysis.length,
      0
    );
  });

  test(`${stationType}: rechaza evaluación anterior a la consulta`, async () => {
    const snapshot =
      createTimedSnapshot(
        stationType,

        {
          checkedAt: dateAt(10)
        }
      );

    const { service, calls } =
      createFixture({
        [`${stationType}Snapshot`]:
          snapshot,

        nowFn: () => dateAt(5)
      });

    await assert.rejects(
      () => service.getDashboard(),

      RangeError
    );

    assert.equal(
      calls.analysis.length,
      0
    );
  });
}

// ========================================
// 8. RELOJ INCORRECTO
// ========================================

for (const [
  name,
  invalidDate
] of [
  ["Date inválido", new Date("invalid")],
  ["null", null],
  ["cadena", NOW.toISOString()],
  ["número", 123]
]) {
  test(`Rechaza reloj de evaluación: ${name}`, async () => {
    const { service, calls } =
      createFixture({
        nowFn: () => invalidDate
      });

    await assert.rejects(
      () => service.getDashboard(),

      TypeError
    );

    assert.equal(
      calls.analysis.length,
      0
    );
  });

  test(`Rechaza reloj de generación: ${name}`, async () => {
    let clockCalls = 0;

    const { service, calls } =
      createFixture({
        nowFn() {
          clockCalls++;

          return clockCalls === 1
            ? new Date(NOW)
            : invalidDate;
        }
      });

    await assert.rejects(
      () => service.getDashboard(),

      TypeError
    );

    assert.equal(
      calls.analysis.length,
      1
    );
  });
}

test("Rechaza una fecha de generación anterior a la evaluación", async () => {
  const dates = [
    dateAt(10),
    dateAt(5)
  ];

  let clockCalls = 0;

  const { service, calls } =
    createFixture({
      nowFn: () =>
        dates[clockCalls++]
    });

  await assert.rejects(
    () => service.getDashboard(),

    RangeError
  );

  assert.equal(
    calls.analysis.length,
    1
  );
});

// ========================================
// 9. CONSERVACIÓN DE INFORMACIÓN PARCIAL
// ========================================

for (const failedStation of [
  "soil",
  "weather"
]) {
  const otherStation =
    failedStation === "soil"
      ? "weather"
      : "soil";

  for (const otherStatus of [
    "available",
    "stale",
    "unavailable"
  ]) {
    test(`Conserva ${otherStation}=${otherStatus} ante fallo de ${failedStation}`, async () => {
      const snapshots = {
        [failedStation]:
          createSnapshot(
            failedStation,

            {
              status: "error"
            }
          ),

        [otherStation]:
          createSnapshot(
            otherStation,

            {
              status: otherStatus
            }
          )
      };

      const { service, calls } =
        createFixture({
          soilSnapshot:
            snapshots.soil,

          weatherSnapshot:
            snapshots.weather,

          nowFn: () => dateAt(5),

          useRealAnalyzer: true
        });

      const result =
        await service.getDashboard();

      const failed =
        result.data[failedStation];

      const successful =
        result.data[otherStation];

      assert.equal(
        failed.reading,
        null
      );

      assert.equal(
        failed.availability.status,
        "error"
      );

      assert.equal(
        failed.availability.ageSeconds,
        null
      );

      assert.equal(
        successful.availability.status,
        otherStatus
      );

      assert.strictEqual(
        successful.reading,
        snapshots[otherStation].reading
      );

      const errors =
        result.data.analysis.alerts.filter(
          (alert) =>
            alert.ruleId ===
            "RULE-STATION-007"
        );

      assert.equal(
        errors.length,
        1
      );

      assert.ok(
        errors[0].id.includes(
          `${failedStation}-01`
        )
      );

      assertLatestOnly(calls);

      assert.equal(
        calls.analysis.length,
        1
      );
    });
  }
}

test("Dos errores de estación no consultan el reloj ni ejecutan el análisis", async () => {
  let clockCalls = 0;

  const { service, calls } =
    createFixture({
      soilStatus: "error",
      weatherStatus: "error",

      nowFn() {
        clockCalls++;

        throw new Error(
          "No debería ejecutar el reloj."
        );
      }
    });

  await assert.rejects(
    () => service.getDashboard(),

    {
      name: "ProviderError",

      code:
        PROVIDER_ERROR_CODES.CONNECTION_ERROR
    }
  );

  assert.equal(clockCalls, 0);

  assert.equal(
    calls.analysis.length,
    0
  );

  assertLatestOnly(calls);
});

// ========================================
// 10. SOLICITUDES SIMULTÁNEAS
// ========================================

test("Las solicitudes concurrentes mantienen sus mediciones independientes", async () => {
  const soilSnapshots = [
    createTimedSnapshot("soil", {
      ageSeconds: 60
    }),

    createTimedSnapshot("soil", {
      ageSeconds: 120
    })
  ];

  const weatherSnapshots = [
    createTimedSnapshot("weather", {
      ageSeconds: 60
    }),

    createTimedSnapshot("weather", {
      ageSeconds: 120
    })
  ];

  soilSnapshots[0].reading.id =
    "soil-test-1";

  soilSnapshots[1].reading.id =
    "soil-test-2";

  weatherSnapshots[0].reading.id =
    "weather-test-1";

  weatherSnapshots[1].reading.id =
    "weather-test-2";

  const soilDeferred = [
    createDeferred(),
    createDeferred()
  ];

  const weatherDeferred = [
    createDeferred(),
    createDeferred()
  ];

  let soilCalls = 0;
  let weatherCalls = 0;

  const analysisCalls = [];

  const service =
    createDashboardService({
      soilService: {
        source: "mock",

        getLatestSnapshot() {
          return soilDeferred[
            soilCalls++
          ].promise;
        }
      },

      weatherService: {
        source: "mock",

        getLatestSnapshot() {
          return weatherDeferred[
            weatherCalls++
          ].promise;
        }
      },

      analysisService: {
        source: "mock",

        analyze(options) {
          analysisCalls.push(options);

          return {
            soilId:
              options.soil.reading.id,

            weatherId:
              options.weather.reading.id
          };
        }
      },

      nowFn: () => new Date(NOW)
    });

  // Iniciar dos solicitudes sin esperar.
  const first =
    service.getDashboard();

  const second =
    service.getDashboard();

  assert.equal(soilCalls, 2);
  assert.equal(weatherCalls, 2);

  // Resolver primero la segunda solicitud.
  soilDeferred[1].resolve(
    soilSnapshots[1]
  );

  weatherDeferred[1].resolve(
    weatherSnapshots[1]
  );

  const secondResult =
    await second;

  assert.equal(
    secondResult.data.analysis.soilId,
    "soil-test-2"
  );

  assert.equal(
    secondResult.data.analysis.weatherId,
    "weather-test-2"
  );

  assert.equal(
    analysisCalls.length,
    1
  );

  // Resolver después la primera solicitud.
  soilDeferred[0].resolve(
    soilSnapshots[0]
  );

  weatherDeferred[0].resolve(
    weatherSnapshots[0]
  );

  const firstResult =
    await first;

  assert.equal(
    firstResult.data.analysis.soilId,
    "soil-test-1"
  );

  assert.equal(
    firstResult.data.analysis.weatherId,
    "weather-test-1"
  );

  assert.equal(
    analysisCalls.length,
    2
  );

  // Verificar que cada análisis recibió
  // los objetos de su propia respuesta.
  assert.strictEqual(
    analysisCalls[0].soil,
    secondResult.data.soil
  );

  assert.strictEqual(
    analysisCalls[1].soil,
    firstResult.data.soil
  );

  assert.strictEqual(
    analysisCalls[0].weather,
    secondResult.data.weather
  );

  assert.strictEqual(
    analysisCalls[1].weather,
    firstResult.data.weather
  );
});

// ========================================
// 11. RECUPERACIÓN DESPUÉS DE UN FALLO
// ========================================

test("Una solicitud fallida no afecta solicitudes posteriores", async () => {
  let soilCalls = 0;
  let weatherCalls = 0;

  const fixture = createFixture({
    useRealAnalyzer: true
  });

  const service =
    createDashboardService({
      soilService: {
        source: "mock",

        async getLatestSnapshot() {
          soilCalls++;

          return soilCalls === 1
            ? createSnapshot("soil", {
                status: "error"
              })

            : fixture.soilSnapshot;
        }
      },

      weatherService: {
        source: "mock",

        async getLatestSnapshot() {
          weatherCalls++;

          return weatherCalls === 1
            ? createSnapshot("weather", {
                status: "error"
              })

            : fixture.weatherSnapshot;
        }
      },

      analysisService:
        fixture.analysisService,

      nowFn: () => new Date(NOW)
    });

  await assert.rejects(
    () => service.getDashboard(),

    {
      code:
        PROVIDER_ERROR_CODES.CONNECTION_ERROR
    }
  );

  const result =
    await service.getDashboard();

  assert.equal(
    result.data.soil.availability.status,
    "available"
  );

  assert.equal(
    result.data.weather.availability.status,
    "available"
  );

  assert.equal(soilCalls, 2);
  assert.equal(weatherCalls, 2);

  assert.equal(
    fixture.calls.analysis.length,
    1
  );

  assert.equal(
    result.data.analysis.alerts.some(
      (alert) =>
        alert.ruleId ===
        "RULE-STATION-007"
    ),

    false
  );
});