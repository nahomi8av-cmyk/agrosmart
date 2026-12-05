import test from "node:test";
import assert from "node:assert/strict";

import {
  createSoilController
} from "../../src/controllers/soil.controller.js";

import {
  createWeatherController
} from "../../src/controllers/weather.controller.js";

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

const STATIONS = [
  {
    stationType: "soil",
    serviceKey: "soilService",
    createController: createSoilController,

    errorMessage:
      "No fue posible obtener el historial de la estación de suelo."
  },

  {
    stationType: "weather",
    serviceKey: "weatherService",
    createController: createWeatherController,

    errorMessage:
      "No fue posible obtener el historial de la estación meteorológica."
  }
];

const SOURCES = [
  "mock",
  "supabase"
];

const QUERY = Object.freeze({
  period: "7d",
  limit: "100"
});

const INTERNAL_ERROR_CODES = [
  PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
  PROVIDER_ERROR_CODES.INVALID_QUERY,
  PROVIDER_ERROR_CODES.INVALID_STATION
];

const DATA_SOURCE_ERROR_CODES =
  Object.values(PROVIDER_ERROR_CODES)
    .filter(
      (code) =>
        !INTERNAL_ERROR_CODES.includes(code)
    );

// ========================================
// RESPUESTA HISTÓRICA SIMULADA
// ========================================

function createHistoryResult({
  stationType,
  source,
  count = 0,
  limit = 100,
  truncated = false
}) {
  const records = Array.from(
    { length: count },

    (_, index) => ({
      id: `${stationType}-${source}-${index + 1}`,
      stationId: `${stationType}-01`,
      stationType,
      source,

      measuredAt:
        "2026-12-05T11:55:00.000Z"
    })
  );

  const statistics =
    count === 0
      ? []
      : [
        {
          variable:
            stationType === "soil"
              ? "soilTemperature"
              : "airTemperature",

          unit: "°C",
          min: 20,
          max: 20,
          average: 20,
          validCount: count,
          discardedCount: 0
        }
      ];

  return {
    data: {
      stationType,
      records,
      statistics
    },

    meta: {
      source,
      generatedAt: "2026-12-05T12:00:00.000Z",
      period: "7d",
      from: "2026-11-28T12:00:00.000Z",
      to: "2026-12-05T12:00:00.000Z",
      limit,
      returnedCount: count,
      truncated,
      statisticsScope: "returned_records"
    }
  };
}

// ========================================
// RESPUESTA EXPRESS SIMULADA
// ========================================

function createTestResponse() {
  const statusCalls = [];
  const jsonCalls = [];

  const res = {
    statusCode: null,
    body: null,

    status(code) {
      statusCalls.push(code);

      this.statusCode = code;

      return this;
    },

    json(body) {
      jsonCalls.push(body);

      this.body = body;

      return this;
    }
  };

  return {
    res,
    statusCalls,
    jsonCalls
  };
}

// ========================================
// ENTORNO DE PRUEBAS
// ========================================

function createFixture(
  station,
  {
    source = "supabase",
    query = QUERY,
    result,
    error = null,
    supportsHistory = true
  } = {}
) {
  const historyCalls = [];
  const latestCalls = [];
  const nextCalls = [];

  const historyResult =
    result ?? createHistoryResult({
      stationType: station.stationType,
      source
    });

  const service = {
    source,

    async getLatestSnapshot() {
      latestCalls.push(true);

      return {
        reading: null,

        availability: {
          stationId:
            `${station.stationType}-01`,

          status: "unavailable",

          lastMeasuredAt: null,

          checkedAt:
            "2026-12-05T12:00:00.000Z",

          ageSeconds: null,
          maxAgeSeconds: 600
        }
      };
    }
  };

  if (supportsHistory) {
    service.getHistory = async (
      receivedQuery
    ) => {
      historyCalls.push(receivedQuery);

      if (error) {
        throw error;
      }

      return historyResult;
    };
  }

  const controller =
    station.createController({
      [station.serviceKey]: service
    });

  const {
    res,
    statusCalls,
    jsonCalls
  } = createTestResponse();

  function next(error) {
    nextCalls.push(error);
  }

  async function execute() {
    await controller.getHistory(
      { query },
      res,
      next
    );
  }

  return {
    controller,
    service,
    result: historyResult,
    res,
    historyCalls,
    latestCalls,
    nextCalls,
    statusCalls,
    jsonCalls,
    execute
  };
}

// ========================================
// RESPUESTAS EXITOSAS
// ========================================

const successCases = [
  [0, 100, false],
  [1, 100, false],
  [5, 100, false],
  [100, 100, false],
  [100, 100, true],
  [1000, 1000, true]
];

