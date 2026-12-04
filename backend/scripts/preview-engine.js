import { readFile } from "node:fs/promises";

import {
  analyzeMeasurements,
  OverallStatus,
  DataStatus
} from "../src/intelligence/engine.js";

import {
  getPlantConfig
} from "../src/config/plant.config.js";

import {
  evaluateStationCompatibility
} from "../src/intelligence/compatibility.js";

// =============================================
// CONFIGURACIÓN
// =============================================

const SCENARIOS_FILE = new URL(
  "../../database/mock/scenarios.json",
  import.meta.url
);

const SOIL_MAX_AGE_SECONDS = 600;
const WEATHER_MAX_AGE_SECONDS = 600;
const MAX_STATION_TIME_SKEW_SECONDS = 300;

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

function analyzeScenario(
  scenario,
  maxStationTimeSkewSeconds =
    MAX_STATION_TIME_SKEW_SECONDS
) {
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
    weatherMaxAgeSeconds: WEATHER_MAX_AGE_SECONDS,
    maxStationTimeSkewSeconds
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
// ESCENARIO COMPLEJO ADICIONAL
// =============================================

function createComplexScenario(scenarios) {
  const base = scenarios.find(
    (scenario) => scenario.id === "MOCK-01"
  );

  if (!base) {
    throw new Error(
      "No se encontró el escenario base MOCK-01."
    );
  }

  const scenario = structuredClone(base);

  scenario.id = "DEMO-COMPLEX";

  scenario.name =
    "Múltiples condiciones agronómicas simultáneas";

  scenario.description =
    "Escenario adicional de demostración que " +
    "combina humedad crítica del suelo, pH elevado, " +
    "conductividad eléctrica elevada, nitrógeno bajo, " +
    "temperatura ambiental elevada, viento elevado " +
    "y humedad ambiental baja.";

  Object.assign(
    scenario.soil.measurements,
    {
      soilMoisture: 10,
      ph: 8.5,
      electricalConductivity: 3,
      nitrogen: 20
    }
  );

  Object.assign(
    scenario.soil.quality,
    {
      soilMoisture: "valid",
      ph: "valid",
      electricalConductivity: "valid",
      nitrogen: "valid"
    }
  );

  Object.assign(
    scenario.weather.measurements,
    {
      airTemperature: 32,
      windSpeed: 35,
      airHumidity: 25
    }
  );

  Object.assign(
    scenario.weather.quality,
    {
      airTemperature: "valid",
      windSpeed: "valid",
      airHumidity: "valid"
    }
  );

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

function printSummary(
  scenarios,
  maxStationTimeSkewSeconds =
    MAX_STATION_TIME_SKEW_SECONDS
) {
  printHeader();
console.log(
  "Desfase máximo entre estaciones:",
  `${maxStationTimeSkewSeconds} segundos`
);
  const analyses = scenarios.map(
  (scenario) => ({
    scenario,

    analysis: analyzeScenario(
      scenario,
      maxStationTimeSkewSeconds
    )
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

      combinedAlerts: analysis.alerts.filter(
      (alert) => alert.category === "combined"
    ).length,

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
    "combinedAlerts",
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

// =============================================
// COMPATIBILIDAD ENTRE ESTACIONES
// =============================================

function printCompatibility(
  scenario,
  maxStationTimeSkewSeconds
) {
  const plantConfig = {
    ...getPlantConfig("mock"),
    referenceMode: scenario.referenceMode
  };

  const compatibility =
    evaluateStationCompatibility({
      soil: scenario.soil,
      weather: scenario.weather,
      evaluatedAt: scenario.evaluatedAt,
      plantConfig,

      soilMaxAgeSeconds:
        SOIL_MAX_AGE_SECONDS,

      weatherMaxAgeSeconds:
        WEATHER_MAX_AGE_SECONDS,

      maxStationTimeSkewSeconds
    });

  console.log(
    "\nCOMPATIBILIDAD ENTRE ESTACIONES"
  );

  console.table([
    {
      condition: "Registros de suelo disponibles",
      result: compatibility.soilAvailable
    },
    {
      condition: "Registros meteorológicos disponibles",
      result: compatibility.weatherAvailable
    },
    {
      condition: "Mediciones de suelo vigentes",
      result: compatibility.soilFresh
    },
    {
      condition: "Mediciones meteorológicas vigentes",
      result: compatibility.weatherFresh
    },
    {
      condition: "Compatibilidad espacial",
      result: compatibility.spatiallyCompatible
    },
    {
      condition: "Compatibilidad temporal",
      result: compatibility.temporallyCompatible
    },
    {
      condition: "Compatibilidad de fuentes",
      result: compatibility.sourcesCompatible
    }
  ]);

  console.log(
    "Desfase temporal:",
    compatibility.timeSkewSeconds === null
      ? "No disponible"
      : `${compatibility.timeSkewSeconds} segundos`
  );

  console.log(
    "Desfase máximo permitido:",
    `${compatibility.maxTimeSkewSeconds} segundos`
  );

  console.log(
    "Inferencias entre estaciones:",
    compatibility.canCombine
      ? "Permitidas"
      : "Bloqueadas"
  );

  if (compatibility.reasons.length > 0) {
    console.log("Motivos:");

    for (const reason of compatibility.reasons) {
      console.log(`- ${reason}`);
    }
  }

  console.log(
    "Las reglas de una misma estación se evalúan " +
    "independientemente cuando sus condiciones " +
    "particulares lo permiten."
  );
}

function printScenario(
  scenario,
  analysis,
  maxStationTimeSkewSeconds =
    MAX_STATION_TIME_SKEW_SECONDS
) {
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

  printCompatibility(
  scenario,
  maxStationTimeSkewSeconds
);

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

  const categoryCounts = {
  soil: 0,
  weather: 0,
  station: 0,
  combined: 0
};

for (const alert of analysis.alerts) {
  categoryCounts[alert.category]++;
}

console.table(categoryCounts);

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

    if (
  recommendation.description.includes("Precaución:")
) {
  console.log(
    "Incluye una precaución contextual."
  );
}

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
  `Alertas combinadas: ${
    analysis.alerts.filter(
      (alert) => alert.category === "combined"
    ).length
  }`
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

  node backend/scripts/preview-engine.js MOCK-11

  node backend/scripts/preview-engine.js MOCK-11 --max-skew=480

  node backend/scripts/preview-engine.js --critical

  node backend/scripts/preview-engine.js --critical --json

  node backend/scripts/preview-engine.js --complex

  node backend/scripts/preview-engine.js --complex --json

  node backend/scripts/preview-engine.js --help

Opciones:

  --critical
    Genera un escenario crítico individual.

  --complex
    Genera un escenario con múltiples inferencias
    y recomendaciones consolidadas.

  --max-skew=N
    Establece el desfase máximo permitido entre
    estaciones, expresado en segundos.

    Valor predeterminado: 300.

  --json
    Muestra exclusivamente el objeto AnalysisResult.

  --help
    Muestra las instrucciones de ejecución.
`);
}

// =============================================
// VALIDACIÓN DEL DESFASE CONFIGURABLE
// =============================================

function parseMaxTimeSkew(args) {
  const options = args.filter(
    (arg) => arg.startsWith("--max-skew=")
  );

  if (options.length === 0) {
    return MAX_STATION_TIME_SKEW_SECONDS;
  }

  if (options.length > 1) {
    throw new Error(
      "Solamente se permite especificar un desfase máximo."
    );
  }

  const rawValue = options[0].slice(
    "--max-skew=".length
  );

  if (!/^\d+$/.test(rawValue)) {
    throw new Error(
      "El desfase máximo debe ser un número entero no negativo."
    );
  }

  const value = Number(rawValue);

  if (
    !Number.isSafeInteger(value) ||
    value < 0
  ) {
    throw new Error(
      "El desfase máximo no es válido."
    );
  }

  return value;
}

// =============================================
// FUNCIÓN PRINCIPAL
// =============================================

// =============================================
// FUNCIÓN PRINCIPAL
// =============================================

async function main() {
  const args = process.argv.slice(2);

  const supportedFlags = [
    "--json",
    "--critical",
    "--complex",
    "--help"
  ];

  const unknownFlag = args.find(
    (arg) =>
      arg.startsWith("-") &&
      !supportedFlags.includes(arg) &&
      !arg.startsWith("--max-skew=")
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

  const maxStationTimeSkewSeconds =
    parseMaxTimeSkew(args);

  const scenarios = await loadScenarios();

  const jsonMode = args.includes("--json");

  const criticalMode = args.includes("--critical");

  const complexMode = args.includes("--complex");

  const positionalArgs = args.filter(
    (arg) => !arg.startsWith("-")
  );

  if (positionalArgs.length > 1) {
    throw new Error(
      "Solamente se permite seleccionar un escenario."
    );
  }

  const selectedId = positionalArgs[0];

  // No permitir dos escenarios adicionales
  // simultáneamente.
  if (criticalMode && complexMode) {
    throw new Error(
      "Los modos crítico y complejo no pueden combinarse."
    );
  }

  // No permitir un escenario original junto
  // con un escenario adicional.
  if (
    selectedId &&
    (criticalMode || complexMode)
  ) {
    throw new Error(
      "Los escenarios adicionales no pueden " +
      "combinarse con otro escenario."
    );
  }

  // Sin escenario seleccionado:
  // mostrar resumen de los doce originales.
  if (
    !selectedId &&
    !criticalMode &&
    !complexMode
  ) {
    if (jsonMode) {
      throw new Error(
        "El modo JSON requiere seleccionar un escenario."
      );
    }

    printSummary(
      scenarios,
      maxStationTimeSkewSeconds
    );

    return;
  }

  // Seleccionar el escenario solicitado.
  let scenario;

  if (criticalMode) {
    scenario = createCriticalScenario(
      scenarios
    );

  } else if (complexMode) {
    scenario = createComplexScenario(
      scenarios
    );

  } else {
    scenario = scenarios.find(
      (item) =>
        item.id === selectedId.toUpperCase()
    );
  }

  if (!scenario) {
    throw new Error(
      `No existe el escenario ${selectedId}.`
    );
  }

  // Ejecutar el motor de inferencia.
  const analysis = analyzeScenario(
    scenario,
    maxStationTimeSkewSeconds
  );

  // En modo JSON no mostrar textos adicionales.
  if (jsonMode) {
    console.log(
      JSON.stringify(analysis, null, 2)
    );

    return;
  }

  // Mostrar análisis detallado.
  printScenario(
    scenario,
    analysis,
    maxStationTimeSkewSeconds
  );
}

main().catch((error) => {
  console.error(
    "No fue posible ejecutar la demostración:",
    error.message
  );

  process.exitCode = 1;
});