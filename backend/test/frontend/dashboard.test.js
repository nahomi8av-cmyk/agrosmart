import test from "node:test";
import assert from "node:assert/strict";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  renderDashboard,
  renderDashboardContent
} from "../../../frontend/js/pages/dashboard.js";

import {
  renderMetricCard
} from "../../../frontend/js/components/metric-card.js";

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

  return {
    dependencies,
    dashboard
  };
}

function updateAnalysis(
  dependencies,
  dashboard
) {
  dashboard.data.analysis =
    dependencies.analysisService.analyze({
      soil: dashboard.data.soil,
      weather: dashboard.data.weather,

      evaluatedAt:
        dashboard.data.analysis.evaluatedAt
    });
}

// ========================================
// 1. ESTRUCTURA DEL DASHBOARD
// ========================================

test("El dashboard contiene los elementos de actualización", () => {
  const html = renderDashboard();

  for (const id of [
    "dashboard-content",
    "dashboard-feedback",
    "dashboard-refresh-button",
    "dashboard-source",
    "dashboard-updated-at"
  ]) {
    assert.ok(
      html.includes(`id="${id}"`)
    );
  }

  assert.match(
    html,
    /Resumen de monitoreo/
  );
});

// ========================================
// 2. MEDICIONES COMPLETAS
// ========================================

test("Representa las trece variables del dashboard", async () => {
  const { dashboard } =
    await createFixture();

  const html =
    renderDashboardContent(dashboard);

  const cards =
    html.match(
      /class="metric-card"/g
    ) ?? [];

  assert.equal(cards.length, 13);

  assert.match(
    html,
    /Condiciones del suelo/
  );

  assert.match(
    html,
    /Condiciones meteorológicas/
  );

  assert.match(
    html,
    /Estación de suelo/
  );

  assert.match(
    html,
    /Estación meteorológica/
  );
});

// ========================================
// 3. DATOS SIMULADOS
// ========================================

test("Identifica los datos y referencias de demostración", async () => {
  const { dashboard } =
    await createFixture();

  const html =
    renderDashboardContent(dashboard);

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
    /no representan una/
  );
});

// ========================================
// 4. ESTADO GENERAL
// ========================================

for (const [status, label] of [
  ["normal", "Condiciones normales"],
  ["attention", "Requiere atención"],
  ["critical", "Condiciones críticas"],
  ["insufficient_data", "Información insuficiente"]
]) {
  test(`Representa el estado general ${status}`, async () => {
    const { dashboard } =
      await createFixture();

    dashboard.data.analysis.overallStatus =
      status;

    const html =
      renderDashboardContent(dashboard);

    assert.ok(
      html.includes(
        `data-overall-status="${status}"`
      )
    );

    assert.ok(
      html.includes(label)
    );
  });
}

// ========================================
// 5. INFORMACIÓN PARCIAL
// ========================================

test("Conserva la información meteorológica cuando no hay datos de suelo", async () => {
  const {
    dependencies,
    dashboard
  } = await createFixture();

  dashboard.data.soil.reading = null;

  dashboard.data.soil.availability = {
    ...dashboard.data.soil.availability,

    status: "unavailable",
    lastMeasuredAt: null,
    ageSeconds: null
  };

  updateAnalysis(
    dependencies,
    dashboard
  );

  const html =
    renderDashboardContent(dashboard);

  assert.match(
    html,
    /Sin datos/
  );

  assert.match(
    html,
    /Disponible/
  );

  assert.equal(
    dashboard.data.analysis.dataStatus,
    "partial"
  );

  assert.equal(
    (
      html.match(
        /class="metric-card"/g
      ) ?? []
    ).length,

    13
  );
});

test("Representa errores de consulta de una estación", async () => {
  const {
    dependencies,
    dashboard
  } = await createFixture();

  dashboard.data.weather.reading = null;

  dashboard.data.weather.availability = {
    ...dashboard.data.weather.availability,

    status: "error",
    lastMeasuredAt: null,
    ageSeconds: null
  };

  updateAnalysis(
    dependencies,
    dashboard
  );

  const html =
    renderDashboardContent(dashboard);

  assert.match(
    html,
    /Error de consulta/i
  );

  assert.match(
    html,
    /Información insuficiente/
  );
});

// ========================================
// 6. MEDICIONES DESACTUALIZADAS
// ========================================

