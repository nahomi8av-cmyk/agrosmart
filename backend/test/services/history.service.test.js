import test from "node:test";
import assert from "node:assert/strict";

import {
  createHistoryService
} from "../../src/services/history.service.js";

import {
  MEASUREMENTS_CONFIG
} from "../../src/config/measurements.config.js";

import {
  ValidationError
} from "../../src/utils/validators.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const NOW = new Date(
  "2026-12-05T12:00:00.000Z"
);

const STATION_TYPES = [
  "soil",
  "weather"
];

const SOURCES = [
  "mock",
  "supabase"
];

// ========================================
// REGISTROS NORMALIZADOS
// ========================================

function createReading({
  stationType = "soil",
  source = "mock",
  index = 0,
  value = 20,
  overrides = {}
} = {}) {
  const configuration =
    MEASUREMENTS_CONFIG[stationType];

  const measurements = Object.fromEntries(
    Object.keys(configuration)
      .map((variable) => [
        variable,
        value
      ])
  );

  const units = Object.fromEntries(
    Object.entries(configuration)
      .map(([variable, config]) => [
        variable,
        config.unit
      ])
  );

  const quality = Object.fromEntries(
    Object.keys(configuration)
      .map((variable) => [
        variable,
        "valid"
      ])
  );

  // Mantener el pH dentro de su rango.
  if (stationType === "soil") {
    measurements.ph = 7;
  }

  const measuredAt = new Date(
    Date.parse("2026-12-05T10:00:00Z") +
    index * 300000
  ).toISOString();

  return {
    id: `${stationType}-${source}-${index + 1}`,
    stationId: `${stationType}-01`,
    stationType,
    measuredAt,
    receivedAt: measuredAt,
    source,
    measurements,
    units,
    quality,
    ...overrides
  };
}

function createRecords(
  stationType,
  source,
  count
) {
  return Array.from(
    { length: count },

    (_, index) => createReading({
      stationType,
      source,
      index,
      value: 20 + index
    })
  );
}

// ========================================
// REPOSITORIO SIMULADO
// ========================================

function createFixture({
  stationType = "soil",
  source = "mock",

  result = {
    records: [],
    truncated: false
  },

  error = null,

  nowFn = () => new Date(NOW)
} = {}) {
  const calls = [];

  const repository = {
    source,

    async getHistoryPage(query) {
      calls.push(query);

      if (error) {
        throw error;
      }

      return result;
    }
  };

  const service = createHistoryService({
    stationType,
    repository,
    nowFn
  });

  return {
    service,
    repository,
    calls
  };
}

function assertProviderError(
  code,
  stationType,
  source
) {
  return (error) => {
    assert.ok(error instanceof ProviderError);
    assert.equal(error.code, code);

    if (stationType !== undefined) {
      assert.equal(
        error.stationType,
        stationType
      );
    }

    if (source !== undefined) {
      assert.equal(
        error.source,
        source
      );
    }

    return true;
  };
}

// ========================================
// PERIODOS Y METADATOS
// ========================================

const periodCases = [
  {
    name: "predeterminado",
    query: {},
    period: "24h",
    from: "2026-12-04T12:00:00.000Z",
    to: NOW.toISOString(),
    limit: 500
  },

  {
    name: "24 horas",
    query: {
      period: "24h",
      limit: "100"
    },
    period: "24h",
    from: "2026-12-04T12:00:00.000Z",
    to: NOW.toISOString(),
    limit: 100
  },

  {
    name: "7 días",
    query: {
      period: "7d"
    },
    period: "7d",
    from: "2026-11-28T12:00:00.000Z",
    to: NOW.toISOString(),
    limit: 500
  },

  {
    name: "30 días",
    query: {
      period: "30d",
      limit: "1000"
    },
    period: "30d",
    from: "2026-11-05T12:00:00.000Z",
    to: NOW.toISOString(),
    limit: 1000
  },

  {
    name: "personalizado con zona horaria",
    query: {
      period: "custom",
      from: "2026-12-04T06:00:00-06:00",
      to: "2026-12-05T06:00:00-06:00",
      limit: "50"
    },
    period: "custom",
    from: "2026-12-04T12:00:00.000Z",
    to: NOW.toISOString(),
    limit: 50
  }
];

for (const stationType of STATION_TYPES) {
  for (const source of SOURCES) {
    for (const scenario of periodCases) {
      test(`${stationType}/${source}: periodo ${scenario.name}`, async () => {
        const { service, calls } =
          createFixture({
            stationType,
            source
          });

        const result =
          await service.getHistory(
            scenario.query
          );

        assert.deepEqual(
          result,

          {
            data: {
              stationType,
              records: [],
              statistics: []
            },

            meta: {
              source,
              generatedAt: NOW.toISOString(),
              period: scenario.period,
              from: scenario.from,
              to: scenario.to,
              limit: scenario.limit,
              returnedCount: 0,
              truncated: false,
              statisticsScope: "returned_records"
            }
          }
        );

        assert.deepEqual(calls, [
          {
            from: scenario.from,
            to: scenario.to,
            limit: scenario.limit
          }
        ]);
      });
    }
  }
}

