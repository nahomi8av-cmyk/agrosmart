import test from "node:test";
import assert from "node:assert/strict";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  getStationMeasurements,
  getStationInsights,
  renderMonitoringContent
} from "../../../frontend/js/pages/monitoring.js";

import {
  renderSoil
} from "../../../frontend/js/pages/soil.js";

import {
  renderWeather
} from "../../../frontend/js/pages/weather.js";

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
// 1. ESTRUCTURA DE LAS PÁGINAS
// ========================================

for (const [name, render] of [
  ["suelo", renderSoil],
  ["meteorología", renderWeather]
]) {
  test(`La página de ${name} contiene los controles necesarios`, () => {
    const html = render();

    for (const id of [
      "monitoring-content",
      "monitoring-feedback",
      "monitoring-refresh-button",
      "monitoring-source",
      "monitoring-updated-at"
    ]) {
      assert.ok(
        html.includes(`id="${id}"`)
      );
    }

    assert.match(
      html,
      /href="#\/history"/
    );
  });
}

// ========================================
// 2. VARIABLES Y GRUPOS
// ========================================

test("Representa las siete variables del suelo", async () => {
  const { dashboard } =
    await createFixture();

  const html = renderMonitoringContent(
    "soil",
    dashboard
  );

  assert.equal(
    (
      html.match(/class="metric-card"/g) ?? []
    ).length,
    7
  );

  for (const title of [
    "Condiciones físicas",
    "Condiciones químicas",
    "Macronutrientes"
  ]) {
    assert.ok(html.includes(title));
  }
});

test("Representa las seis variables meteorológicas", async () => {
  const { dashboard } =
    await createFixture();

  const html = renderMonitoringContent(
    "weather",
    dashboard
  );

  assert.equal(
    (
      html.match(/class="metric-card"/g) ?? []
    ).length,
    6
  );

  for (const title of [
    "Condiciones ambientales",
    "Condiciones del viento",
    "Precipitación",
    "Iluminación"
  ]) {
    assert.ok(html.includes(title));
  }
});

// ========================================
// 3. CONSISTENCIA DE LAS MEDICIONES
// ========================================

for (const stationType of [
  "soil",
  "weather"
]) {
  test(`Conserva las evaluaciones originales de ${stationType}`, async () => {
    const { dashboard } =
      await createFixture();

    const measurements =
      getStationMeasurements(
        dashboard.data,
        stationType
      );

    for (const measurement of measurements) {
      const assessment =
        dashboard.data.analysis.assessments.find(
          (item) =>
            item.stationType === stationType &&
            item.variable === measurement.variable
        );

      assert.ok(assessment);

      for (const property of [
        "value",
        "unit",
        "status",
        "measuredAt",
        "reference",
        "message"
      ]) {
        assert.deepEqual(
          measurement[property],
          assessment[property] ?? null
        );
      }
    }
  });
}

// ========================================
// 4. DATOS SIMULADOS
// ========================================

test("Identifica datos simulados y referencias de demostración", async () => {
  const { dashboard } =
    await createFixture();

  for (const stationType of [
    "soil",
    "weather"
  ]) {
    const html = renderMonitoringContent(
      stationType,
      dashboard
    );

    assert.match(
      html,
      /Datos simulados/
    );

    assert.match(
      html,
      /referencias de demostración/i
    );
  }
});

// ========================================
// 5. ESTACIONES SIN MEDICIONES
// ========================================

for (const stationType of [
  "soil",
  "weather"
]) {
  test(`Representa una estación ${stationType} sin datos`, async () => {
    const {
      dependencies,
      dashboard
    } = await createFixture();

    dashboard.data[stationType].reading =
      null;

    dashboard.data[stationType].availability = {
      ...dashboard.data[stationType].availability,

      status: "unavailable",
      lastMeasuredAt: null,
      ageSeconds: null
    };

    updateAnalysis(
      dependencies,
      dashboard
    );

    const measurements =
      getStationMeasurements(
        dashboard.data,
        stationType
      );

    assert.ok(
      measurements.every(
        (item) => item.value === null
      )
    );

    const html = renderMonitoringContent(
      stationType,
      dashboard
    );

    assert.match(html, /Sin datos/);
  });
}

// ========================================
// 6. MEDICIONES DESACTUALIZADAS
// ========================================

