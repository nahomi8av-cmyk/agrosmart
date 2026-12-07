import test from "node:test";
import assert from "node:assert/strict";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  HISTORY_VARIABLES,
  HISTORY_PERIODS,
  selectHistoryVariable
} from "../../../frontend/js/core/history-data.js";

import {
  buildHistoryChartConfig
} from "../../../frontend/js/components/history-chart.js";

import {
  renderHistory,
  renderHistoryStatistics,
  renderHistorySummary
} from "../../../frontend/js/pages/history.js";

// ========================================
// DATOS DE PRUEBA
// ========================================

async function createFixture(
  stationType = "soil",
  period = "24h"
) {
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

  const service =
    stationType === "soil"
      ? dependencies.soilService
      : dependencies.weatherService;

  return service.getHistory({
    period,
    limit: 1000
  });
}

// ========================================
// 1. ESTRUCTURA DE LA PÁGINA
// ========================================

test("La página contiene los filtros, gráfica y tabla", () => {
  const html = renderHistory();

  for (const id of [
    "history-station",
    "history-variable",
    "history-period",
    "history-refresh-button",
    "history-chart",
    "history-statistics",
    "history-table-body",
    "history-prev-page",
    "history-next-page"
  ]) {
    assert.ok(
      html.includes(`id="${id}"`)
    );
  }
});

// ========================================
// 2. VARIABLES Y PERIODOS
// ========================================

test("Contempla las trece variables y los tres periodos principales", () => {
  assert.equal(
    HISTORY_VARIABLES.soil.length,
    7
  );

  assert.equal(
    HISTORY_VARIABLES.weather.length,
    6
  );

  assert.deepEqual(
    HISTORY_PERIODS.map(
      (period) => period.value
    ),
    ["24h", "7d", "30d"]
  );
});

// ========================================
// 3. ESTADÍSTICAS ORIGINALES
// ========================================

for (const stationType of ["soil", "weather"]) {
  test(`Conserva las estadísticas del backend de ${stationType}`, async () => {
    const result =
      await createFixture(stationType);

    for (
      const variable of
      HISTORY_VARIABLES[stationType]
    ) {
      const selection =
        selectHistoryVariable(
          result,
          variable
        );

      const expected =
        result.data.statistics.find(
          (item) =>
            item.variable === variable
        );

      assert.deepEqual(
        selection.statistics,
        expected
      );

      assert.equal(
        selection.records.length,
        result.meta.returnedCount
      );

      assert.deepEqual(
        selection.meta,
        result.meta
      );
    }
  });
}

// ========================================
// 4. CAMBIO DE VARIABLE
// ========================================

test("Permite seleccionar distintas variables de una misma respuesta", async () => {
  const result =
    await createFixture();

  const original =
    structuredClone(result);

  const temperature =
    selectHistoryVariable(
      result,
      "soilTemperature"
    );

  const moisture =
    selectHistoryVariable(
      result,
      "soilMoisture"
    );

  assert.deepEqual(
    temperature.records.map(
      (record) => record.id
    ),

    moisture.records.map(
      (record) => record.id
    )
  );

  assert.notDeepEqual(
    temperature.records.map(
      (record) => record.value
    ),

    moisture.records.map(
      (record) => record.value
    )
  );

  assert.deepEqual(
    result,
    original
  );
});

test("Rechaza variables que no corresponden a la estación", async () => {
  const result =
    await createFixture("soil");

  assert.throws(
    () => selectHistoryVariable(
      result,
      "airTemperature"
    ),

    TypeError
  );
});

// ========================================
// 5. ORDEN Y COBERTURA TEMPORAL
// ========================================

test("Ordena los registros cronológicamente", async () => {
  const result =
    await createFixture();

  result.data.records.reverse();

  const selection =
    selectHistoryVariable(
      result,
      "soilMoisture"
    );

  const timestamps =
    selection.records.map(
      (record) =>
        Date.parse(record.measuredAt)
    );

  assert.deepEqual(
    timestamps,
    [...timestamps].sort(
      (a, b) => a - b
    )
  );

  assert.equal(
    selection.coverage.from,
    selection.records[0].measuredAt
  );

  assert.equal(
    selection.coverage.to,
    selection.records.at(-1).measuredAt
  );
});

// ========================================
// 6. MEDICIONES FALTANTES E INVÁLIDAS
// ========================================

test("Conserva valores null y descarta lecturas inválidas", async () => {
  const result =
    await createFixture("weather");

  const records =
    result.data.records;

  records[0].measurements.rainfall = null;
  records[0].quality.rainfall = "missing";

  records[1].measurements.rainfall = 0;
  records[1].quality.rainfall = "invalid";

  records[2].measurements.rainfall = 0;
  records[2].quality.rainfall = "valid";

  const selection =
    selectHistoryVariable(
      result,
      "rainfall"
    );

  assert.equal(
    selection.records[0].value,
    null
  );

  assert.equal(
    selection.records[0].quality,
    "missing"
  );

  assert.equal(
    selection.records[1].value,
    null
  );

  assert.equal(
    selection.records[1].quality,
    "invalid"
  );

  assert.equal(
    selection.records[2].value,
    0
  );

  assert.equal(
    selection.records[2].quality,
    "valid"
  );
});

// ========================================
// 7. GRÁFICAS DE LÍNEAS
// ========================================