test("Identifica las mediciones desactualizadas", async () => {
  const {
    dependencies,
    dashboard
  } = await createFixture();

  const snapshot =
    dashboard.data.soil;

  const measuredAt = new Date(
    Date.parse(
      dashboard.data.analysis.evaluatedAt
    ) - 3600000
  ).toISOString();

  snapshot.reading.measuredAt =
    measuredAt;

  snapshot.availability = {
    ...snapshot.availability,

    status: "stale",
    lastMeasuredAt: measuredAt,
    ageSeconds: 3600
  };

  updateAnalysis(
    dependencies,
    dashboard
  );

  const html =
    renderDashboardContent(dashboard);

  assert.match(
    html,
    /Desactualizada/
  );

  assert.match(
    html,
    /Hace 1 hora/
  );
});

// ========================================
// 7. ALERTAS Y RECOMENDACIONES
// ========================================

test("Representa las alertas y recomendaciones del motor", async () => {
  const {
    dependencies,
    dashboard
  } = await createFixture();

  dashboard.data.soil.reading = null;

  dashboard.data.soil.availability = {
    ...dashboard.data.soil.availability,

    status: "error",
    lastMeasuredAt: null,
    ageSeconds: null
  };

  updateAnalysis(
    dependencies,
    dashboard
  );

  const { analysis } =
    dashboard.data;

  assert.ok(
    analysis.alerts.length > 0
  );

  assert.ok(
    analysis.recommendations.length > 0
  );

  const html =
    renderDashboardContent(dashboard);

  assert.ok(
    html.includes(
      analysis.alerts[0].title
    )
  );

  assert.ok(
    html.includes(
      analysis.recommendations[0].title
    )
  );

  assert.match(
    html,
    /Recomendaciones del sistema experto/
  );
});

// ========================================
// 8. PRECIPITACIÓN
// ========================================

test("Representa los acumulados de precipitación disponibles", async () => {
  const { dashboard } =
    await createFixture();

  const metadata =
    dashboard.data.weather.reading.metadata;

  metadata.rainfallLastHour = 0;
  metadata.rainfallLastDay = 2.5;

  metadata.rainfallLastHourComplete =
    true;

  metadata.rainfallLastDayComplete =
    false;

  const html =
    renderDashboardContent(dashboard);

  assert.match(
    html,
    /Acumulados de precipitación/
  );

  assert.match(
    html,
    /0 mm/
  );

  assert.match(
    html,
    /2\.5 mm/
  );

  assert.match(
    html,
    /Acumulado incompleto/
  );
});

test("Omite acumulados de precipitación inexistentes", async () => {
  const { dashboard } =
    await createFixture();

  const metadata =
    dashboard.data.weather.reading.metadata;

  metadata.rainfallLastHour = null;
  metadata.rainfallLastDay = null;

  const html =
    renderDashboardContent(dashboard);

  assert.doesNotMatch(
    html,
    /Acumulados de precipitación/
  );
});

// ========================================
// 9. TARJETAS DE MEDICIONES
// ========================================

test("Una medición faltante no se representa como cero", () => {
  const html = renderMetricCard({
    variable: "rainfall",
    value: null,
    unit: "mm",
    status: "no_data"
  });

  assert.match(html, /—/);

  assert.doesNotMatch(
    html,
    /class="metric-card-unit"/
  );
});

test("Una medición válida con valor cero conserva su unidad", () => {
  const html = renderMetricCard({
    variable: "rainfall",
    value: 0,
    unit: "mm",
    status: "no_reference"
  });

  assert.match(
    html,
    /metric-card-value tabular-numbers">\s*0\s*</
  );

  assert.match(
    html,
    /metric-card-unit">\s*mm\s*</
  );
});

test("No presenta valores de mediciones inválidas", () => {
  const html = renderMetricCard({
    variable: "soilMoisture",
    value: 999,
    unit: "%",
    status: "invalid"
  });

  assert.match(html, /—/);

  assert.doesNotMatch(
    html,
    /999/
  );
});

test("Identifica fechas estimadas", () => {
  const html = renderMetricCard({
    variable: "airTemperature",
    value: 24,
    unit: "°C",
    status: "no_reference",

    measuredAt:
      "2026-12-07T03:00:00Z",

    metadata: {
      measuredAtEstimated: true
    }
  });

  assert.match(
    html,
    /\(estimada\)/
  );
});

test("Muestra la dirección cardinal del viento", () => {
  const html = renderMetricCard({
    variable: "windDirection",
    value: 270,
    unit: "°",
    status: "no_reference"
  });

  assert.match(
    html,
    /270° \(O\)/
  );
});

// ========================================
// 10. SEGURIDAD DEL CONTENIDO
// ========================================

test("Escapa los textos recibidos desde la API", async () => {
  const { dashboard } =
    await createFixture();

  dashboard.data.analysis.summary =
    "<script>alert('test')</script>";

  const html =
    renderDashboardContent(dashboard);

  assert.doesNotMatch(
    html,
    /<script>/
  );

  assert.match(
    html,
    /&lt;script&gt;/
  );
});