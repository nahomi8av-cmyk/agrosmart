import { readFile } from "node:fs/promises";

import {
  analyzeMeasurements,
  OverallStatus,
  DataStatus
} from "../src/intelligence/engine.js";

import {
  getPlantConfig
} from "../src/config/plant.config.js";

// =============================================
// CONFIGURACIÓN
// =============================================

const SCENARIOS_FILE = new URL(
  "../../database/mock/scenarios.json",
  import.meta.url
);

const SOIL_MAX_AGE_SECONDS = 600;
const WEATHER_MAX_AGE_SECONDS = 600;

// =============================================
// CARGA DE ESCENARIOS
// =============================================

async function loadScenarios() {
  const content = await readFile(
    SCENARIOS_FILE,
    "utf8"
  );

  return JSON.parse(content);
}

// =============================================
// EJECUCIÓN DEL MOTOR DE INFERENCIA
// =============================================

function analyzeScenario(scenario) {
  const plantConfig = {
    ...getPlantConfig("mock"),
    referenceMode: scenario.referenceMode
  };

  return analyzeMeasurements({
    soil: scenario.soil,
    weather: scenario.weather,
    evaluatedAt: scenario.evaluatedAt,
    plantConfig,
    soilMaxAgeSeconds: SOIL_MAX_AGE_SECONDS,
    weatherMaxAgeSeconds: WEATHER_MAX_AGE_SECONDS
  });
}

// =============================================
// ESCENARIO CRÍTICO ADICIONAL
// =============================================

function createCriticalScenario(scenarios) {
  const base = scenarios.find(
    (scenario) => scenario.id === "MOCK-01"
  );

  if (!base) {
    throw new Error(
      "No se encontró el escenario base MOCK-01."
    );
  }

  const scenario = structuredClone(base);

  scenario.id = "DEMO-CRITICAL";

  scenario.name =
    "Condición crítica de humedad del suelo";

  scenario.description =
    "Escenario adicional de demostración con una " +
    "humedad del suelo de 10% y mediciones restantes " +
    "dentro de sus referencias sintéticas.";

  scenario.soil.measurements.soilMoisture = 10;

  scenario.soil.quality.soilMoisture = "valid";

  scenario.referenceMode = "demo";

  return scenario;
}

// =============================================
// ENCABEZADO DE DEMOSTRACIÓN
// =============================================

function printHeader() {
  console.log(
    "\n=================================================="
  );

  console.log("AgroSmart - Sistema experto");

  console.log(
    "Motor de inferencia basado en reglas de producción"
  );

  console.log(
    "=================================================="
  );

  console.log(
    "Fuente de datos: simulada"
  );

  console.log(
    "Las referencias demo no representan " +
    "rangos agronómicos validados."
  );
}

// =============================================
// RESUMEN DE TODOS LOS ESCENARIOS
// =============================================

function printSummary(scenarios) {
  printHeader();

  const analyses = scenarios.map(
    (scenario) => ({
      scenario,
      analysis: analyzeScenario(scenario)
    })
  );

  const rows = analyses.map(
    ({ scenario, analysis }) => ({
      scenario: scenario.id,
      overallStatus: analysis.overallStatus,
      dataStatus: analysis.dataStatus,
      referenceMode: analysis.referenceMode,
      assessments: analysis.assessments.length,
      alerts: analysis.alerts.length,
      recommendations:
        analysis.recommendations.length
    })
  );

  console.log("\nRESULTADOS POR ESCENARIO");

  console.table(rows);

  // Contabilizar los estados generales.
  const overallCounts = Object.fromEntries(
    Object.values(OverallStatus).map(
      (status) => [
        status,
        analyses.filter(
          ({ analysis }) =>
            analysis.overallStatus === status
        ).length
      ]
    )
  );

  console.log("\nESTADOS GENERALES");

  console.table(overallCounts);

  // Contabilizar la disponibilidad de los datos.
  const dataCounts = Object.fromEntries(
    Object.values(DataStatus).map(
      (status) => [
        status,
        analyses.filter(
          ({ analysis }) =>
            analysis.dataStatus === status
        ).length
      ]
    )
  );

  console.log("\nDISPONIBILIDAD DE DATOS");

  console.table(dataCounts);

  // Agrupar todas las alertas.
  const allAlerts = analyses.flatMap(
    ({ analysis }) => analysis.alerts
  );

  const severityCounts = {
    critical: 0,
    warning: 0,
    info: 0
  };

  const categoryCounts = {
    soil: 0,
    weather: 0,
    station: 0,
    combined: 0
  };

  for (const alert of allAlerts) {
    severityCounts[alert.severity]++;
    categoryCounts[alert.category]++;
  }

  console.log("\nALERTAS POR SEVERIDAD");

  console.table(severityCounts);

  console.log("\nALERTAS POR CATEGORÍA");

  console.table(categoryCounts);

  // Mostrar los resultados acumulados.
  console.log("\nRESULTADOS TOTALES");

  console.log(
    `Escenarios evaluados: ${scenarios.length}`
  );

  for (const property of [
    "assessments",
    "alerts",
    "recommendations"
  ]) {
    const total = rows.reduce(
      (sum, row) => sum + row[property],
      0
    );

    console.log(`Total ${property}: ${total}`);
  }

  console.log(
    "=================================================="
  );
}

// =============================================
// ANÁLISIS DETALLADO DE UN ESCENARIO
// =============================================

