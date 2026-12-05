import test from "node:test";
import assert from "node:assert/strict";

import {
  getNormalizedHistoryPage
} from "../../src/repositories/history.repository.helpers.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const QUERY = Object.freeze({
  from: "2026-12-04T12:00:00.000Z",
  to: "2026-12-05T12:00:00.000Z",
  limit: 5
});

const STATION_TYPES = [
  "soil",
  "weather"
];

const SOURCES = [
  "mock",
  "supabase"
];

// ========================================
// REGISTROS SIMULADOS
// ========================================

function createRecord(overrides = {}) {
  return {
    id: "reading-1",

    measuredAt:
      "2026-12-05T11:55:00.000Z",

    ...overrides
  };
}

function createRecords(count) {
  return Array.from(
    { length: count },

    (_, index) => createRecord({
      id: `reading-${index + 1}`,

      measuredAt: new Date(
        Date.parse(
          "2026-12-05T10:00:00.000Z"
        ) + index * 300000
      ).toISOString()
    })
  );
}

// ========================================
// ENTORNO DE PRUEBAS
// ========================================

function createFixture({
  stationType = "soil",
  source = "mock",
  query = QUERY,

  result = {
    records: [],
    truncated: false
  },

  providerError = null,
  normalizerError = null,
  supportsPagination = true
} = {}) {
  const providerCalls = [];
  const normalizerCalls = [];

  const provider = {
    source
  };

  if (supportsPagination) {
    provider.getHistoryPage = async (
      receivedStationType,
      receivedQuery
    ) => {
      providerCalls.push({
        stationType: receivedStationType,
        query: receivedQuery
      });

      if (providerError) {
        throw providerError;
      }

      return result;
    };
  }

  function normalizeReading(record, receivedSource) {
    normalizerCalls.push({
      record,
      source: receivedSource
    });

    if (normalizerError) {
      throw normalizerError;
    }

    return {
      ...record,
      source: receivedSource,
      stationType
    };
  }

  function execute() {
    return getNormalizedHistoryPage({
      provider,
      stationType,
      normalizeReading,
      query
    });
  }

  return {
    execute,
    providerCalls,
    normalizerCalls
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
    assert.equal(error.stationType, stationType);
    assert.equal(error.source, source);

    return true;
  };
}

// ========================================
// RESPUESTAS CORRECTAS
// ========================================

const validCases = [
  [0, false],
  [1, false],
  [4, false],
  [5, false],
  [5, true]
];

for (const stationType of STATION_TYPES) {
  for (const source of SOURCES) {
    for (const [count, truncated] of validCases) {
      test(`${stationType}/${source}: ${count} registros, truncated=${truncated}`, async () => {
        const records = createRecords(count);

        const fixture = createFixture({
          stationType,
          source,

          result: {
            records,
            truncated
          }
        });

        const result = await fixture.execute();

        assert.equal(
          result.records.length,
          count
        );

        assert.equal(
          result.truncated,
          truncated
        );

        assert.deepEqual(
          result.records,

          records.map((record) => ({
            ...record,
            source,
            stationType
          }))
        );

        assert.deepEqual(
          fixture.providerCalls,
          [
            {
              stationType,
              query: QUERY
            }
          ]
        );

        assert.equal(
          fixture.normalizerCalls.length,
          count
        );

        assert.deepEqual(
          fixture.normalizerCalls,

          records.map((record) => ({
            record,
            source
          }))
        );
      });
    }
  }
}

// ========================================
// RESPUESTAS INCORRECTAS
// ========================================

const invalidResults = [
  ["null", null],

  ["arreglo", []],

  ["cadena", "invalid"],

  ["objeto vacío", {}],

  [
    "registros nulos",
    {
      records: null,
      truncated: false
    }
  ],

  [
    "registros como objeto",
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
    "truncamiento como cadena",
    {
      records: [],
      truncated: "false"
    }
  ],

  [
    "truncamiento como número",
    {
      records: [],
      truncated: 0
    }
  ],

  [
    "truncamiento nulo",
    {
      records: [],
      truncated: null
    }
  ],

  [
    "límite excedido sin truncamiento",
    {
      records: createRecords(6),
      truncated: false
    }
  ],

  [
    "límite excedido con truncamiento",
    {
      records: createRecords(6),
      truncated: true
    }
  ],

  [
    "truncamiento con historial vacío",
    {
      records: [],
      truncated: true
    }
  ],

  [
    "truncamiento con registros insuficientes",
    {
      records: createRecords(4),
      truncated: true
    }
  ]
];

for (const stationType of STATION_TYPES) {
  for (const [name, result] of invalidResults) {
    test(`${stationType}: rechaza ${name}`, async () => {
      const fixture = createFixture({
        stationType,
        source: "supabase",
        result
      });

      await assert.rejects(
        fixture.execute,

        assertProviderError(
          "INVALID_DATA",
          stationType,
          "supabase"
        )
      );

      assert.equal(
        fixture.providerCalls.length,
        1
      );

      assert.equal(
        fixture.normalizerCalls.length,
        0
      );
    });
  }
}

// ========================================
// INTEGRIDAD TEMPORAL E IDENTIFICADORES
// ========================================