test("Representa mediciones continuas sin interpolar valores faltantes", () => {
  const records = [
    {
      measuredAt: "2026-12-06T12:00:00Z",
      value: 20,
      quality: "valid"
    },
    {
      measuredAt: "2026-12-06T12:05:00Z",
      value: null,
      quality: "missing"
    },
    {
      measuredAt: "2026-12-06T12:10:00Z",
      value: 25,
      quality: "valid"
    }
  ];

  const config =
    buildHistoryChartConfig({
      label: "Temperatura",
      variable: "soilTemperature",
      unit: "°C",
      records
    });

  const dataset =
    config.data.datasets[0];

  assert.equal(config.type, "line");
  assert.equal(dataset.spanGaps, false);
  assert.equal(dataset.showLine, true);

  assert.deepEqual(
    dataset.data.map(
      (point) => point.y
    ),
    [20, null, 25]
  );

  assert.equal(
    config.options.scales.x.type,
    "linear"
  );

  assert.equal(
    dataset.data[0].x,
    Date.parse(records[0].measuredAt)
  );
});

// ========================================
// 8. DIRECCIÓN DEL VIENTO
// ========================================

test("No conecta los valores angulares de dirección del viento", () => {
  const config =
    buildHistoryChartConfig({
      label: "Dirección del viento",
      variable: "windDirection",
      unit: "°",

      records: [
        {
          measuredAt: "2026-12-06T12:00:00Z",
          value: 359,
          quality: "valid"
        },
        {
          measuredAt: "2026-12-06T12:05:00Z",
          value: 0,
          quality: "valid"
        }
      ]
    });

  assert.equal(
    config.data.datasets[0].showLine,
    false
  );

  assert.equal(
    config.options.scales.y.min,
    0
  );

  assert.equal(
    config.options.scales.y.max,
    360
  );
});

// ========================================
// 9. PRECIPITACIÓN
// ========================================

test("Utiliza barras para precipitación de intervalos conocidos", async () => {
  const result =
    await createFixture("weather");

  const selection =
    selectHistoryVariable(
      result,
      "rainfall"
    );

  const config =
    buildHistoryChartConfig({
      label: "Precipitación",
      ...selection
    });

  assert.equal(
    selection.rainfallMode,
    "interval"
  );

  assert.equal(
    config.type,
    "bar"
  );

  assert.deepEqual(
    config.data.datasets[0].data.map(
      (point) => point.y
    ),

    selection.records.map(
      (record) => record.value
    )
  );
});

test("No utiliza barras para precipitación de significado desconocido", () => {
  const config =
    buildHistoryChartConfig({
      label: "Precipitación",
      variable: "rainfall",
      rainfallMode: null,
      unit: "mm",

      records: [{
        measuredAt: "2026-12-06T12:00:00Z",
        value: 2,
        quality: "valid"
      }]
    });

  assert.equal(config.type, "line");

  assert.equal(
    config.data.datasets[0].showLine,
    false
  );
});

// ========================================
// 10. TRUNCAMIENTO
// ========================================

for (const period of ["7d", "30d"]) {
  test(`Identifica el truncamiento del periodo ${period}`, async () => {
    const result =
      await createFixture(
        "soil",
        period
      );

    const selection =
      selectHistoryVariable(
        result,
        "soilMoisture"
      );

    assert.equal(
      selection.meta.truncated,
      true
    );

    assert.equal(
      selection.records.length,
      1000
    );

    const html =
      renderHistorySummary(selection);

    assert.match(
      html,
      /Consulta truncada/
    );

    assert.match(
      html,
      /únicamente a los registros obtenidos/
    );
  });
}

// ========================================
// 11. HISTORIAL SIN REGISTROS
// ========================================

test("Representa un historial vacío sin inventar mediciones", async () => {
  const result =
    await createFixture();

  result.data.records = [];
  result.data.statistics = [];
  result.meta.returnedCount = 0;
  result.meta.truncated = false;

  const selection =
    selectHistoryVariable(
      result,
      "soilMoisture"
    );

  assert.deepEqual(
    selection.records,
    []
  );

  assert.equal(
    selection.statistics,
    null
  );

  assert.deepEqual(
    selection.coverage,
    {
      from: null,
      to: null
    }
  );

  assert.match(
    renderHistorySummary(selection),
    /Sin registros/
  );

  assert.match(
    renderHistoryStatistics(selection),
    /—/
  );
});

// ========================================
// 12. ESTADÍSTICAS ANGULARES
// ========================================

test("No inventa promedios para la dirección del viento", async () => {
  const result =
    await createFixture("weather");

  const selection =
    selectHistoryVariable(
      result,
      "windDirection"
    );

  assert.equal(
    selection.statistics.average,
    null
  );

  assert.match(
    renderHistoryStatistics(selection),
    /No aplica a datos angulares/
  );
});

// ========================================
// 13. INFORMACIÓN PARCIAL
// ========================================

test("Informa cuando existen mediciones descartadas", async () => {
  const result =
    await createFixture("weather");

  const statistic =
    result.data.statistics.find(
      (item) =>
        item.variable === "airTemperature"
    );

  statistic.validCount -= 10;
  statistic.discardedCount += 10;

  const selection =
    selectHistoryVariable(
      result,
      "airTemperature"
    );

  const html =
    renderHistorySummary(selection);

  assert.match(
    html,
    /Información parcial/
  );

  assert.match(
    html,
    /10\s+mediciones faltantes o inválidas/
  );
});

// ========================================
// 14. ORIGEN DE LOS DATOS
// ========================================

test("Identifica los registros históricos simulados", async () => {
  const result =
    await createFixture();

  const selection =
    selectHistoryVariable(
      result,
      "soilMoisture"
    );

  assert.match(
    renderHistorySummary(selection),
    /Datos simulados/
  );
});