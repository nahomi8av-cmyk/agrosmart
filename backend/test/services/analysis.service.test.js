import test from "node:test";
import assert from "node:assert/strict";

import {
  readFile
} from "node:fs/promises";

import {
  createAnalysisService
} from "../../src/services/analysis.service.js";

import {
  analyzeMeasurements
} from "../../src/intelligence/engine.js";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

import {
  buildStationAvailability
} from "../../src/utils/station-availability.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const STATIONS = [
  "soil",
  "weather"
];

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

// ========================================
// CREACIÓN DE SNAPSHOTS
// ========================================

function createSnapshot(
  stationType,
  {
    source = "mock",
    status = "available",
    maxAgeSeconds = 600,
    checkedAt = NOW
  } = {}
) {
  const stationId =
    `${stationType}-01`;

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
        : 60;

    reading.measuredAt = new Date(
      checkedAt.getTime() -
      ageSeconds * 1000
    ).toISOString();

    reading.receivedAt =
      reading.measuredAt;
  }

  const availability =
    buildStationAvailability({
      stationId,
      reading,
      checkedAt,
      maxAgeSeconds,

      hasError:
        status === "error"
    });

  assert.equal(
    availability.status,
    status
  );

  return {
    reading,
    availability
  };
}

function createSnapshots({
  source = "mock",
  soilStatus = "available",
  weatherStatus = "available",
  soilMaxAgeSeconds = 600,
  weatherMaxAgeSeconds = 600
} = {}) {
  return {
    soil: createSnapshot("soil", {
      source,
      status: soilStatus,
      maxAgeSeconds: soilMaxAgeSeconds
    }),

    weather: createSnapshot("weather", {
      source,
      status: weatherStatus,
      maxAgeSeconds: weatherMaxAgeSeconds
    })
  };
}

// ========================================
// ENTORNO CON MOTOR SIMULADO
// ========================================

function createFixture({
  source = "mock",
  soilMaxAgeSeconds = 600,
  weatherMaxAgeSeconds = 600,
  maxStationTimeSkewSeconds = 300,
  nowFn = () => new Date(NOW),
  error = null
} = {}) {
  const calls = [];

  const result = {
    testResult: true
  };

  function analyzer(options) {
    calls.push(options);

    if (error) {
      throw error;
    }

    return result;
  }

  const service =
    createAnalysisService({
      source,
      soilMaxAgeSeconds,
      weatherMaxAgeSeconds,
      maxStationTimeSkewSeconds,
      nowFn,
      analyzer
    });

  return {
    service,
    calls,
    result
  };
}

// ========================================
// INTERFAZ Y CONFIGURACIÓN
// ========================================

for (const source of [
  "mock",
  "supabase"
]) {
  test(`${source}: expone una interfaz inmutable`, () => {
    const service =
      createAnalysisService({
        source
      });

    assert.equal(
      service.source,
      source
    );

    assert.equal(
      typeof service.analyze,
      "function"
    );

    assert.equal(
      Object.isFrozen(service),
      true
    );

    assert.deepEqual(
      Object.keys(service).sort(),

      ["source", "analyze"].sort()
    );
  });
}

test("Crear el servicio no ejecuta el motor inteligente", () => {
  const { calls } =
    createFixture();

  assert.equal(
    calls.length,
    0
  );
});

// ========================================
// SELECCIÓN DE REFERENCIAS
// ========================================

for (const [
  source,
  referenceMode,
  spatiallyCompatible
] of [
  ["mock", "demo", true],

  ["supabase", "validated", false]
]) {
  test(`${source}: selecciona las referencias correctas`, () => {
    const { service, calls } =
      createFixture({
        source
      });

    service.analyze(
      createSnapshots({
        source
      })
    );

    assert.equal(
      calls.length,
      1
    );

    const { plantConfig } =
      calls[0];

    assert.deepEqual(
      plantConfig,
      getPlantConfig(source)
    );

    assert.equal(
      plantConfig.referenceMode,
      referenceMode
    );

    assert.equal(
      plantConfig.stationCompatibility
        .spatiallyCompatible,

      spatiallyCompatible
    );
  });
}

// ========================================
// DELEGACIÓN AL MOTOR INTELIGENTE
// ========================================

