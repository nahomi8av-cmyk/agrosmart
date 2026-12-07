import test from "node:test";
import assert from "node:assert/strict";

import { createApp } from "../../src/app.js";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  createReportService
} from "../../src/services/report.service.js";

import {
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

import {
  listenTestServer,
  closeTestServer
} from "../helpers/http-server.js";

// ========================================
// ENTORNO DE PRUEBAS
// ========================================

async function setup(t) {
  const dependencies = await createDependencies({
    config: {
      dataSource: "mock",
      soilMaxAgeSeconds: 600,
      weatherMaxAgeSeconds: 600,
      maxStationTimeSkewSeconds: 300,

      ai: {
        enabled: false
      }
    }
  });

  const app = createApp({
    soilRoutes: dependencies.soilRoutes,
    weatherRoutes: dependencies.weatherRoutes,
    dashboardRoutes: dependencies.dashboardRoutes,
    analysisRoutes: dependencies.analysisRoutes,
    alertsRoutes: dependencies.alertsRoutes,
    chatRoutes: dependencies.chatRoutes,
    reportRoutes: dependencies.reportRoutes
  });

  const {
    server,
    baseUrl
  } = await listenTestServer(app);

  t.after(async () => {
    await closeTestServer(server);
  });

  return {
    dependencies,
    baseUrl
  };
}

// ========================================
// 1. REPORTE COMPLETO MEDIANTE HTTP
// ========================================

test("Genera un reporte diario con datos mock reales", async (t) => {
  const { baseUrl } = await setup(t);

  const response = await fetch(
    `${baseUrl}/api/v1/reports/daily`,
    {
      signal: AbortSignal.timeout(5000)
    }
  );

  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.meta.source, "mock");

  const report = body.data;

  assert.equal(report.reportType, "daily");
  assert.equal(report.referenceMode, "demo");

  assert.equal(
    report.statistics.soil.length,
    7
  );

  assert.equal(
    report.statistics.weather.length,
    6
  );

  assert.ok(report.latestMeasurements.soil.reading);
  assert.ok(report.latestMeasurements.weather.reading);

  assert.equal(
    Date.parse(report.period.to) -
    Date.parse(report.period.from),

    86400000
  );

  assert.equal(
    report.generatedAt,
    report.period.to
  );

  assert.equal(
    report.generatedAt,
    body.meta.generatedAt
  );

  assert.equal(
    body.meta.statisticsScope,
    "returned_records"
  );

  assert.match(
    report.summary,
    /datos simulados/i
  );

  assert.match(
    report.summary,
    /no a un historial de alertas/i
  );
});

// ========================================
// 2. CONSISTENCIA CON EL MOTOR
// ========================================

test("El reporte conserva los resultados del motor inteligente", async (t) => {
  const { dependencies } = await setup(t);

  const result =
    await dependencies.reportService.generateDailyReport();

  const report = result.data;

  const analysis =
    dependencies.analysisService.analyze({
      soil: report.latestMeasurements.soil,
      weather: report.latestMeasurements.weather,
      evaluatedAt: report.generatedAt
    });

  assert.equal(
    report.overallStatus,
    analysis.overallStatus
  );

  assert.equal(
    report.dataStatus,
    analysis.dataStatus
  );

  assert.equal(
    report.referenceMode,
    analysis.referenceMode
  );

  assert.deepEqual(
    report.alerts,
    analysis.alerts
  );

  assert.deepEqual(
    report.recommendations,
    analysis.recommendations
  );
});

// ========================================
// 3. ESTADÍSTICAS Y PRECIPITACIÓN
// ========================================

test("Conserva las estadísticas y los acumulados originales", async (t) => {
  const { dependencies } = await setup(t);

  const result =
    await dependencies.reportService.generateDailyReport();

  const { data } = result;

  for (const station of ["soil", "weather"]) {
    for (const statistic of data.statistics[station]) {
      assert.equal(
        statistic.validCount +
        statistic.discardedCount,
        288
      );
    }
  }

  const windDirection =
    data.statistics.weather.find(
      (item) => item.variable === "windDirection"
    );

  assert.equal(windDirection.min, null);
  assert.equal(windDirection.max, null);
  assert.equal(windDirection.average, null);

  const metadata =
    data.latestMeasurements.weather.reading.metadata;

  assert.equal(metadata.rainfallMode, "interval");

  assert.ok(
    Object.hasOwn(metadata, "rainfallLastHour")
  );

  assert.ok(
    Object.hasOwn(metadata, "rainfallLastDay")
  );

  assert.match(
    data.summary,
    /acumulados no se suman/i
  );
});