for (const station of STATIONS) {
  const prefix = station.stationType;

  for (const source of SOURCES) {
    for (const [
      count,
      limit,
      truncated
    ] of successCases) {
      test(`${prefix}/${source}: HTTP 200, registros=${count}, truncated=${truncated}`, async () => {
        const result =
          createHistoryResult({
            stationType: prefix,
            source,
            count,
            limit,
            truncated
          });

        const query = {
          period: "7d",
          limit: String(limit)
        };

        const fixture =
          createFixture(station, {
            source,
            query,
            result
          });

        await fixture.execute();

        assert.equal(
          fixture.res.statusCode,
          200
        );

        assert.deepEqual(
          fixture.res.body,

          {
            success: true,
            data: result.data,
            meta: result.meta
          }
        );

        assert.deepEqual(
          fixture.historyCalls,
          [query]
        );

        assert.deepEqual(
          fixture.statusCalls,
          [200]
        );

        assert.equal(
          fixture.jsonCalls.length,
          1
        );

        assert.equal(
          fixture.latestCalls.length,
          0
        );

        assert.equal(
          fixture.nextCalls.length,
          0
        );
      });
    }
  }
}

// ========================================
// DELEGACIÓN DE PARÁMETROS
// ========================================

const queryCases = [
  {},

  { period: "24h" },

  {
    period: "7d",
    limit: "100"
  },

  {
    period: "30d",
    limit: "1000"
  },

  {
    period: "custom",
    from: "2026-12-04T06:00:00-06:00",
    to: "2026-12-05T06:00:00-06:00"
  },

  {
    limit: ["10", "20"]
  },

  Object.assign(
    Object.create(null),

    {
      period: "24h",
      limit: "500"
    }
  )
];

for (const station of STATIONS) {
  for (const [index, query] of queryCases.entries()) {
    test(`${station.stationType}: delega parámetros sin modificarlos, caso ${index + 1}`, async () => {
      const original = structuredClone(query);

      const fixture =
        createFixture(station, {
          query
        });

      await fixture.execute();

      assert.equal(
        fixture.historyCalls.length,
        1
      );

      // Debe delegarse el mismo objeto.
      assert.equal(
        fixture.historyCalls[0],
        query
      );

      assert.deepEqual(
        { ...query },
        { ...original }
      );

      assert.equal(
        fixture.latestCalls.length,
        0
      );
    });
  }
}

// ========================================
// ERRORES DE VALIDACIÓN - HTTP 400
// ========================================

for (const station of STATIONS) {
  for (const code of [
    "INVALID_PARAMETER",
    "INVALID_DATE_RANGE"
  ]) {
    for (const details of [
      null,

      {
        parameter: "limit"
      },

      {
        parameters: ["from", "to"]
      }
    ]) {
      test(`${station.stationType}: HTTP 400 ${code}, detalles=${JSON.stringify(details)}`, async () => {
        const error =
          new ValidationError(
            code,
            "Consulta histórica incorrecta.",
            details
          );

        const fixture =
          createFixture(station, {
            error
          });

        await fixture.execute();

        const expectedError = {
          code,
          message:
            "Consulta histórica incorrecta."
        };

        if (details !== null) {
          expectedError.details = details;
        }

        assert.equal(
          fixture.res.statusCode,
          400
        );

        assert.deepEqual(
          fixture.res.body,

          {
            success: false,
            error: expectedError
          }
        );

        assert.deepEqual(
          fixture.statusCalls,
          [400]
        );

        assert.equal(
          fixture.jsonCalls.length,
          1
        );

        assert.equal(
          fixture.historyCalls.length,
          1
        );

        assert.equal(
          fixture.nextCalls.length,
          0
        );

        assert.equal(
          fixture.latestCalls.length,
          0
        );
      });
    }
  }
}

// ========================================
// ERRORES DE FUENTE DE DATOS - HTTP 503
// ========================================

for (const station of STATIONS) {
  for (const source of SOURCES) {
    for (const code of DATA_SOURCE_ERROR_CODES) {
      test(`${station.stationType}/${source}: HTTP 503 ante ${code}`, async () => {
        const error =
          new ProviderError(
            code,
            "Información interna confidencial.",

            {
              stationType:
                station.stationType,

              source,
              retryable: true
            }
          );

        const fixture =
          createFixture(station, {
            source,
            error
          });

        await fixture.execute();

        assert.equal(
          fixture.res.statusCode,
          503
        );

        assert.deepEqual(
          fixture.res.body,

          {
            success: false,

            error: {
              code: "DATA_SOURCE_ERROR",
              message: station.errorMessage
            }
          }
        );

        assert.equal(
          JSON.stringify(
            fixture.res.body
          ).includes(
            "Información interna confidencial"
          ),

          false
        );

        assert.deepEqual(
          fixture.statusCalls,
          [503]
        );

        assert.equal(
          fixture.jsonCalls.length,
          1
        );

        assert.equal(
          fixture.nextCalls.length,
          0
        );

        assert.equal(
          fixture.historyCalls.length,
          1
        );

        assert.equal(
          fixture.latestCalls.length,
          0
        );
      });
    }
  }
}