// ========================================
// HISTORIALES CON REGISTROS
// ========================================

const historyCases = [
  [1, 5, false],
  [3, 5, false],
  [5, 5, false],
  [5, 5, true]
];

for (const stationType of STATION_TYPES) {
  for (const source of SOURCES) {
    for (const [
      count,
      limit,
      truncated
    ] of historyCases) {
      test(`${stationType}/${source}: ${count} registros, truncated=${truncated}`, async () => {
        const records = createRecords(
          stationType,
          source,
          count
        );

        const original =
          structuredClone(records);

        const { service, calls } =
          createFixture({
            stationType,
            source,

            result: {
              records,
              truncated
            }
          });

        const result =
          await service.getHistory({
            limit
          });

        assert.deepEqual(
          result.data.records,
          original
        );

        assert.equal(
          result.meta.returnedCount,
          count
        );

        assert.equal(
          result.meta.truncated,
          truncated
        );

        assert.equal(
          result.meta.statisticsScope,
          "returned_records"
        );

        assert.equal(
          result.data.statistics.length,
          stationType === "soil" ? 7 : 6
        );

        const variable =
          stationType === "soil"
            ? "soilTemperature"
            : "airTemperature";

        const statistic =
          result.data.statistics.find(
            (item) =>
              item.variable === variable
          );

        assert.equal(statistic.min, 20);
        assert.equal(statistic.max, 20 + count - 1);

        const expectedAverage =
          20 + (count - 1) / 2;

        assert.ok(
          Math.abs(
            statistic.average -
            expectedAverage
          ) < 1e-10
        );

        assert.equal(
          statistic.validCount,
          count
        );

        assert.equal(
          statistic.discardedCount,
          0
        );

        for (const item of result.data.statistics) {
          assert.equal(
            item.validCount +
            item.discardedCount,

            count
          );
        }

        assert.equal(calls.length, 1);
        assert.deepEqual(records, original);
      });
    }
  }
}

// ========================================
// CALIDAD DE MEDICIONES
// ========================================

for (const stationType of STATION_TYPES) {
  for (const source of SOURCES) {
    test(`${stationType}/${source}: estadísticas con calidad mixta`, async () => {
      const records = createRecords(
        stationType,
        source,
        5
      );

      const variable =
        stationType === "soil"
          ? "soilTemperature"
          : "airTemperature";

      records[1].measurements[variable] = null;
      records[1].quality[variable] = "missing";

      records[3].measurements[variable] = 999;
      records[3].quality[variable] = "invalid";

      const { service } = createFixture({
        stationType,
        source,

        result: {
          records,
          truncated: true
        }
      });

      const result =
        await service.getHistory({
          limit: 5
        });

      const statistic =
        result.data.statistics.find(
          (item) =>
            item.variable === variable
        );

      // Valores utilizables: 20, 22 y 24.
      assert.equal(statistic.min, 20);
      assert.equal(statistic.max, 24);

      assert.ok(
        Math.abs(statistic.average - 22)
          < 1e-10
      );

      assert.equal(statistic.validCount, 3);
      assert.equal(statistic.discardedCount, 2);

      assert.equal(result.meta.returnedCount, 5);
      assert.equal(result.meta.truncated, true);
    });
  }
}

// ========================================
// VALIDACIÓN ANTES DE CONSULTAR
// ========================================

const invalidQueries = [
  [
    "periodo inválido",
    { period: "year" },
    "INVALID_PARAMETER"
  ],

  [
    "límite cero",
    { limit: 0 },
    "INVALID_PARAMETER"
  ],

  [
    "límite superior",
    { limit: 1001 },
    "INVALID_PARAMETER"
  ],

  [
    "límite decimal",
    { limit: 2.5 },
    "INVALID_PARAMETER"
  ],

  [
    "parámetros repetidos",
    { period: ["24h", "7d"] },
    "INVALID_PARAMETER"
  ],

  [
    "parámetro desconocido",
    { offset: 10 },
    "INVALID_PARAMETER"
  ],

  [
    "custom sin fechas",
    { period: "custom" },
    "INVALID_PARAMETER"
  ],

  [
    "periodo incompatible",
    {
      period: "7d",
      from: "2026-12-04T12:00:00Z"
    },
    "INVALID_PARAMETER"
  ],

  [
    "fecha incorrecta",
    {
      period: "custom",
      from: "invalid",
      to: NOW.toISOString()
    },
    "INVALID_DATE_RANGE"
  ],

  [
    "fechas iguales",
    {
      period: "custom",
      from: NOW.toISOString(),
      to: NOW.toISOString()
    },
    "INVALID_DATE_RANGE"
  ],

  [
    "periodo demasiado largo",
    {
      period: "custom",
      from: "2026-10-01T00:00:00Z",
      to: NOW.toISOString()
    },
    "INVALID_DATE_RANGE"
  ]
];