const invalidRecords = [
  [
    "identificador duplicado",
    [
      createRecord(),
      createRecord()
    ]
  ],

  [
    "fecha inválida",
    [
      createRecord({
        measuredAt: "invalid"
      })
    ]
  ],

  [
    "fecha nula",
    [
      createRecord({
        measuredAt: null
      })
    ]
  ],

  [
    "fecha anterior al intervalo",
    [
      createRecord({
        measuredAt:
          "2026-12-04T11:59:59.999Z"
      })
    ]
  ],

  [
    "fecha igual al límite final",
    [
      createRecord({
        measuredAt: QUERY.to
      })
    ]
  ],

  [
    "fecha posterior al intervalo",
    [
      createRecord({
        measuredAt:
          "2026-12-05T12:00:00.001Z"
      })
    ]
  ],

  [
    "orden cronológico descendente",
    [
      createRecord({
        id: "reading-2"
      }),

      createRecord({
        id: "reading-1",

        measuredAt:
          "2026-12-05T11:50:00.000Z"
      })
    ]
  ]
];

for (const stationType of STATION_TYPES) {
  for (const [name, records] of invalidRecords) {
    test(`${stationType}: detecta ${name}`, async () => {
      const fixture = createFixture({
        stationType,

        result: {
          records,
          truncated: false
        }
      });

      await assert.rejects(
        fixture.execute,

        assertProviderError(
          "INVALID_DATA",
          stationType,
          "mock"
        )
      );
    });
  }
}

for (const stationType of STATION_TYPES) {
  test(`${stationType}: acepta fecha inicial inclusiva`, async () => {
    const fixture = createFixture({
      stationType,

      result: {
        records: [
          createRecord({
            measuredAt: QUERY.from
          })
        ],

        truncated: false
      }
    });

    const result = await fixture.execute();

    assert.equal(
      result.records[0].measuredAt,
      QUERY.from
    );
  });

  test(`${stationType}: acepta un milisegundo antes de la fecha final`, async () => {
    const fixture = createFixture({
      stationType,

      result: {
        records: [
          createRecord({
            measuredAt:
              "2026-12-05T11:59:59.999Z"
          })
        ],

        truncated: false
      }
    });

    const result = await fixture.execute();

    assert.equal(result.records.length, 1);
  });

  test(`${stationType}: acepta identificadores distintos con la misma fecha`, async () => {
    const fixture = createFixture({
      stationType,

      result: {
        records: [
          createRecord({
            id: "reading-1"
          }),

          createRecord({
            id: "reading-2"
          })
        ],

        truncated: false
      }
    });

    const result = await fixture.execute();

    assert.equal(result.records.length, 2);
    assert.equal(result.records[0].id, "reading-1");
    assert.equal(result.records[1].id, "reading-2");
  });
}

// ========================================
// CONSULTAS INVÁLIDAS
// ========================================

const invalidQueries = [
  ["límite cero", { ...QUERY, limit: 0 }],
  ["límite negativo", { ...QUERY, limit: -1 }],
  ["límite superior", { ...QUERY, limit: 1001 }],
  ["límite decimal", { ...QUERY, limit: 2.5 }],
  ["límite como cadena", { ...QUERY, limit: "5" }],
  ["fecha inicial inválida", { ...QUERY, from: "invalid" }],
  ["fecha final inválida", { ...QUERY, to: "invalid" }],
  ["fechas iguales", { ...QUERY, from: QUERY.to }],
  ["fechas invertidas", { ...QUERY, from: QUERY.to, to: QUERY.from }]
];

for (const stationType of STATION_TYPES) {
  for (const [name, query] of invalidQueries) {
    test(`${stationType}: rechaza consulta con ${name}`, async () => {
      const fixture = createFixture({
        stationType,
        query
      });

      await assert.rejects(
        fixture.execute,

        assertProviderError(
          "INVALID_QUERY",
          stationType,
          "mock"
        )
      );

      assert.equal(
        fixture.providerCalls.length,
        0
      );

      assert.equal(
        fixture.normalizerCalls.length,
        0
      );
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
      const error = new ProviderError(
        code,
        "Error simulado.",

        {
          stationType,
          source: "supabase"
        }
      );

      const fixture = createFixture({
        stationType,
        source: "supabase",
        providerError: error
      });

      await assert.rejects(
        fixture.execute,

        (receivedError) =>
          receivedError === error
      );

      assert.equal(
        fixture.providerCalls.length,
        1
      );

      assert.equal(
        fixture.normalizerCalls.length,
        0
      );
    });
  }

  test(`${stationType}: propaga errores del normalizador`, async () => {
    const error = new ProviderError(
      "INVALID_DATA",
      "Registro incorrecto."
    );

    const fixture = createFixture({
      stationType,

      normalizerError: error,

      result: {
        records: createRecords(1),
        truncated: false
      }
    });

    await assert.rejects(
      fixture.execute,

      (receivedError) =>
        receivedError === error
    );
  });

  test(`${stationType}: propaga excepciones inesperadas`, async () => {
    const error = new Error(
      "Error inesperado."
    );

    const fixture = createFixture({
      stationType,
      providerError: error
    });

    await assert.rejects(
      fixture.execute,

      (receivedError) =>
        receivedError === error
    );
  });

  test(`${stationType}: detecta proveedor sin paginación`, async () => {
    const fixture = createFixture({
      stationType,
      supportsPagination: false
    });

    await assert.rejects(
      fixture.execute,

      assertProviderError(
        "INVALID_CONFIGURATION",
        stationType,
        "mock"
      )
    );
  });
}

// ========================================
// INTEGRIDAD DE LOS DATOS ORIGINALES
// ========================================

test("No modifica los registros recibidos del proveedor", async () => {
  const records = createRecords(5);
  const original = structuredClone(records);

  const fixture = createFixture({
    result: {
      records,
      truncated: true
    }
  });

  await fixture.execute();

  assert.deepEqual(records, original);
});

test("No modifica los parámetros originales", async () => {
  const query = { ...QUERY };
  const original = structuredClone(query);

  const fixture = createFixture({
    query
  });

  await fixture.execute();

  assert.deepEqual(query, original);
});