// ========================================
// 4. PROVEEDORES CONTROLADOS
// ========================================

async function createFixture(
  t,
  {
    soilHistoryStatus = "available",
    weatherHistoryStatus = "available",
    truncated = false,
    missingStations = [],
    staleStations = [],
    invalidStations = []
  } = {}
) {
  const { dependencies } = await setup(t);

  const dashboard =
    await dependencies.dashboardService.getDashboard();

  // Modificar únicamente los snapshots de prueba.
  for (const stationType of missingStations) {
    const snapshot = dashboard.data[stationType];

    snapshot.reading = null;

    snapshot.availability = {
      ...snapshot.availability,
      status: "unavailable",
      ageSeconds: null,
      lastMeasuredAt: null
    };
  }

  for (const stationType of staleStations) {
    const snapshot = dashboard.data[stationType];

    const measuredAt = new Date(
      Date.parse(dashboard.data.analysis.evaluatedAt) -
      3600000
    ).toISOString();

    snapshot.reading.measuredAt = measuredAt;

    snapshot.availability = {
      ...snapshot.availability,
      status: "stale",
      lastMeasuredAt: measuredAt,
      ageSeconds: 3600
    };
  }

  for (const stationType of invalidStations) {
    const reading = dashboard.data[stationType].reading;

    for (const variable of Object.keys(reading.measurements)) {
      reading.measurements[variable] = null;
      reading.quality[variable] = "invalid";
    }
  }

  dashboard.data.analysis =
    dependencies.analysisService.analyze({
      soil: dashboard.data.soil,
      weather: dashboard.data.weather,

      evaluatedAt:
        dashboard.data.analysis.evaluatedAt
    });

  const calls = {
    dashboard: 0,
    soil: [],
    weather: []
  };

  function createHistoryService(stationType, status) {
    return {
      source: "mock",

      async getHistory(query) {
        calls[stationType].push(query);

        if (status === "error") {
          throw new ProviderError(
            "CONNECTION_ERROR",
            "Error privado del proveedor."
          );
        }

        if (status === "unavailable") {
          return {
            data: {
              stationType,
              statistics: []
            },

            meta: {
              source: "mock",
              from: query.from,
              to: query.to,
              returnedCount: 0,
              truncated: false,
              statisticsScope: "returned_records"
            }
          };
        }

        const stationService =
          stationType === "soil"
            ? dependencies.soilService
            : dependencies.weatherService;

        const result =
          await stationService.getHistory(query);

        if (truncated) {
          result.meta.truncated = true;
        }

        return result;
      }
    };
  }

  const service = createReportService({
    dashboardService: {
      source: "mock",

      async getDashboard() {
        calls.dashboard++;
        return dashboard;
      }
    },

    soilService: createHistoryService(
      "soil",
      soilHistoryStatus
    ),

    weatherService: createHistoryService(
      "weather",
      weatherHistoryStatus
    )
  });

  return {
    service,
    dashboard,
    calls
  };
}

// ========================================
// 5. INFORMACIÓN PARCIAL
// ========================================

for (const stationType of ["soil", "weather"]) {
  test(`Genera un reporte sin medición de ${stationType}`, async (t) => {
    const { service } = await createFixture(t, {
      missingStations: [stationType],

      [`${stationType}HistoryStatus`]:
        "unavailable"
    });

    const result =
      await service.generateDailyReport();

    assert.equal(
      result.data.latestMeasurements[stationType].reading,
      null
    );

    assert.equal(
      result.data.statistics[stationType].length,
      0
    );

    assert.equal(
      result.data.dataStatus,
      "partial"
    );

    assert.match(
      result.data.summary,
      /no existen registros históricos/i
    );
  });
}

