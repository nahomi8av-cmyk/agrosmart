import test from "node:test";
import assert from "node:assert/strict";

import {
  renderAlerts,
  renderAlertsContent,
  renderAlertsSummary
} from "../../../frontend/js/pages/alerts.js";

import {
  renderAlertCard,
  renderAlertEvidence
} from "../../../frontend/js/components/alert-card.js";

import {
  renderRecommendationCard
} from "../../../frontend/js/components/recommendation-card.js";

import {
  getAlertTypeLabel,
  getRelatedRecommendations,
  getUniqueRecommendations
} from "../../../frontend/js/core/alert-data.js";

// ========================================
// DATOS DE PRUEBA
// ========================================

const EVALUATED_AT =
  "2026-12-07T06:00:00Z";

function createFixture() {
  const recommendation = {
    id: "REC-TEST-001",
    title: "Revisar las condiciones de humedad",
    description:
      "Consultar las mediciones disponibles.",
    reason:
      "Se identificaron condiciones que requieren atención.",
    priority: "high",
    category: "watering",

    relatedAlertIds: [
      "alert-soil",
      "alert-combined"
    ]
  };

  const alerts = [
    {
      id: "alert-soil",
      ruleId: "RULE-TEST-001",
      severity: "critical",
      category: "soil",
      title: "Humedad del suelo baja",
      description:
        "La humedad se encuentra por debajo de la referencia de demostración.",

      evidence: [{
        stationType: "soil",
        variable: "soilMoisture",
        value: 15,
        unit: "%",
        measuredAt: EVALUATED_AT,

        reference: {
          min: 25,
          max: 40,
          unit: "%",
          isDemo: true
        }
      }],

      recommendationIds: [
        recommendation.id
      ],

      evaluatedAt: EVALUATED_AT
    },

    {
      id: "alert-combined",
      ruleId: "RULE-TEST-002",
      severity: "warning",
      category: "combined",
      title: "Condiciones combinadas de atención",
      description:
        "Se detectaron condiciones relacionadas entre ambas estaciones.",

      evidence: [
        {
          stationType: "soil",
          variable: "soilMoisture",
          value: 15,
          unit: "%",
          measuredAt: EVALUATED_AT,
          reference: null
        },
        {
          stationType: "weather",
          variable: "airTemperature",
          value: 35,
          unit: "°C",
          measuredAt: EVALUATED_AT,
          reference: null
        }
      ],

      recommendationIds: [
        recommendation.id
      ],

      evaluatedAt: EVALUATED_AT
    },

    {
      id: "RULE-STATION-006:weather-01",
      ruleId: "RULE-STATION-006",
      severity: "info",
      category: "station",
      title: "Referencias no disponibles",
      description:
        "No existen referencias agronómicas aplicables.",

      evidence: [],
      recommendationIds: [],
      evaluatedAt: EVALUATED_AT
    }
  ];

  return {
    success: true,

    data: {
      evaluatedAt: EVALUATED_AT,

      summary: {
        total: 3,
        critical: 1,
        warning: 1,
        info: 1
      },

      alerts,

      recommendations: [
        recommendation
      ]
    },

    meta: {
      source: "mock",
      generatedAt: EVALUATED_AT,

      filters: {
        severity: null,
        category: null
      }
    }
  };
}

// ========================================
// 1. ESTRUCTURA DE LA PÁGINA
// ========================================

test("La página contiene filtros y controles de actualización", () => {
  const html = renderAlerts();

  for (const id of [
    "alert-severity-filter",
    "alert-category-filter",
    "reset-alert-filters",
    "alerts-refresh-button",
    "alerts-feedback",
    "alerts-content",
    "alerts-source",
    "alerts-updated-at"
  ]) {
    assert.ok(
      html.includes(`id="${id}"`)
    );
  }
});

// ========================================
// 2. FILTROS DISPONIBLES
// ========================================

test("Contempla las importancias y categorías de la API", () => {
  const html = renderAlerts();

  for (const value of [
    "all",
    "critical",
    "warning",
    "info",
    "soil",
    "weather",
    "combined",
    "station"
  ]) {
    assert.ok(
      html.includes(`value="${value}"`)
    );
  }
});

