import assert from "node:assert/strict";

import {
  createMockProvider
} from "../src/repositories/providers/mock.provider.js";

import {
  createSoilRepository
} from "../src/repositories/soil.repository.js";

import {
  createWeatherRepository
} from "../src/repositories/weather.repository.js";

import {
  createSoilService
} from "../src/services/soil.service.js";

import {
  createWeatherService
} from "../src/services/weather.service.js";

import {
  ValidationError
} from "../src/utils/validators.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const NOW = new Date(
  "2026-12-05T12:00:00.000Z"
);

const STATIONS = [
  {
    stationType: "soil",
    stationId: "soil-01",
    variables: 7,
    createRepository: createSoilRepository,
    createService: createSoilService
  },

  {
    stationType: "weather",
    stationId: "weather-01",
    variables: 6,
    createRepository: createWeatherRepository,
    createService: createWeatherService
  }
];

// ========================================
// PROGRAMA PRINCIPAL
// ========================================

async function main() {
  const results = [];

  async function execute(name, fn) {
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

  // ========================================
  // PROVEEDOR MOCK REAL
  // ========================================

  const provider = await createMockProvider({
    now: NOW,
    latestAgeSeconds: 60
  });

  const services = {};

  for (const station of STATIONS) {
    const repository =
      station.createRepository({
        provider
      });

    const service =
      station.createService({
        repository,
        maxAgeSeconds: 600,

        nowFn: () => new Date(NOW)
      });

    services[station.stationType] = service;

    // ========================================
    // INTERFAZ PÚBLICA
    // ========================================

    await execute(
      `${station.stationType} - Interfaz pública`,

      () => {
        assert.equal(
          service.source,
          "mock"
        );

        assert.equal(
          typeof service.getLatestSnapshot,
          "function"
        );

        assert.equal(
          typeof service.getHistory,
          "function"
        );

        assert.equal(
          Object.isFrozen(service),
          true
        );

        return "Interfaz compatible";
      }
    );

    // ========================================
    // ÚLTIMA MEDICIÓN
    // ========================================

    await execute(
      `${station.stationType} - Última medición`,

      async () => {
        const snapshot =
          await service.getLatestSnapshot();

        assert.equal(
          snapshot.reading.stationId,
          station.stationId
        );

        assert.equal(
          snapshot.availability.status,
          "available"
        );

        assert.equal(
          snapshot.availability.ageSeconds,
          60
        );

        return "available; 60 segundos";
      }
    );

    // ========================================
    // HISTORIAL PREDETERMINADO
    // ========================================

    await execute(
      `${station.stationType} - Historial predeterminado`,

      async () => {
        const result =
          await service.getHistory();

        assert.equal(
          result.data.stationType,
          station.stationType
        );

        assert.equal(
          result.meta.period,
          "24h"
        );

        assert.equal(
          result.meta.source,
          "mock"
        );

        assert.equal(
          result.data.records.length,
          288
        );

        assert.equal(
          result.data.statistics.length,
          station.variables
        );

        assert.equal(
          result.meta.truncated,
          false
        );

        return "288 registros; truncated=false";
      }
    );

    // ========================================
    // HISTORIAL TRUNCADO
    // ========================================

    await execute(
      `${station.stationType} - Historial truncado`,

      async () => {
        const result =
          await service.getHistory({
            period: "7d",
            limit: 100
          });

        assert.equal(
          result.data.records.length,
          100
        );

        assert.equal(
          result.meta.returnedCount,
          100
        );

        assert.equal(
          result.meta.truncated,
          true
        );

        assert.equal(
          result.meta.statisticsScope,
          "returned_records"
        );

        for (
          const statistic of
          result.data.statistics
        ) {
          assert.equal(
            statistic.validCount +
            statistic.discardedCount,

            100
          );
        }

        return "100 registros; truncated=true";
      }
    );

    // ========================================
    // COMPATIBILIDAD ENTRE OPERACIONES
    // ========================================

    await execute(
      `${station.stationType} - Última medición e historial`,

      async () => {
        const snapshot =
          await service.getLatestSnapshot();

        const history =
          await service.getHistory({
            period: "24h",
            limit: 5
          });

        assert.equal(
          history.data.records.at(-1).id,
          snapshot.reading.id
        );

        assert.deepEqual(
          history.data.records.at(-1),
          snapshot.reading
        );

        return "Último registro consistente";
      }
    );

    // ========================================
    // PARÁMETROS INCORRECTOS
    // ========================================

    await execute(
      `${station.stationType} - Parámetros inválidos`,

      async () => {
        await assert.rejects(
          () => service.getHistory({
            period: "invalid"
          }),

          (error) =>
            error instanceof ValidationError &&
            error.code === "INVALID_PARAMETER"
        );

        return "INVALID_PARAMETER";
      }
    );

    // ========================================
    // COMPATIBILIDAD CON REPOSITORIOS ANTERIORES
    // ========================================

    await execute(
      `${station.stationType} - Repositorio sin historial`,

      async () => {
        const legacyRepository = {
          source: "mock",

          async getLatest() {
            return null;
          }
        };

        const legacyService =
          station.createService({
            repository: legacyRepository,

            nowFn: () => new Date(NOW)
          });

        const snapshot =
          await legacyService.getLatestSnapshot();

        assert.equal(
          snapshot.availability.status,
          "unavailable"
        );

        await assert.rejects(
          () => legacyService.getHistory(),

          (error) =>
            error instanceof ProviderError &&
            error.code === "INVALID_CONFIGURATION"
        );

        return "Compatibilidad conservada";
      }
    );

    // ========================================
    // INDEPENDENCIA ENTRE OPERACIONES
    // ========================================

    await execute(
      `${station.stationType} - Error histórico independiente`,

      async () => {
        const reading =
          await repository.getLatest();

        const expectedError =
          new ProviderError(
            "CONNECTION_ERROR",
            "Error histórico simulado.",
            {
              source: "mock",

              stationType:
                station.stationType
            }
          );

        const simulatedRepository = {
          source: "mock",

          async getLatest() {
            return reading;
          },

          async getHistoryPage() {
            throw expectedError;
          }
        };

        const simulatedService =
          station.createService({
            repository: simulatedRepository,

            nowFn: () => new Date(NOW)
          });

        await assert.rejects(
          () => simulatedService.getHistory(),

          (error) =>
            error === expectedError
        );

        const snapshot =
          await simulatedService
            .getLatestSnapshot();

        assert.equal(
          snapshot.availability.status,
          "available"
        );

        return "Última medición no afectada";
      }
    );
  }

  // ========================================
  // CONSULTAS SIMULTÁNEAS
  // ========================================

  await execute(
    "Historial simultáneo de ambas estaciones",

    async () => {
      const [soil, weather] =
        await Promise.all([
          services.soil.getHistory({
            period: "24h"
          }),

          services.weather.getHistory({
            period: "7d",
            limit: 100
          })
        ]);

      assert.equal(
        soil.data.stationType,
        "soil"
      );

      assert.equal(
        weather.data.stationType,
        "weather"
      );

      assert.equal(
        soil.meta.returnedCount,
        288
      );

      assert.equal(
        weather.meta.returnedCount,
        100
      );

      assert.equal(
        soil.meta.truncated,
        false
      );

      assert.equal(
        weather.meta.truncated,
        true
      );

      console.log(
        "\n=== HISTORIALES DE AMBAS ESTACIONES ==="
      );

      console.table(
        [soil, weather].map((result) => ({
          estacion:
            result.data.stationType,

          fuente:
            result.meta.source,

          periodo:
            result.meta.period,

          registros:
            result.meta.returnedCount,

          truncado:
            result.meta.truncated,

          estadisticas:
            result.data.statistics.length
        }))
      );

      return "Consultas independientes";
    }
  );

  // ========================================
  // RESULTADOS
  // ========================================

  const passed = results.filter(
    (item) => item.resultado === "CORRECTO"
  ).length;

  const failed = results.length - passed;

  console.log(
    "\n========================================"
  );

  console.log(
    "RESUMEN DE INTEGRACIÓN DE SERVICIOS"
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