test("Genera un reporte sin mediciones ni historiales", async (t) => {
  const { service } = await createFixture(t, {
    missingStations: ["soil", "weather"],
    soilHistoryStatus: "unavailable",
    weatherHistoryStatus: "unavailable"
  });

  const result =
    await service.generateDailyReport();

  assert.equal(
    result.data.overallStatus,
    "insufficient_data"
  );

  assert.equal(
    result.data.dataStatus,
    "unavailable"
  );

  assert.deepEqual(
    result.data.statistics,
    {
      soil: [],
      weather: []
    }
  );
});

// ========================================
// 6. DATOS DESACTUALIZADOS E INVÁLIDOS
// ========================================

test("Identifica mediciones desactualizadas", async (t) => {
  const { service } = await createFixture(t, {
    staleStations: ["soil"]
  });

  const result =
    await service.generateDailyReport();

  assert.equal(
    result.data.latestMeasurements.soil.availability.status,
    "stale"
  );

  assert.ok(
    result.data.alerts.some(
      (alert) => alert.ruleId === "RULE-STATION-002"
    )
  );
});

test("Conserva las limitaciones de mediciones inválidas", async (t) => {
  const { service } = await createFixture(t, {
    invalidStations: ["weather"]
  });

  const result =
    await service.generateDailyReport();

  const reading =
    result.data.latestMeasurements.weather.reading;

  assert.ok(
    Object.values(reading.measurements)
      .every((value) => value === null)
  );

  assert.ok(
    result.data.alerts.some(
      (alert) => alert.ruleId === "RULE-STATION-003"
    )
  );
});

// ========================================
// 7. FALLOS DE HISTORIAL
// ========================================

for (const stationType of ["soil", "weather"]) {
  test(`Conserva el reporte ante fallo histórico de ${stationType}`, async (t) => {
    const { service } = await createFixture(t, {
      [`${stationType}HistoryStatus`]: "error"
    });

    const result =
      await service.generateDailyReport();

    const otherStation =
      stationType === "soil"
        ? "weather"
        : "soil";

    assert.equal(
      result.data.statistics[stationType].length,
      0
    );

    assert.ok(
      result.data.statistics[otherStation].length > 0
    );

    assert.match(
      result.data.summary,
      /no fue posible consultar el historial/i
    );

    assert.doesNotMatch(
      result.data.summary,
      /Error privado del proveedor/
    );
  });
}

// ========================================
// 8. HISTORIALES TRUNCADOS
// ========================================

test("Informa cuando las estadísticas son parciales", async (t) => {
  const { service } = await createFixture(t, {
    truncated: true
  });

  const result =
    await service.generateDailyReport();

  assert.deepEqual(
    result.meta.historyTruncated,
    {
      soil: true,
      weather: true
    }
  );

  assert.equal(
    result.meta.statisticsScope,
    "returned_records"
  );

  assert.match(
    result.data.summary,
    /historial fue truncado/i
  );

  assert.match(
    result.data.summary,
    /no a todo el periodo/i
  );
});

// ========================================
// 9. CONSULTAS NECESARIAS
// ========================================

test("Consulta el dashboard y cada historial una sola vez", async (t) => {
  const {
    service,
    calls
  } = await createFixture(t);

  const result =
    await service.generateDailyReport();

  assert.equal(calls.dashboard, 1);
  assert.equal(calls.soil.length, 1);
  assert.equal(calls.weather.length, 1);

  const expectedQuery = {
    period: "custom",
    from: result.data.period.from,
    to: result.data.period.to,
    limit: 1000
  };

  assert.deepEqual(
    calls.soil[0],
    expectedQuery
  );

  assert.deepEqual(
    calls.weather[0],
    expectedQuery
  );
});

// ========================================
// 10. FALLO DE ACCESO A DATOS
// ========================================

test("Propaga el error cuando ambas consultas actuales fallan", async (t) => {
  const { dependencies } = await setup(t);

  const error = new ProviderError(
    "CONNECTION_ERROR",
    "No fue posible consultar las estaciones."
  );

  const service = createReportService({
    dashboardService: {
      source: "mock",

      async getDashboard() {
        throw error;
      }
    },

    soilService: dependencies.soilService,
    weatherService: dependencies.weatherService
  });

  await assert.rejects(
    () => service.generateDailyReport(),

    (receivedError) => receivedError === error
  );
});