for (const source of [
  "mock",
  "supabase"
]) {
  test(`${source}: entrega exactamente las mismas mediciones`, () => {
    const { service, calls, result } =
      createFixture({
        source
      });

    const snapshots =
      createSnapshots({
        source
      });

    const response =
      service.analyze(snapshots);

    assert.equal(
      calls.length,
      1
    );

    // Verificar identidad de los objetos.
    assert.strictEqual(
      calls[0].soil,

      snapshots.soil.reading
    );

    assert.strictEqual(
      calls[0].weather,

      snapshots.weather.reading
    );

    assert.deepEqual(
      calls[0].stationStatuses,

      {
        soil: "available",
        weather: "available"
      }
    );

    // El servicio no reconstruye el resultado.
    assert.strictEqual(
      response,
      result
    );
  });
}

test("Delega los parámetros temporales configurados", () => {
  const { service, calls } =
    createFixture({
      soilMaxAgeSeconds: 300,
      weatherMaxAgeSeconds: 900,
      maxStationTimeSkewSeconds: 120
    });

  const snapshots =
    createSnapshots({
      soilMaxAgeSeconds: 300,
      weatherMaxAgeSeconds: 900
    });

  service.analyze(snapshots);

  assert.equal(
    calls[0].soilMaxAgeSeconds,
    300
  );

  assert.equal(
    calls[0].weatherMaxAgeSeconds,
    900
  );

  assert.equal(
    calls[0].maxStationTimeSkewSeconds,
    120
  );
});

// ========================================
// COMBINACIONES DE DISPONIBILIDAD
// ========================================

const statuses = [
  "available",
  "stale",
  "unavailable",
  "error"
];

for (const soilStatus of statuses) {
  for (const weatherStatus of statuses) {
    test(`Delega suelo=${soilStatus}, clima=${weatherStatus}`, () => {
      const { service, calls } =
        createFixture();

      const snapshots =
        createSnapshots({
          soilStatus,
          weatherStatus
        });

      service.analyze(snapshots);

      assert.equal(
        calls.length,
        1
      );

      assert.strictEqual(
        calls[0].soil,

        snapshots.soil.reading
      );

      assert.strictEqual(
        calls[0].weather,

        snapshots.weather.reading
      );

      assert.deepEqual(
        calls[0].stationStatuses,

        {
          soil: soilStatus,
          weather: weatherStatus
        }
      );
    });
  }
}

// ========================================
// MOTOR INTELIGENTE REAL
// ========================================

for (const source of [
  "mock",
  "supabase"
]) {
  for (const soilStatus of statuses) {
    for (const weatherStatus of statuses) {
      test(`${source}: motor real, suelo=${soilStatus}, clima=${weatherStatus}`, () => {
        const service =
          createAnalysisService({
            source,

            nowFn:
              () => new Date(NOW)
          });

        const snapshots =
          createSnapshots({
            source,
            soilStatus,
            weatherStatus
          });

        const result =
          service.analyze(snapshots);

        // Comparar con la ejecución directa
        // del motor inteligente.
        const expected =
          analyzeMeasurements({
            soil: snapshots.soil.reading,

            weather:
              snapshots.weather.reading,

            evaluatedAt:
              NOW.toISOString(),

            plantConfig:
              getPlantConfig(source),

            soilMaxAgeSeconds: 600,

            weatherMaxAgeSeconds: 600,

            maxStationTimeSkewSeconds: 300,

            stationStatuses: {
              soil: soilStatus,
              weather: weatherStatus
            }
          });

        assert.deepEqual(
          result,
          expected
        );

        if (source === "supabase") {
  assert.equal(
    result.referenceMode,

    snapshots.soil.reading !== null ||
    snapshots.weather.reading !== null

      ? "validated"

      : "unavailable"
  );
}

        const withoutReadings =
          snapshots.soil.reading === null &&
          snapshots.weather.reading === null;

        if (withoutReadings) {
          assert.equal(
            result.dataStatus,
            "unavailable"
          );

          assert.equal(
            result.overallStatus,
            "insufficient_data"
          );
        }

        const expectedErrors = [
          soilStatus,
          weatherStatus
        ].filter(
          (status) =>
            status === "error"
        ).length;

        assert.equal(
          result.alerts.filter(
            (alert) =>
              alert.ruleId ===
              "RULE-STATION-007"
          ).length,

          expectedErrors
        );
      });
    }
  }
}

// ========================================
// REFERENCIA TEMPORAL
// ========================================

test("Utiliza el reloj interno cuando no se proporciona evaluatedAt", () => {
  let clockCalls = 0;

  const { service, calls } =
    createFixture({
      nowFn: () => {
        clockCalls++;

        return new Date(NOW);
      }
    });

  service.analyze(
    createSnapshots()
  );

  assert.equal(
    clockCalls,
    1
  );

  assert.equal(
    calls[0].evaluatedAt,

    NOW.toISOString()
  );
});