for (const stationType of STATION_TYPES) {
  for (const [
    name,
    query,
    code
  ] of invalidQueries) {
    test(`${stationType}: rechaza ${name} sin consultar`, async () => {
      const { service, calls } =
        createFixture({
          stationType,
          source: "supabase"
        });

      await assert.rejects(
        () => service.getHistory(query),

        (error) => {
          assert.ok(
            error instanceof ValidationError
          );

          assert.equal(error.code, code);

          return true;
        }
      );

      assert.equal(calls.length, 0);
    });
  }
}

// ========================================
// RESPUESTAS INCORRECTAS DEL REPOSITORIO
// ========================================

for (const stationType of STATION_TYPES) {
  const records = createRecords(
    stationType,
    "supabase",
    6
  );

  const invalidResults = [
    ["respuesta nula", null],

    ["respuesta como arreglo", []],

    ["respuesta vacía", {}],

    [
      "registros nulos",
      {
        records: null,
        truncated: false
      }
    ],

    [
      "registros incorrectos",
      {
        records: {},
        truncated: false
      }
    ],

    [
      "truncamiento ausente",
      {
        records: []
      }
    ],

    [
      "truncamiento no booleano",
      {
        records: [],
        truncated: "false"
      }
    ],

    [
      "límite excedido",
      {
        records,
        truncated: false
      }
    ],

    [
      "truncamiento inconsistente",
      {
        records: records.slice(0, 3),
        truncated: true
      }
    ],

    [
      "truncamiento sin registros",
      {
        records: [],
        truncated: true
      }
    ],

    [
      "registro nulo",
      {
        records: [null],
        truncated: false
      }
    ],

    [
      "registro de otra estación",
      {
        records: [
          {
            ...records[0],

            stationType:
              stationType === "soil"
                ? "weather"
                : "soil"
          }
        ],

        truncated: false
      }
    ],

    [
      "identificador de estación incorrecto",
      {
        records: [
          {
            ...records[0],
            stationId: "unknown-01"
          }
        ],

        truncated: false
      }
    ],

    [
      "registro de otra fuente",
      {
        records: [
          {
            ...records[0],
            source: "mock"
          }
        ],

        truncated: false
      }
    ]
  ];

  for (const [name, result] of invalidResults) {
    test(`${stationType}: rechaza ${name}`, async () => {
      const { service, calls } =
        createFixture({
          stationType,
          source: "supabase",
          result
        });

      await assert.rejects(
        () => service.getHistory({
          limit: 5
        }),

        assertProviderError(
          "INVALID_DATA",
          stationType,
          "supabase"
        )
      );

      assert.equal(calls.length, 1);
    });
  }
}

// ========================================
// PROPAGACIÓN DE ERRORES
// ========================================

for (const stationType of STATION_TYPES) {
  for (const code of Object.values(
    PROVIDER_ERROR_CODES
  )) {
    test(`${stationType}: propaga ${code}`, async () => {
      const expectedError =
        new ProviderError(
          code,
          "Error simulado.",
          {
            source: "supabase",
            stationType
          }
        );

      const { service, calls } =
        createFixture({
          stationType,
          source: "supabase",
          error: expectedError
        });

      await assert.rejects(
        () => service.getHistory(),

        (error) =>
          error === expectedError
      );

      assert.equal(calls.length, 1);
    });
  }

  test(`${stationType}: propaga errores inesperados`, async () => {
    const expectedError =
      new Error("Error inesperado.");

    const { service } = createFixture({
      stationType,
      error: expectedError
    });

    await assert.rejects(
      () => service.getHistory(),

      (error) =>
        error === expectedError
    );
  });
}

// ========================================
// REFERENCIAS TEMPORALES
// ========================================

