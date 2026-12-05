import assert from "node:assert/strict";

import {
  createSoilController
} from "../src/controllers/soil.controller.js";

import {
  createWeatherController
} from "../src/controllers/weather.controller.js";

import {
  ValidationError
} from "../src/utils/validators.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const STATIONS = [
  {
    stationType: "soil",
    serviceKey: "soilService",
    createController: createSoilController
  },

  {
    stationType: "weather",
    serviceKey: "weatherService",
    createController: createWeatherController
  }
];

const QUERY = {
  period: "7d",
  limit: "100"
};

// ========================================
// RESPUESTA HISTÓRICA SIMULADA
// ========================================

function createHistoryResult(stationType) {
  return {
    data: {
      stationType,
      records: [],
      statistics: []
    },

    meta: {
      source: "supabase",

      generatedAt:
        "2026-12-05T12:00:00.000Z",

      period: "7d",

      from:
        "2026-11-28T12:00:00.000Z",

      to:
        "2026-12-05T12:00:00.000Z",

      limit: 100,
      returnedCount: 0,
      truncated: false,

      statisticsScope:
        "returned_records"
    }
  };
}

// ========================================
// RESPUESTA EXPRESS SIMULADA
// ========================================

function createTestResponse() {
  return {
    statusCode: null,
    body: null,

    status(code) {
      this.statusCode = code;

      return this;
    },

    json(body) {
      this.body = body;

      return this;
    }
  };
}

// ========================================
// CONTROLADOR SIMULADO
// ========================================

function createFixture(
  station,
  {
    error = null,
    supportsHistory = true
  } = {}
) {
  const calls = [];
  const nextCalls = [];

  const result = createHistoryResult(
    station.stationType
  );

  const service = {
    source: "supabase",

    async getLatestSnapshot() {
      throw new Error(
        "No debe consultarse la última medición."
      );
    }
  };

  if (supportsHistory) {
    service.getHistory = async (query) => {
      calls.push(query);

      if (error) {
        throw error;
      }

      return result;
    };
  }

  const controller =
    station.createController({
      [station.serviceKey]: service
    });

  const res = createTestResponse();

  async function execute() {
    await controller.getHistory(
      { query: QUERY },

      res,

      (receivedError) => {
        nextCalls.push(receivedError);
      }
    );
  }

  return {
    controller,
    result,
    res,
    calls,
    nextCalls,
    execute
  };
}

// ========================================
// PROGRAMA PRINCIPAL
// ========================================