test("Utiliza una fecha explícita sin consultar el reloj", () => {
  const { service, calls } =
    createFixture({
      nowFn: () => {
        throw new Error(
          "No debería consultar el reloj."
        );
      }
    });

  const evaluatedAt = new Date(
    NOW.getTime() + 1000
  ).toISOString();

  service.analyze({
    ...createSnapshots(),
    evaluatedAt
  });

  assert.equal(
    calls[0].evaluatedAt,
    evaluatedAt
  );
});

test("Normaliza la fecha explícita a UTC", () => {
  const snapshots =
    createSnapshots();

  const { service, calls } =
    createFixture();

  service.analyze({
    ...snapshots,

    evaluatedAt:
      "2026-12-02T08:01:00-06:00"
  });

  assert.equal(
    calls[0].evaluatedAt,
    "2026-12-02T14:01:00.000Z"
  );
});

for (const [name, evaluatedAt] of [
  ["null", null],

  ["cadena vacía", ""],

  ["fecha inválida", "invalid"],

  [
    "sin zona horaria",
    "2026-12-02T14:01:00"
  ],

  ["número", 123],

  ["objeto Date", new Date(NOW)]
]) {
  test(`Rechaza fecha explícita: ${name}`, () => {
    const { service, calls } =
      createFixture();

    assert.throws(
      () => service.analyze({
        ...createSnapshots(),
        evaluatedAt
      }),

      RangeError
    );

    assert.equal(
      calls.length,
      0
    );
  });
}

for (const [name, value] of [
  ["Date inválido", new Date("invalid")],
  ["null", null],
  ["cadena", NOW.toISOString()],
  ["número", 123]
]) {
  test(`Rechaza reloj interno incorrecto: ${name}`, () => {
    const { service, calls } =
      createFixture({
        nowFn: () => value
      });

    assert.throws(
      () => service.analyze(
        createSnapshots()
      ),

      TypeError
    );

    assert.equal(
      calls.length,
      0
    );
  });
}

for (const stationType of STATIONS) {
  test(`${stationType}: rechaza evaluación anterior a la verificación`, () => {
    const { service, calls } =
      createFixture();

    const snapshots =
      createSnapshots();

    snapshots[stationType] =
      createSnapshot(
        stationType,

        {
          checkedAt: new Date(
            NOW.getTime() + 1000
          )
        }
      );

    assert.throws(
      () => service.analyze({
        ...snapshots,

        evaluatedAt:
          NOW.toISOString()
      }),

      RangeError
    );

    assert.equal(
      calls.length,
      0
    );
  });
}

// ========================================
// CONFIGURACIÓN INCORRECTA
// ========================================

for (const source of [
  undefined,
  null,
  "",
  "unknown",
  "MOCK",
  "constructor",
  123,
  []
]) {
  test(`Rechaza fuente incorrecta: ${String(source)}`, () => {
    assert.throws(
      () => createAnalysisService({
        source
      }),

      TypeError
    );
  });
}

for (const parameter of [
  "soilMaxAgeSeconds",
  "weatherMaxAgeSeconds",
  "maxStationTimeSkewSeconds"
]) {
  for (const value of [
    0,
    -1,
    2.5,
    "600",
    null,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1
  ]) {
    test(`Rechaza ${parameter}=${String(value)}`, () => {
      assert.throws(
        () => createAnalysisService({
          source: "mock",

          [parameter]: value
        }),

        TypeError
      );
    });
  }
}

for (const parameter of [
  "nowFn",
  "analyzer"
]) {
  for (const value of [
    null,
    123,
    "invalid",
    {}
  ]) {
    test(`Rechaza ${parameter} incorrecto: ${String(value)}`, () => {
      assert.throws(
        () => createAnalysisService({
          source: "mock",

          [parameter]: value
        }),

        TypeError
      );
    });
  }
}

// ========================================
// SNAPSHOTS INCORRECTOS
// ========================================