// ========================================
// 3. CONTADORES DEL BACKEND
// ========================================

test("Representa los contadores proporcionados por el backend", () => {
  const html = renderAlertsSummary({
    total: 9,
    critical: 2,
    warning: 4,
    info: 3
  });

  const values = [
    ...html.matchAll(
      /<strong class="tabular-numbers">\s*(\d+)\s*<\/strong>/g
    )
  ].map(
    (match) => Number(match[1])
  );

  assert.deepEqual(
    values,
    [9, 2, 4, 3]
  );
});

// ========================================
// 4. NIVELES DE IMPORTANCIA
// ========================================

test("Representa alertas críticas, advertencias e informativas", () => {
  const fixture = createFixture();

  const html =
    renderAlertsContent(fixture);

  for (const severity of [
    "critical",
    "warning",
    "info"
  ]) {
    assert.ok(
      html.includes(
        `expert-alert-card--${severity}`
      )
    );
  }

  for (const alert of fixture.data.alerts) {
    assert.ok(
      html.includes(alert.title)
    );
  }
});

// ========================================
// 5. ALERTAS TÉCNICAS
// ========================================

test("Distingue condiciones técnicas y agronómicas", () => {
  const { data } = createFixture();

  const technical =
    renderAlertCard(data.alerts[2]);

  const agronomic =
    renderAlertCard(data.alerts[0]);

  assert.match(
    technical,
    /data-alert-type="technical"/
  );

  assert.match(
    technical,
    /Ausencia de referencias/
  );

  assert.match(
    agronomic,
    /data-alert-type="agronomic"/
  );
});

test("Identifica los tipos de alertas de estaciones", () => {
  const rules = [
    ["001", "Disponibilidad de la estación"],
    ["002", "Mediciones desactualizadas"],
    ["003", "Mediciones inválidas"],
    ["004", "Mediciones faltantes"],
    ["005", "Compatibilidad temporal"],
    ["006", "Ausencia de referencias"],
    ["007", "Error de consulta"]
  ];

  for (const [id, label] of rules) {
    assert.equal(
      getAlertTypeLabel({
        category: "station",
        ruleId: `RULE-STATION-${id}`
      }),

      label
    );
  }
});

// ========================================
// 6. EVIDENCIAS
// ========================================

test("Representa valores, unidades y referencias de demostración", () => {
  const { data } = createFixture();

  const html = renderAlertEvidence(
    data.alerts[0].evidence[0]
  );

  assert.match(html, /15 %/);
  assert.match(html, /25 %/);
  assert.match(html, /40 %/);

  assert.match(
    html,
    /Referencia de demostración/
  );

  assert.match(
    html,
    /Fecha de medición/
  );
});

test("Representa evidencias de ambas estaciones en alertas combinadas", () => {
  const { data } = createFixture();

  const html = renderAlertCard(
    data.alerts[1]
  );

  assert.match(
    html,
    /Humedad del suelo/i
  );

  assert.match(
    html,
    /Temperatura ambiental/i
  );

  assert.match(html, /15 %/);
  assert.match(html, /35 °C/);
});

test("No convierte una evidencia faltante en cero", () => {
  const html = renderAlertEvidence({
    stationType: "weather",
    variable: "rainfall",
    value: null,
    unit: "mm",
    measuredAt: EVALUATED_AT,
    reference: null
  });

  assert.match(html, /—/);

  assert.doesNotMatch(
    html,
    /0 mm/
  );
});

test("Conserva el valor cero cuando está disponible", () => {
  const html = renderAlertEvidence({
    stationType: "weather",
    variable: "rainfall",
    value: 0,
    unit: "mm",
    measuredAt: EVALUATED_AT,
    reference: null
  });

  assert.match(html, /0 mm/);
});

test("No inventa evidencias cuando una alerta no las contiene", () => {
  const { data } = createFixture();

  const html = renderAlertCard(
    data.alerts[2]
  );

  assert.match(
    html,
    /no incluye mediciones\s+individuales/
  );

  assert.doesNotMatch(
    html,
    /class="alert-evidence"/
  );
});

// ========================================
// 7. RECOMENDACIONES RELACIONADAS
// ========================================