for (const stationType of STATION_TYPES) {
  test(`${stationType}: conserva el intervalo durante el procesamiento`, async () => {
    const generatedAt = new Date(
      "2026-12-05T12:00:02.000Z"
    );

    const dates = [
      new Date(NOW),
      generatedAt
    ];

    let clockCalls = 0;

    const { service, calls } =
      createFixture({
        stationType,

        nowFn: () =>
          dates[clockCalls++]
      });

    const result =
      await service.getHistory();

    assert.equal(
      result.meta.to,
      NOW.toISOString()
    );

    assert.equal(
      calls[0].to,
      NOW.toISOString()
    );

    assert.equal(
      result.meta.generatedAt,
      generatedAt.toISOString()
    );

    assert.equal(clockCalls, 2);
  });

  for (const [name, value] of [
    ["fecha inválida", new Date("invalid")],
    ["null", null],
    ["undefined", undefined],
    ["cadena", NOW.toISOString()],
    ["número", 123]
  ]) {
    test(`${stationType}: rechaza reloj incorrecto ${name}`, async () => {
      const { service, calls } =
        createFixture({
          stationType,

          nowFn: () => value
        });

      await assert.rejects(
        () => service.getHistory(),

        assertProviderError(
          "INVALID_CONFIGURATION",
          stationType,
          "mock"
        )
      );

      assert.equal(calls.length, 0);
    });
  }

  test(`${stationType}: rechaza fecha de generación incorrecta`, async () => {
    let clockCalls = 0;

    const { service, calls } =
      createFixture({
        stationType,

        nowFn: () =>
          clockCalls++ === 0
            ? new Date(NOW)
            : new Date("invalid")
      });

    await assert.rejects(
      () => service.getHistory(),

      assertProviderError(
        "INVALID_CONFIGURATION",
        stationType,
        "mock"
      )
    );

    assert.equal(calls.length, 1);
  });
}

// ========================================
// CONFIGURACIÓN DEL SERVICIO
// ========================================

function createValidRepository() {
  return {
    source: "mock",

    async getHistoryPage() {
      return {
        records: [],
        truncated: false
      };
    }
  };
}

for (const stationType of [
  undefined,
  null,
  "",
  "unknown",
  "SOIL",
  "constructor",
  "toString",
  123
]) {
  test(`Rechaza estación incorrecta: ${String(stationType)}`, () => {
    assert.throws(
      () => createHistoryService({
        stationType,
        repository: createValidRepository()
      }),

      assertProviderError(
        "INVALID_CONFIGURATION"
      )
    );
  });
}

for (const stationType of STATION_TYPES) {
  for (const [name, repository] of [
    ["ausente", undefined],
    ["nulo", null],
    ["vacío", {}],
    ["sin método histórico", { source: "mock" }],

    [
      "fuente incorrecta",
      {
        ...createValidRepository(),
        source: "unknown"
      }
    ],

    [
      "método incorrecto",
      {
        source: "mock",
        getHistoryPage: true
      }
    ]
  ]) {
    test(`${stationType}: rechaza repositorio ${name}`, () => {
      assert.throws(
        () => createHistoryService({
          stationType,
          repository
        }),

        assertProviderError(
          "INVALID_CONFIGURATION",
          stationType
        )
      );
    });
  }

  for (const nowFn of [
    null,
    123,
    "invalid",
    {}
  ]) {
    test(`${stationType}: rechaza nowFn incorrecto ${String(nowFn)}`, () => {
      assert.throws(
        () => createHistoryService({
          stationType,
          repository: createValidRepository(),
          nowFn
        }),

        assertProviderError(
          "INVALID_CONFIGURATION",
          stationType,
          "mock"
        )
      );
    });
  }
}

// ========================================
// INTERFAZ E INDEPENDENCIA
// ========================================

for (const stationType of STATION_TYPES) {
  for (const source of SOURCES) {
    test(`${stationType}/${source}: interfaz pública inmutable`, () => {
      const { service } = createFixture({
        stationType,
        source
      });

      assert.equal(service.source, source);
      assert.equal(service.stationType, stationType);

      assert.equal(
        typeof service.getHistory,
        "function"
      );

      assert.equal(
        Object.isFrozen(service),
        true
      );
    });
  }

  test(`${stationType}: cada solicitud consulta el periodo correspondiente`, async () => {
    const { service, calls } =
      createFixture({
        stationType
      });

    const first =
      await service.getHistory({
        period: "24h",
        limit: 100
      });

    const second =
      await service.getHistory({
        period: "7d",
        limit: 500
      });

    assert.equal(first.meta.period, "24h");
    assert.equal(first.meta.limit, 100);

    assert.equal(second.meta.period, "7d");
    assert.equal(second.meta.limit, 500);

    assert.deepEqual(calls, [
      {
        from: "2026-12-04T12:00:00.000Z",
        to: NOW.toISOString(),
        limit: 100
      },
      {
        from: "2026-11-28T12:00:00.000Z",
        to: NOW.toISOString(),
        limit: 500
      }
    ]);
  });
}

test("Rechaza creación sin configuración", () => {
  assert.throws(
    () => createHistoryService(),

    assertProviderError(
      "INVALID_CONFIGURATION"
    )
  );
});