import test from "node:test";
import assert from "node:assert/strict";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  renderReports,
  renderReportDocument,
  renderReportStatistics,
  getReportMeasurements
} from "../../../frontend/js/pages/reports.js";

// ========================================
// DATOS DE PRUEBA
// ========================================

async function createFixture() {
  const dependencies = await createDependencies({
    config: {
      dataSource: "mock",
      soilMaxAgeSeconds: 600,
      weatherMaxAgeSeconds: 600,
      maxStationTimeSkewSeconds: 300,

      ai: {
        enabled: false
      },

      email: {
        enabled: false
      },

      dailyReport: {
        enabled: false
      }
    }
  });

  const dashboard =
    await dependencies.dashboardService.getDashboard();

  const [soilHistory, weatherHistory] =
    await Promise.all([
      dependencies.soilService.getHistory({
        period: "24h",
        limit: 1000
      }),

      dependencies.weatherService.getHistory({
        period: "24h",
        limit: 1000
      })
    ]);

  const { data, meta } = dashboard;

  return {
    success: true,

    data: {
      reportType: "daily",

      generatedAt:
        meta.generatedAt,

      period: {
        from: soilHistory.meta.from,
        to: soilHistory.meta.to
      },

      overallStatus:
        data.analysis.overallStatus,

      dataStatus:
        data.analysis.dataStatus,

      referenceMode:
        data.analysis.referenceMode,

      summary:
        data.analysis.summary,

      latestMeasurements: {
        soil: data.soil,
        weather: data.weather
      },

      statistics: {
        soil: soilHistory.data.statistics,
        weather: weatherHistory.data.statistics
      },

      alerts:
        data.analysis.alerts,

      recommendations:
        data.analysis.recommendations
    },

    meta: {
      source: "mock",

      generatedAt:
        meta.generatedAt,

      historyTruncated: {
        soil: soilHistory.meta.truncated,
        weather: weatherHistory.meta.truncated
      },

      statisticsScope: "returned_records"
    }
  };
}

// ========================================
// 1. ESTRUCTURA DE LA PÁGINA
// ========================================

test("La página contiene los controles de reportes y correo", () => {
  const html = renderReports();

  for (const id of [
    "refresh-report-button",
    "print-report-button",
    "send-report-button",
    "report-feedback",
    "report-delivery-feedback",
    "report-content"
  ]) {
    assert.ok(
      html.includes(`id="${id}"`)
    );
  }
});

// ========================================
// 2. CONTENIDO DEL REPORTE
// ========================================

test("El reporte contiene todas las secciones principales", async () => {
  const fixture =
    await createFixture();

  const html =
    renderReportDocument(fixture);

  for (const title of [
    "Reporte de monitoreo agroambiental",
    "Resumen ejecutivo",
    "Mediciones de las estaciones",
    "Estadísticas históricas",
    "Alertas actuales",
    "Recomendaciones del sistema experto",
    "Limitaciones de la información"
  ]) {
    assert.ok(
      html.includes(title)
    );
  }
});

// ========================================
// 3. PERIODO DEL REPORTE
// ========================================

test("Identifica el periodo de las últimas 24 horas", async () => {
  const fixture =
    await createFixture();

  const html =
    renderReportDocument(fixture);

  assert.equal(
    Date.parse(fixture.data.period.to) -
    Date.parse(fixture.data.period.from),

    86400000
  );

  assert.match(
    html,
    /Inicio del periodo/
  );

  assert.match(
    html,
    /Fin del periodo/
  );

  assert.match(
    html,
    /Fecha de generación/
  );

  assert.match(
    html,
    /últimas 24 horas, no a un día calendario/
  );
});

// ========================================
// 4. MEDICIONES DE AMBAS ESTACIONES
// ========================================

for (const [stationType, count] of [
  ["soil", 7],
  ["weather", 6]
]) {
  test(`Representa las ${count} variables de ${stationType}`, async () => {
    const fixture =
      await createFixture();

    const measurements =
      getReportMeasurements(
        stationType,

        fixture.data.latestMeasurements[
          stationType
        ]
      );

    assert.equal(
      measurements.length,
      count
    );

    assert.ok(
      measurements.every(
        (item) =>
          Number.isFinite(item.value)
      )
    );
  });
}