const invalidSnapshotCases = [
  [
    "snapshot ausente",

    () => undefined
  ],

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
    "disponibilidad como arreglo",

    (snapshot) => ({
      ...snapshot,
      availability: []
    })
  ],

  [
    "identificador incorrecto",

    (snapshot) => {
      snapshot.availability.stationId =
        "unknown-01";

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
    "antigüedad máxima incompatible",

    (snapshot) => {
      snapshot.availability.maxAgeSeconds =
        100;

      return snapshot;
    }
  ],

  [
    "fecha de verificación incorrecta",

    (snapshot) => {
      snapshot.availability.checkedAt =
        "invalid";

      return snapshot;
    }
  ],

  [
    "estado available sin medición",

    (snapshot) => {
      snapshot.reading = null;

      return snapshot;
    }
  ],

  [
    "estado stale sin medición",

    (snapshot) => {
      snapshot.availability.status =
        "stale";

      snapshot.reading = null;

      return snapshot;
    }
  ],

  [
    "estado error con medición",

    (snapshot) => {
      snapshot.availability.status =
        "error";

      return snapshot;
    }
  ],

  [
    "estado unavailable con medición",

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
    "medición de otra estación",

    (snapshot) => {
      snapshot.reading.stationType =
        "unknown";

      return snapshot;
    }
  ],

  [
    "identificador de medición incompatible",

    (snapshot) => {
      snapshot.reading.stationId =
        "unknown-01";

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
    "disponibilidad de otra medición",

    (snapshot) => {
      snapshot.availability.lastMeasuredAt =
        "2000-01-01T00:00:00.000Z";

      return snapshot;
    }
  ],

  [
    "antigüedad negativa",

    (snapshot) => {
      snapshot.availability.ageSeconds =
        -1;

      return snapshot;
    }
  ],

  [
    "antigüedad no finita",

    (snapshot) => {
      snapshot.availability.ageSeconds =
        Infinity;

      return snapshot;
    }
  ]
];

for (const stationType of STATIONS) {
  for (const [
    name,
    modifySnapshot
  ] of invalidSnapshotCases) {
    test(`${stationType}: rechaza ${name}`, () => {
      const { service, calls } =
        createFixture();

      const snapshots =
        createSnapshots();

      snapshots[stationType] =
        modifySnapshot(
          snapshots[stationType]
        );

      assert.throws(
        () => service.analyze(
          snapshots
        ),

        TypeError
      );

      assert.equal(
        calls.length,
        0
      );
    });
  }
}

// ========================================
// CONSISTENCIA SIN MEDICIONES
// ========================================

for (const stationType of STATIONS) {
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
      test(`${stationType}/${status}: rechaza ${property} distinto de null`, () => {
        const { service, calls } =
          createFixture();

        const snapshots =
          createSnapshots();

        snapshots[stationType] =
          createSnapshot(
            stationType,
            { status }
          );

        snapshots[stationType]
          .availability[property] =
            value;

        assert.throws(
          () => service.analyze(
            snapshots
          ),

          TypeError
        );

        assert.equal(
          calls.length,
          0
        );
      });
    }
  }
}

// ========================================
// PROPAGACIÓN DE ERRORES
// ========================================

for (const error of [
  new Error(
    "Error inesperado."
  ),

  new TypeError(
    "Error de clasificación."
  ),

  new RangeError(
    "Error temporal."
  )
]) {
  test(`Propaga el error original del motor: ${error.name}`, () => {
    const { service, calls } =
      createFixture({
        error
      });

    assert.throws(
      () => service.analyze(
        createSnapshots()
      ),

      (receivedError) =>
        receivedError === error
    );

    assert.equal(
      calls.length,
      1
    );
  });
}

// ========================================
// INTEGRIDAD E INDEPENDENCIA
// ========================================

test("No modifica los snapshots recibidos", () => {
  const snapshots =
    createSnapshots();

  const original =
    structuredClone(snapshots);

  const service =
    createAnalysisService({
      source: "mock",

      nowFn: () => new Date(NOW)
    });

  service.analyze(snapshots);

  assert.deepEqual(
    snapshots,
    original
  );
});

test("Cada solicitud ejecuta un nuevo análisis", () => {
  const { service, calls } =
    createFixture();

  const first =
    createSnapshots();

  const second =
    createSnapshots({
      soilStatus: "error"
    });

  service.analyze(first);
  service.analyze(second);

  assert.equal(
    calls.length,
    2
  );

  assert.strictEqual(
    calls[0].soil,
    first.soil.reading
  );

  assert.equal(
    calls[1].soil,
    null
  );

  assert.equal(
    calls[1].stationStatuses.soil,
    "error"
  );
});

test("Rechaza una solicitud sin snapshots", () => {
  const { service, calls } =
    createFixture();

  assert.throws(
    () => service.analyze(),

    TypeError
  );

  assert.equal(
    calls.length,
    0
  );
});