async function main() {
  const results = [];

  async function executeScenario(name, fn) {
    try {
      const details = await fn();

      results.push({
        escenario: name,
        resultado: "CORRECTO",
        detalles: details ?? "-"
      });
    } catch (error) {
      console.error(name);
      console.error(error.message);

      results.push({
        escenario: name,
        resultado: "INCORRECTO",
        detalles: error.message
      });
    }
  }

  for (const station of STATIONS) {
    const prefix = station.stationType;

    // ========================================
    // RESPUESTA EXITOSA
    // ========================================

    await executeScenario(
      `${prefix} - Historial exitoso`,

      async () => {
        const fixture = createFixture(
          station
        );

        await fixture.execute();

        assert.equal(
          fixture.res.statusCode,
          200
        );

        assert.deepEqual(
          fixture.res.body,

          {
            success: true,
            ...fixture.result
          }
        );

        assert.deepEqual(
          fixture.calls,
          [QUERY]
        );

        assert.equal(
          fixture.nextCalls.length,
          0
        );

        return "HTTP 200";
      }
    );

    // ========================================
    // ERRORES DE VALIDACIÓN
    // ========================================

    for (const code of [
      "INVALID_PARAMETER",
      "INVALID_DATE_RANGE"
    ]) {
      await executeScenario(
        `${prefix} - ${code}`,

        async () => {
          const details = {
            parameter: "period"
          };

          const error =
            new ValidationError(
              code,
              "Consulta incorrecta.",
              details
            );

          const fixture =
            createFixture(station, {
              error
            });

          await fixture.execute();

          assert.equal(
            fixture.res.statusCode,
            400
          );

          assert.deepEqual(
            fixture.res.body,

            {
              success: false,

              error: {
                code,

                message:
                  "Consulta incorrecta.",

                details
              }
            }
          );

          assert.equal(
            fixture.nextCalls.length,
            0
          );

          return `HTTP 400; ${code}`;
        }
      );
    }

    // ========================================
    // ERRORES CONTROLADOS DEL PROVEEDOR
    // ========================================

    const internalCodes = [
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      PROVIDER_ERROR_CODES.INVALID_QUERY,
      PROVIDER_ERROR_CODES.INVALID_STATION
    ];

    const dataSourceCodes = Object
      .values(PROVIDER_ERROR_CODES)
      .filter(
        (code) =>
          !internalCodes.includes(code)
      );

    for (const code of dataSourceCodes) {
      await executeScenario(
        `${prefix} - ${code}`,

        async () => {
          const error = new ProviderError(
            code,

            "Información interna de la fuente.",

            {
              source: "supabase",

              stationType:
                station.stationType
            }
          );

          const fixture =
            createFixture(station, {
              error
            });

          await fixture.execute();

          assert.equal(
            fixture.res.statusCode,
            503
          );

          assert.equal(
            fixture.res.body.success,
            false
          );

          assert.equal(
            fixture.res.body.error.code,
            "DATA_SOURCE_ERROR"
          );

          // No exponer detalles internos.
          assert.equal(
            JSON.stringify(
              fixture.res.body
            ).includes(
              "Información interna"
            ),

            false
          );

          assert.equal(
            fixture.nextCalls.length,
            0
          );

          return "HTTP 503; DATA_SOURCE_ERROR";
        }
      );
    }

    // ========================================
    // ERRORES INTERNOS
    // ========================================

    for (const code of internalCodes) {
      await executeScenario(
        `${prefix} - ${code}`,

        async () => {
          const error = new ProviderError(
            code,
            "Error interno simulado."
          );

          const fixture =
            createFixture(station, {
              error
            });

          await fixture.execute();

          assert.equal(
            fixture.res.statusCode,
            null
          );

          assert.equal(
            fixture.nextCalls.length,
            1
          );

          assert.equal(
            fixture.nextCalls[0],
            error
          );

          return "Delegado a next(error)";
        }
      );
    }

    // ========================================
    // EXCEPCIÓN INESPERADA
    // ========================================

    await executeScenario(
      `${prefix} - Excepción inesperada`,

      async () => {
        const error = new Error(
          "Error inesperado simulado."
        );

        const fixture =
          createFixture(station, {
            error
          });

        await fixture.execute();

        assert.equal(
          fixture.res.statusCode,
          null
        );

        assert.deepEqual(
          fixture.nextCalls,
          [error]
        );

        return "Delegado a next(error)";
      }
    );

    // ========================================
    // COMPATIBILIDAD CON SERVICIOS ANTERIORES
    // ========================================

    await executeScenario(
      `${prefix} - Servicio sin historial`,

      async () => {
        const fixture =
          createFixture(station, {
            supportsHistory: false
          });

        assert.equal(
          typeof fixture.controller.getLatest,
          "function"
        );

        await fixture.execute();

        assert.equal(
          fixture.nextCalls.length,
          1
        );

        assert.ok(
          fixture.nextCalls[0] instanceof TypeError
        );

        assert.equal(
          fixture.res.statusCode,
          null
        );

        return "Error interno controlado";
      }
    );
  }

  // ========================================
  // RESULTADOS
  // ========================================

  const passed = results.filter(
    (item) =>
      item.resultado === "CORRECTO"
  ).length;

  const failed =
    results.length - passed;

  console.log(
    "\n========================================"
  );

  console.log(
    "RESUMEN DE CONTROLADORES HISTÓRICOS"
  );

  console.log(
    "========================================"
  );

  console.table(results);

  console.log("Escenarios:", results.length);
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