// ========================================
// ERRORES INTERNOS
// ========================================

for (const station of STATIONS) {
  for (const source of SOURCES) {
    for (const code of INTERNAL_ERROR_CODES) {
      test(`${station.stationType}/${source}: delega ${code}`, async () => {
        const error =
          new ProviderError(
            code,
            "Error interno simulado."
          );

        const fixture =
          createFixture(station, {
            source,
            error
          });

        await fixture.execute();

        assert.deepEqual(
          fixture.nextCalls,
          [error]
        );

        assert.equal(
          fixture.res.statusCode,
          null
        );

        assert.equal(
          fixture.res.body,
          null
        );

        assert.equal(
          fixture.statusCalls.length,
          0
        );

        assert.equal(
          fixture.jsonCalls.length,
          0
        );
      });
    }
  }

  for (const [name, error] of [
    [
      "Error",
      new Error("Error inesperado.")
    ],

    [
      "TypeError",
      new TypeError("Tipo incorrecto.")
    ],

    [
      "RangeError",
      new RangeError("Rango incorrecto.")
    ]
  ]) {
    test(`${station.stationType}: delega excepción ${name}`, async () => {
      const fixture =
        createFixture(station, {
          error
        });

      await fixture.execute();

      assert.deepEqual(
        fixture.nextCalls,
        [error]
      );

      assert.equal(
        fixture.res.statusCode,
        null
      );

      assert.equal(
        fixture.jsonCalls.length,
        0
      );
    });
  }
}

// ========================================
// COMPATIBILIDAD CON SERVICIOS ANTERIORES
// ========================================

for (const station of STATIONS) {
  test(`${station.stationType}: conserva latest sin soporte histórico`, async () => {
    const fixture =
      createFixture(station, {
        supportsHistory: false
      });

    await fixture.controller.getLatest(
      {},
      fixture.res,

      (error) => {
        fixture.nextCalls.push(error);
      }
    );

    assert.equal(
      fixture.res.statusCode,
      200
    );

    assert.equal(
      fixture.latestCalls.length,
      1
    );

    assert.equal(
      fixture.historyCalls.length,
      0
    );

    assert.equal(
      fixture.nextCalls.length,
      0
    );
  });

  test(`${station.stationType}: delega error si falta getHistory`, async () => {
    const fixture =
      createFixture(station, {
        supportsHistory: false
      });

    await fixture.execute();

    assert.equal(
      fixture.nextCalls.length,
      1
    );

    assert.ok(
      fixture.nextCalls[0]
        instanceof TypeError
    );

    assert.equal(
      fixture.historyCalls.length,
      0
    );

    assert.equal(
      fixture.latestCalls.length,
      0
    );

    assert.equal(
      fixture.jsonCalls.length,
      0
    );
  });
}

// ========================================
// INTERFAZ E INTEGRIDAD
// ========================================

for (const station of STATIONS) {
  test(`${station.stationType}: controlador inmutable`, () => {
    const { controller } =
      createFixture(station);

    assert.equal(
      typeof controller.getLatest,
      "function"
    );

    assert.equal(
      typeof controller.getHistory,
      "function"
    );

    assert.equal(
      Object.isFrozen(controller),
      true
    );
  });

  test(`${station.stationType}: no modifica el resultado del servicio`, async () => {
    const result =
      createHistoryResult({
        stationType:
          station.stationType,

        source: "supabase",
        count: 5,
        limit: 5,
        truncated: true
      });

    const original =
      structuredClone(result);

    const fixture =
      createFixture(station, {
        result
      });

    await fixture.execute();

    assert.deepEqual(
      result,
      original
    );
  });

  test(`${station.stationType}: no modifica los parámetros de la solicitud`, async () => {
    const query = {
      period: "custom",
      from: "2026-12-04T12:00:00Z",
      to: "2026-12-05T12:00:00Z",
      limit: "100"
    };

    const original =
      structuredClone(query);

    const fixture =
      createFixture(station, {
        query
      });

    await fixture.execute();

    assert.deepEqual(
      query,
      original
    );
  });
}