test("Conserva e identifica las mediciones desactualizadas", async () => {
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

  const measurements =
    getStationMeasurements(
      dashboard.data,
      "soil"
    );

  assert.ok(
    measurements.every(
      (item) => item.status === "stale"
    )
  );

  assert.ok(
    measurements.some(
      (item) => Number.isFinite(item.value)
    )
  );

  const html = renderMonitoringContent(
    "soil",
    dashboard
  );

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
// 7. CEROS AMBIGUOS
// ========================================

test("Informa sobre lecturas meteorológicas ambiguas", async () => {
  const {
    dependencies,
    dashboard
  } = await createFixture();

  const reading =
    dashboard.data.weather.reading;

  reading.measurements.windSpeed = null;
  reading.quality.windSpeed = "invalid";

  reading.measurements.rainfall = null;
  reading.quality.rainfall = "invalid";

  reading.metadata.ambiguousZeroVariables = [
    "windSpeed",
    "rainfall"
  ];

  updateAnalysis(
    dependencies,
    dashboard
  );

  const measurements =
    getStationMeasurements(
      dashboard.data,
      "weather"
    );

  const wind = measurements.find(
    (item) =>
      item.variable === "windSpeed"
  );

  assert.equal(wind.value, null);
  assert.equal(wind.status, "invalid");

  const html = renderMonitoringContent(
    "weather",
    dashboard
  );

  assert.match(
    html,
    /Lecturas ambiguas/
  );

  assert.match(
    html,
    /no representan ceros/
  );
});

// ========================================
// 8. DIRECCIÓN DEL VIENTO
// ========================================

test("Representa la dirección cardinal del viento", async () => {
  const {
    dependencies,
    dashboard
  } = await createFixture();

  dashboard.data.weather.reading
    .measurements.windDirection = 270;

  updateAnalysis(
    dependencies,
    dashboard
  );

  const html = renderMonitoringContent(
    "weather",
    dashboard
  );

  assert.match(
    html,
    /270° \(O\)/
  );
});

test("Informa las limitaciones de dirección durante condiciones de calma", async () => {
  const {
    dependencies,
    dashboard
  } = await createFixture();

  const reading =
    dashboard.data.weather.reading;

  reading.measurements.windSpeed = 0;
  reading.quality.windSpeed = "valid";

  updateAnalysis(
    dependencies,
    dashboard
  );

  const html = renderMonitoringContent(
    "weather",
    dashboard
  );

  assert.match(
    html,
    /velocidad registrada indica calma/
  );
});

// ========================================
// 9. PRECIPITACIÓN
// ========================================

test("Representa los acumulados originales de precipitación", async () => {
  const { dashboard } =
    await createFixture();

  const metadata =
    dashboard.data.weather.reading.metadata;

  metadata.rainfallLastHour = 0;
  metadata.rainfallLastDay = 3.5;

  const html = renderMonitoringContent(
    "weather",
    dashboard
  );

  assert.match(
    html,
    /Acumulados de precipitación/
  );

  assert.match(html, /0 mm/);
  assert.match(html, /3\.5 mm/);
});

// ========================================
// 10. CONTEXTO METEOROLÓGICO
// ========================================

test("Informa las limitaciones del entorno meteorológico", async () => {
  const { dashboard } =
    await createFixture();

  const html = renderMonitoringContent(
    "weather",
    dashboard
  );

  assert.match(
    html,
    /estación meteorológica exterior/
  );

  assert.match(
    html,
    /microclima específico de la planta/
  );
});

// ========================================
// 11. ALERTAS Y RECOMENDACIONES
// ========================================

test("Selecciona alertas técnicas de la estación correspondiente", async () => {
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

  const soil = getStationInsights(
    dashboard.data,
    "soil"
  );

  const weather = getStationInsights(
    dashboard.data,
    "weather"
  );

  assert.ok(
    soil.alerts.some(
      (alert) =>
        alert.ruleId === "RULE-STATION-007"
    )
  );

  assert.ok(
    !weather.alerts.some(
      (alert) =>
        alert.ruleId === "RULE-STATION-007"
    )
  );

  assert.ok(
    soil.recommendations.length > 0
  );

  const html = renderMonitoringContent(
    "soil",
    dashboard
  );

  assert.match(
    html,
    /Alertas relacionadas/
  );

  assert.match(
    html,
    /Recomendaciones relacionadas/
  );
});

test("Incluye alertas combinadas relevantes para ambas estaciones", async () => {
  const { dashboard } =
    await createFixture();

  const alert = {
    id: "test-combined:soil-01:weather-01",

    category: "combined",

    evidence: [
      {
        stationType: "soil",
        variable: "soilMoisture"
      },
      {
        stationType: "weather",
        variable: "airTemperature"
      }
    ],

    recommendationIds: []
  };

  dashboard.data.analysis.alerts.push(
    alert
  );

  for (const stationType of [
    "soil",
    "weather"
  ]) {
    const result = getStationInsights(
      dashboard.data,
      stationType
    );

    assert.ok(
      result.alerts.some(
        (item) => item.id === alert.id
      )
    );
  }
});

// ========================================
// 12. SEGURIDAD DEL CONTENIDO
// ========================================

test("Escapa textos provenientes del backend", async () => {
  const { dashboard } =
    await createFixture();

  const assessment =
    dashboard.data.analysis.assessments.find(
      (item) =>
        item.stationType === "soil"
    );

  assessment.message =
    "<script>alert('test')</script>";

  const html = renderMonitoringContent(
    "soil",
    dashboard
  );

  assert.doesNotMatch(
    html,
    /<script>/
  );

  assert.match(
    html,
    /&lt;script&gt;/
  );
});