// ========================================
// 5. DATOS SIMULADOS
// ========================================

test("Identifica datos simulados y referencias de demostración", async () => {
  const fixture =
    await createFixture();

  const html =
    renderReportDocument(fixture);

  assert.match(
    html,
    /Datos simulados/
  );

  assert.match(
    html,
    /Referencias de demostración/
  );

  assert.match(
    html,
    /no representa mediciones físicas actuales/
  );
});

// ========================================
// 6. MEDICIONES FALTANTES E INVÁLIDAS
// ========================================

test("Distingue mediciones faltantes, inválidas y ceros válidos", async () => {
  const fixture =
    await createFixture();

  const snapshot =
    fixture.data.latestMeasurements.weather;

  snapshot.reading.measurements.windSpeed =
    null;

  snapshot.reading.quality.windSpeed =
    "missing";

  snapshot.reading.measurements.luminosity =
    0;

  snapshot.reading.quality.luminosity =
    "invalid";

  snapshot.reading.measurements.rainfall =
    0;

  snapshot.reading.quality.rainfall =
    "valid";

  const measurements =
    getReportMeasurements(
      "weather",
      snapshot
    );

  const find = (variable) =>
    measurements.find(
      (item) =>
        item.variable === variable
    );

  assert.equal(
    find("windSpeed").value,
    null
  );

  assert.equal(
    find("windSpeed").status,
    "no_data"
  );

  assert.equal(
    find("luminosity").value,
    null
  );

  assert.equal(
    find("luminosity").status,
    "invalid"
  );

  assert.equal(
    find("rainfall").value,
    0
  );

  assert.equal(
    find("rainfall").status,
    "available"
  );
});

// ========================================
// 7. MEDICIONES DESACTUALIZADAS
// ========================================

test("Conserva mediciones desactualizadas sin presentarlas como actuales", async () => {
  const fixture =
    await createFixture();

  const snapshot =
    fixture.data.latestMeasurements.soil;

  snapshot.availability.status =
    "stale";

  const measurements =
    getReportMeasurements(
      "soil",
      snapshot
    );

  assert.ok(
    measurements.every(
      (item) =>
        item.status === "stale"
    )
  );

  assert.ok(
    measurements.every(
      (item) =>
        Number.isFinite(item.value)
    )
  );

  assert.match(
    renderReportDocument(fixture),
    /Desactualizado/
  );
});

// ========================================
// 8. ESTACIONES SIN DATOS
// ========================================

test("Representa una estación sin mediciones disponibles", async () => {
  const fixture =
    await createFixture();

  const snapshot =
    fixture.data.latestMeasurements.soil;

  snapshot.reading = null;

  snapshot.availability = {
    ...snapshot.availability,

    status: "unavailable",
    lastMeasuredAt: null,
    ageSeconds: null
  };

  const measurements =
    getReportMeasurements(
      "soil",
      snapshot
    );

  assert.equal(
    measurements.length,
    7
  );

  assert.ok(
    measurements.every(
      (item) =>
        item.value === null &&
        item.status === "no_data"
    )
  );

  assert.match(
    renderReportDocument(fixture),
    /Sin datos/
  );
});

test("Distingue errores de consulta de estaciones sin datos", async () => {
  const fixture =
    await createFixture();

  const snapshot =
    fixture.data.latestMeasurements.weather;

  snapshot.reading = null;

  snapshot.availability = {
    ...snapshot.availability,

    status: "error",
    lastMeasuredAt: null,
    ageSeconds: null
  };

  const measurements =
    getReportMeasurements(
      "weather",
      snapshot
    );

  assert.ok(
    measurements.every(
      (item) =>
        item.value === null &&
        item.status === "error"
    )
  );

  assert.match(
    renderReportDocument(fixture),
    /Error de consulta/
  );
});

// ========================================
// 9. ESTADÍSTICAS
// ========================================