test("Relaciona las recomendaciones mediante sus identificadores", () => {
  const { data } = createFixture();

  const first = getRelatedRecommendations(
    data.alerts[0],
    data.recommendations
  );

  const second = getRelatedRecommendations(
    data.alerts[1],
    data.recommendations
  );

  assert.equal(first.length, 1);
  assert.equal(second.length, 1);

  assert.equal(
    first[0].id,
    second[0].id
  );
});

test("Evita duplicar recomendaciones asociadas a varias alertas", () => {
  const fixture = createFixture();

  const recommendation =
    fixture.data.recommendations[0];

  fixture.data.recommendations.push(
    structuredClone(recommendation)
  );

  const unique = getUniqueRecommendations(
    fixture.data.recommendations
  );

  assert.equal(unique.length, 1);

  const html =
    renderAlertsContent(fixture);

  const cards =
    html.match(
      /class="card expert-recommendation-card"/g
    ) ?? [];

  assert.equal(cards.length, 1);
});

test("Conserva la descripción, motivo y prioridad de la recomendación", () => {
  const { data } = createFixture();

  const recommendation =
    data.recommendations[0];

  const html = renderRecommendationCard(
    recommendation,
    data.alerts
  );

  for (const value of [
    recommendation.title,
    recommendation.description,
    recommendation.reason
  ]) {
    assert.ok(html.includes(value));
  }

  assert.match(
    html,
    /Prioridad alta/i
  );

  assert.match(
    html,
    /Riego/
  );
});

test("Genera relaciones entre tarjetas sin interferir con el router", () => {
  const { data } = createFixture();

  const alert = renderAlertCard(
    data.alerts[0],
    data.recommendations
  );

  const recommendation =
    renderRecommendationCard(
      data.recommendations[0],
      data.alerts
    );

  assert.match(
    alert,
    /data-scroll-target="recommendation-REC-TEST-001"/
  );

  assert.match(
    recommendation,
    /data-scroll-target="alert-alert-soil"/
  );

  assert.match(
    recommendation,
    /data-scroll-target="alert-alert-combined"/
  );
});

// ========================================
// 8. RESULTADOS VACÍOS
// ========================================

function createEmptyFixture() {
  const fixture = createFixture();

  fixture.data.alerts = [];
  fixture.data.recommendations = [];

  fixture.data.summary = {
    total: 0,
    critical: 0,
    warning: 0,
    info: 0
  };

  return fixture;
}

test("La ausencia de alertas no garantiza que la planta esté sana", () => {
  const html = renderAlertsContent(
    createEmptyFixture()
  );

  assert.match(
    html,
    /No se generaron alertas/
  );

  assert.match(
    html,
    /no garantiza que las condiciones/
  );
});

test("Distingue los resultados vacíos de una consulta filtrada", () => {
  const fixture =
    createEmptyFixture();

  fixture.meta.filters.severity =
    "critical";

  const html =
    renderAlertsContent(fixture);

  assert.match(
    html,
    /Sin resultados para los filtros seleccionados/
  );

  assert.match(
    html,
    /data-reset-filters/
  );
});

// ========================================
// 9. ORIGEN Y LIMITACIONES
// ========================================

test("Identifica los datos simulados y referencias de demostración", () => {
  const html = renderAlertsContent(
    createFixture()
  );

  assert.match(
    html,
    /Datos simulados/
  );

  assert.match(
    html,
    /referencias\s+de demostración/i
  );
});

test("Informa las limitaciones de información en Supabase", () => {
  const fixture = createFixture();

  fixture.meta.source = "supabase";

  const html =
    renderAlertsContent(fixture);

  assert.match(
    html,
    /Limitaciones de la información/
  );

  assert.doesNotMatch(
    html,
    /<strong>Datos simulados<\/strong>/
  );
});

// ========================================
// 10. SEGURIDAD DEL CONTENIDO
// ========================================

test("Escapa los textos recibidos desde la API", () => {
  const fixture = createFixture();

  fixture.data.alerts[0].description =
    "<script>alert('test')</script>";

  fixture.data.recommendations[0].reason =
    "<img src=x onerror=alert(1)>";

  const html =
    renderAlertsContent(fixture);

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