function printScenario(scenario, analysis) {
  printHeader();

  console.log(
    `\nESCENARIO: ${scenario.id}`
  );

  console.log(scenario.name);
  console.log(scenario.description);

  console.log(
    `Fecha de evaluación: ${analysis.evaluatedAt}`
  );

  // ===========================================
  // ESTADO GENERAL
  // ===========================================

  console.log("\nESTADO GENERAL");

  console.log(
    `Estado: ${analysis.overallStatus}`
  );

  console.log(
    `Disponibilidad: ${analysis.dataStatus}`
  );

  console.log(
    `Referencias: ${analysis.referenceMode}`
  );

  console.log("\nRESUMEN");

  console.log(analysis.summary);

  // ===========================================
  // MEDICIONES CLASIFICADAS
  // ===========================================

  console.log("\nMEDICIONES CLASIFICADAS");

  console.table(
    analysis.assessments.map(
      (assessment) => ({
        station: assessment.stationType,
        variable: assessment.variable,
        value: assessment.value,
        unit: assessment.unit,
        status: assessment.status,

        min: assessment.reference?.min ?? null,

        max: assessment.reference?.max ?? null
      })
    )
  );

  // ===========================================
  // ALERTAS
  // ===========================================

  console.log("\nALERTAS GENERADAS");

  if (analysis.alerts.length === 0) {
    console.log("No se generaron alertas.");
  }

  for (const alert of analysis.alerts) {
    console.log("\n----------------------------------");

    console.log(
      `[${alert.severity}] ${alert.title}`
    );

    console.log(`ID: ${alert.id}`);

    console.log(`Regla: ${alert.ruleId}`);

    console.log(`Categoría: ${alert.category}`);

    console.log(alert.description);

    if (alert.evidence.length > 0) {
      console.log("Evidencias:");

      console.table(
        alert.evidence.map((evidence) => ({
          variable: evidence.variable,
          station: evidence.stationType,
          value: evidence.value,
          unit: evidence.unit,
          measuredAt: evidence.measuredAt,

          min: evidence.reference?.min ?? null,

          max: evidence.reference?.max ?? null
        }))
      );
    } else {
      console.log(
        "No existen mediciones disponibles " +
        "para utilizar como evidencia."
      );
    }

    console.log(
      "Recomendaciones asociadas:",
      alert.recommendationIds.join(", ") || "-"
    );
  }

  // ===========================================
  // RECOMENDACIONES
  // ===========================================

  console.log("\nRECOMENDACIONES GENERADAS");

  if (analysis.recommendations.length === 0) {
    console.log(
      "No se generaron recomendaciones específicas."
    );
  }

  for (const recommendation of analysis.recommendations) {
    console.log("\n----------------------------------");

    console.log(
      `[${recommendation.priority}] ` +
      recommendation.title
    );

    console.log(`ID: ${recommendation.id}`);

    console.log(
      `Categoría: ${recommendation.category}`
    );

    console.log(recommendation.description);

    console.log(
      `Justificación: ${recommendation.reason}`
    );

    console.log("Alertas relacionadas:");

    for (const alertId of recommendation.relatedAlertIds) {
      console.log(`- ${alertId}`);
    }
  }

  // ===========================================
  // TOTALES DEL ANÁLISIS
  // ===========================================

  console.log("\nRESULTADOS DEL ANÁLISIS");

  console.log(
    `Evaluaciones: ${analysis.assessments.length}`
  );

  console.log(
    `Alertas: ${analysis.alerts.length}`
  );

  console.log(
    `Recomendaciones: ${analysis.recommendations.length}`
  );

  console.log(
    "=================================================="
  );
}

// =============================================
// AYUDA DEL SCRIPT
// =============================================

function printHelp() {
  console.log(`
Uso:

  node backend/scripts/preview-engine.js
  node backend/scripts/preview-engine.js MOCK-04
  node backend/scripts/preview-engine.js MOCK-04 --json
  node backend/scripts/preview-engine.js --critical
  node backend/scripts/preview-engine.js --critical --json
  node backend/scripts/preview-engine.js --help
`);
}

// =============================================
// FUNCIÓN PRINCIPAL
// =============================================

async function main() {
  const args = process.argv.slice(2);

  const supportedFlags = [
    "--json",
    "--critical",
    "--help"
  ];

  const unknownFlag = args.find(
    (arg) =>
      arg.startsWith("-") &&
      !supportedFlags.includes(arg)
  );

  if (unknownFlag) {
    throw new Error(
      `Argumento desconocido: ${unknownFlag}`
    );
  }

  if (args.includes("--help")) {
    printHelp();
    return;
  }

  const scenarios = await loadScenarios();

  const jsonMode = args.includes("--json");

  const criticalMode = args.includes("--critical");

  const positionalArgs = args.filter(
    (arg) => !arg.startsWith("-")
  );

  if (positionalArgs.length > 1) {
    throw new Error(
      "Solamente se permite seleccionar un escenario."
    );
  }

  const selectedId = positionalArgs[0];

  if (criticalMode && selectedId) {
    throw new Error(
      "El modo crítico no puede combinarse " +
      "con otro escenario."
    );
  }

  // Sin argumentos: resumen de todos.
  if (!selectedId && !criticalMode) {
    if (jsonMode) {
      throw new Error(
        "El modo JSON requiere seleccionar un escenario."
      );
    }

    printSummary(scenarios);

    return;
  }

  // Seleccionar escenario.
  const scenario = criticalMode
    ? createCriticalScenario(scenarios)
    : scenarios.find(
        (item) =>
          item.id === selectedId.toUpperCase()
      );

  if (!scenario) {
    throw new Error(
      `No existe el escenario ${selectedId}.`
    );
  }

  const analysis = analyzeScenario(scenario);

  // Mostrar exclusivamente JSON.
  if (jsonMode) {
    console.log(
      JSON.stringify(analysis, null, 2)
    );

    return;
  }

  // Mostrar análisis detallado.
  printScenario(scenario, analysis);
}

main().catch((error) => {
  console.error(
    "No fue posible ejecutar la demostración:",
    error.message
  );

  process.exitCode = 1;
});