test("Representa las estadísticas originales sin modificarlas", async () => {
  const fixture =
    await createFixture();

  const original =
    structuredClone(
      fixture.data.statistics
    );

  const statistic =
    fixture.data.statistics.soil.find(
      (item) =>
        item.variable === "soilMoisture"
    );

  statistic.min = 12.34;
  statistic.average = 23.45;
  statistic.max = 34.56;

  const expected =
    structuredClone(
      fixture.data.statistics
    );

  const html =
    renderReportStatistics(
      fixture.data,
      fixture.meta
    );

  assert.match(html, /12\.34 %/);
  assert.match(html, /23\.45 %/);
  assert.match(html, /34\.56 %/);

  assert.deepEqual(
    fixture.data.statistics,
    expected
  );

  assert.notDeepEqual(
    original,
    expected
  );
});

// ========================================
// 10. HISTORIALES VACÍOS
// ========================================

test("Muestra un aviso cuando no existen estadísticas históricas", async () => {
  const fixture =
    await createFixture();

  fixture.data.statistics.soil = [];

  const html =
    renderReportStatistics(
      fixture.data,
      fixture.meta
    );

  assert.match(
    html,
    /No existen registros históricos/
  );
});

// ========================================
// 11. TRUNCAMIENTO
// ========================================

test("Identifica estadísticas correspondientes a consultas truncadas", async () => {
  const fixture =
    await createFixture();

  fixture.meta.historyTruncated.weather =
    true;

  const html =
    renderReportStatistics(
      fixture.data,
      fixture.meta
    );

  assert.match(
    html,
    /Consulta truncada/
  );

  assert.match(
    html,
    /no a todo el periodo/
  );
});

// ========================================
// 12. PRECIPITACIÓN
// ========================================

test("Conserva los acumulados originales de precipitación", async () => {
  const fixture =
    await createFixture();

  const metadata =
    fixture.data.latestMeasurements
      .weather.reading.metadata;

  metadata.rainfallLastHour = 0;
  metadata.rainfallLastDay = 3.5;

  const html =
    renderReportDocument(fixture);

  assert.match(
    html,
    /Acumulados de precipitación/
  );

  assert.match(html, /0 mm/);
  assert.match(html, /3\.5 mm/);
});

// ========================================
// 13. INFORMACIÓN INSUFICIENTE
// ========================================

test("Identifica las limitaciones de información y referencias", async () => {
  const fixture =
    await createFixture();

  fixture.meta.source =
    "supabase";

  fixture.data.overallStatus =
    "insufficient_data";

  fixture.data.dataStatus =
    "partial";

  fixture.data.referenceMode =
    "unavailable";

  const html =
    renderReportDocument(fixture);

  assert.match(
    html,
    /Sin referencias agronómicas validadas/
  );

  assert.match(
    html,
    /información disponible es insuficiente o parcial/
  );

  assert.doesNotMatch(
    html,
    /<strong>Datos simulados<\/strong>/
  );
});

// ========================================
// 14. AUSENCIA DE ALERTAS
// ========================================

test("No presenta la ausencia de alertas como garantía de salud", async () => {
  const fixture =
    await createFixture();

  fixture.data.alerts = [];
  fixture.data.recommendations = [];

  const html =
    renderReportDocument(fixture);

  assert.match(
    html,
    /No se generaron alertas/
  );

  assert.match(
    html,
    /no garantiza que las/
  );
});

// ========================================
// 15. SEGURIDAD DEL CONTENIDO
// ========================================

test("Escapa los textos recibidos desde el backend", async () => {
  const fixture =
    await createFixture();

  fixture.data.summary =
    "<script>alert('test')</script>";

  fixture.data.limitations = [
    "<img src=x onerror=alert(1)>"
  ];

  const html =
    renderReportDocument(fixture);

  assert.doesNotMatch(
    html,
    /<script>/
  );

  assert.doesNotMatch(
    html,
    /<img src=x/
  );

  assert.match(
    html,
    /&lt;script&gt;/
  );

  assert.match(
    html,
    /&lt;img/
  );
});

// ========================================
// 16. DESTINATARIO DEL CORREO
// ========================================

test("No permite introducir destinatarios arbitrarios", () => {
  const html = renderReports();

  assert.match(
    html,
    /Configurado en el servidor/
  );

  assert.doesNotMatch(
    html,
    /type="email"/
  );

  assert.match(
    html,
    /Enviar por correo/
  );
});