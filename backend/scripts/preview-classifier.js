import { readFile } from "node:fs/promises";

import {
  classifyStation,
  AssessmentStatus
} from "../src/intelligence/classifier.js";

import {
  getPlantConfig
} from "../src/config/plant.config.js";

const SCENARIOS_FILE = new URL(
  "../../database/mock/scenarios.json",
  import.meta.url
);

const MAX_AGE_SECONDS = 600;

// Leer los escenarios de prueba.
async function loadScenarios() {
  const content = await readFile(
    SCENARIOS_FILE,
    "utf8"
  );

  return JSON.parse(content);
}

// Obtener la configuración específica del escenario.
function getScenarioPlantConfig(scenario) {
  return {
    ...getPlantConfig("mock"),
    referenceMode: scenario.referenceMode
  };
}

// Clasificar ambas estaciones.
function classifyScenario(scenario) {
  const plantConfig = getScenarioPlantConfig(
    scenario
  );

  const soilAssessments = classifyStation({
    reading: scenario.soil,
    stationType: "soil",
    evaluatedAt: scenario.evaluatedAt,
    maxAgeSeconds: MAX_AGE_SECONDS,
    plantConfig
  });

  const weatherAssessments = classifyStation({
    reading: scenario.weather,
    stationType: "weather",
    evaluatedAt: scenario.evaluatedAt,
    maxAgeSeconds: MAX_AGE_SECONDS,
    plantConfig
  });

  return [
    ...soilAssessments,
    ...weatherAssessments
  ];
}

// Contabilizar los resultados de clasificación.
function countStatuses(assessments) {
  const counts = Object.fromEntries(
    Object.values(AssessmentStatus).map(
      (status) => [status, 0]
    )
  );

  for (const assessment of assessments) {
    counts[assessment.status]++;
  }

  return counts;
}

// Mostrar el detalle de un escenario.
function printScenario(scenario) {
  const assessments = classifyScenario(scenario);

  console.log("\n========================================");
  console.log(`${scenario.id} - ${scenario.name}`);
  console.log("========================================");

  console.log(scenario.description);

  console.log(
    `Fecha de evaluación: ${scenario.evaluatedAt}`
  );

  console.log(
    `Modo de referencia: ${scenario.referenceMode}`
  );

  console.table(
    assessments.map((assessment) => ({
      station: assessment.stationType,
      variable: assessment.variable,
      value: assessment.value,
      unit: assessment.unit,
      status: assessment.status
    }))
  );

  console.log("\nInterpretaciones:");

  for (const assessment of assessments) {
    console.log(
      `[${assessment.status}] ${assessment.message}`
    );
  }

  console.log("\nResumen:");

  console.table(countStatuses(assessments));
}

// Mostrar un resumen de todos los escenarios.
function printSummary(scenarios) {
  const summary = scenarios.map((scenario) => {
    const assessments = classifyScenario(
      scenario
    );

    return {
      scenario: scenario.id,
      ...countStatuses(assessments)
    };
  });

  console.log("========================================");
  console.log("AgroSmart - Clasificador de mediciones");
  console.log("========================================");
  console.log(
    `Escenarios evaluados: ${scenarios.length}`
  );

  console.log(
    `Variables por escenario: 13`
  );

  console.table(summary);

  const totals = Object.fromEntries(
    Object.values(AssessmentStatus).map(
      (status) => [
        status,
        summary.reduce(
          (total, row) => total + row[status],
          0
        )
      ]
    )
  );

  console.log("\nResultados totales:");

  console.table(totals);

  const totalAssessments = Object.values(
    totals
  ).reduce(
    (total, count) => total + count,
    0
  );

  console.log(
    `Total de evaluaciones: ${totalAssessments}`
  );

  console.log("========================================");
}

async function main() {
  const scenarios = await loadScenarios();

  const selectedId = process.argv[2];

  // Sin argumentos: evaluar todos los escenarios.
  if (!selectedId) {
    printSummary(scenarios);
    return;
  }

  // Con argumento: mostrar un escenario específico.
  const scenario = scenarios.find(
    (item) =>
      item.id === selectedId.toUpperCase()
  );

  if (!scenario) {
    throw new Error(
      `No existe el escenario ${selectedId}.`
    );
  }

  printScenario(scenario);
}

main().catch((error) => {
  console.error(
    "No fue posible evaluar los escenarios:",
    error.message
  );

  process.exitCode = 1;
});