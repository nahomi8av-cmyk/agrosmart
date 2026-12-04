import { readFile } from "node:fs/promises";

import {
  createInterface
} from "node:readline";

import {
  analyzeMeasurements
} from "../src/intelligence/engine.js";

import {
  getPlantConfig
} from "../src/config/plant.config.js";

import {
  resolveContextRequirements
} from "../src/intelligence/chat/context-requirements.js";

import {
  buildChatContext
} from "../src/intelligence/chat/context.builder.js";

import {
  buildChatPrompt
} from "../src/intelligence/chat/prompt.builder.js";

import {
  createGeminiProvider,
  GeminiProviderError
} from "../src/intelligence/chat/providers/gemini.provider.js";

import {
  ResponseValidationError
} from "../src/intelligence/chat/response.validator.js";

import {
  generateChatResponse
} from "../src/intelligence/chat/response.generator.js";

// =============================================
// CONFIGURACIÓN
// =============================================

const DEFAULT_SCENARIO = "MOCK-04";

const MAX_HISTORY_LENGTH = 10;

const SCENARIOS_URL = new URL(
  "../../database/mock/scenarios.json",
  import.meta.url
);

const STOP_CONVERSATION_CODES = new Set([
  "AI_DISABLED",
  "AI_NOT_CONFIGURED",
  "AI_AUTH_ERROR",
  "AI_MODEL_NOT_FOUND",
  "AI_RATE_LIMIT",
  "AI_TIMEOUT",
  "AI_UNAVAILABLE"
]);

// =============================================
// AYUDA
// =============================================

function printHelp() {
  console.log(`
AGROSMART - DEMOSTRACION DE AGROBOT

Uso:
  node backend/scripts/preview-gemini.js [opciones]

Opciones:

  --help
    Mostrar esta ayuda.

  --list
    Mostrar los escenarios disponibles.

  --scenario=MOCK-04
    Seleccionar un escenario original.
    Predeterminado: MOCK-04.

  --message="Pregunta"
    Realizar una consulta individual.

  --interactive
    Iniciar una conversacion con AgroBot.

  --simulate
    Utilizar un cliente simulado.
    No realiza consultas externas.

  --context
    Mostrar el contexto sin consultar Gemini.

  --json
    Mostrar el resultado como JSON.

  --complex
    Utilizar el escenario DEMO-COMPLEX.

  --history-demo
    Incorporar un historial sintetico de prueba
    de humedad del suelo para el periodo de 7 dias.

Ejemplos:

  node backend/scripts/preview-gemini.js --list

  node backend/scripts/preview-gemini.js --message="Hola AgroBot"

  node backend/scripts/preview-gemini.js --scenario=MOCK-08 --message="Como esta mi planta?"

  node backend/scripts/preview-gemini.js --simulate --interactive

  node backend/scripts/preview-gemini.js --complex --context --message="Que recomendaciones tienes?"

Comandos del modo interactivo:

  /help    Mostrar comandos disponibles.
  /status  Mostrar informacion de la sesion.
  /reset   Limpiar el historial conversacional.
  /exit    Finalizar la conversacion.
`.trim());
}

// =============================================
// PROCESAMIENTO DE ARGUMENTOS
// =============================================

function parseArguments(args) {
  const options = {
    scenario: DEFAULT_SCENARIO,

    message: null,

    interactive: false,

    simulate: false,

    context: false,

    json: false,

    complex: false,

    historyDemo: false,

    list: false,

    help: false
  };

  const seen = new Set();

  const booleanFlags = {
    "--interactive": "interactive",
    "--simulate": "simulate",
    "--context": "context",
    "--json": "json",
    "--complex": "complex",
    "--history-demo": "historyDemo",
    "--list": "list",
    "--help": "help"
  };

  for (const argument of args) {
    if (Object.hasOwn(booleanFlags, argument)) {
      if (seen.has(argument)) {
        throw new Error(
          "No se permiten argumentos duplicados."
        );
      }

      seen.add(argument);

      options[booleanFlags[argument]] = true;

      continue;
    }

    if (argument.startsWith("--scenario=")) {
      if (seen.has("--scenario")) {
        throw new Error(
          "El escenario no puede especificarse dos veces."
        );
      }

      seen.add("--scenario");

      options.scenario = argument
        .slice("--scenario=".length)
        .trim()
        .toUpperCase();

      if (!options.scenario) {
        throw new Error(
          "El identificador del escenario es obligatorio."
        );
      }

      continue;
    }

    if (argument.startsWith("--message=")) {
      if (seen.has("--message")) {
        throw new Error(
          "La pregunta no puede especificarse dos veces."
        );
      }

      seen.add("--message");

      options.message = argument
        .slice("--message=".length)
        .trim();

      if (
        !options.message ||
        options.message.length > 1000
      ) {
        throw new Error(
          "La pregunta debe contener entre 1 y 1000 caracteres."
        );
      }

      continue;
    }

    throw new Error(
      "Se proporciono un argumento desconocido."
    );
  }

  // La ayuda y el listado son operaciones
  // independientes de la generacion de respuestas.

  if (options.help || options.list) {
    if (args.length !== 1) {
      throw new Error(
        "La ayuda y el listado deben ejecutarse individualmente."
      );
    }

    return options;
  }

  if (
    options.complex &&
    seen.has("--scenario")
  ) {
    throw new Error(
      "No combines --complex con --scenario."
    );
  }

  if (
    options.interactive &&
    options.message !== null
  ) {
    throw new Error(
      "No combines --interactive con --message."
    );
  }

  if (
    options.interactive &&
    options.json
  ) {
    throw new Error(
      "El modo JSON requiere una consulta individual."
    );
  }

  if (
    options.interactive &&
    options.context
  ) {
    throw new Error(
      "La inspeccion de contexto requiere una consulta individual."
    );
  }

  if (
    options.simulate &&
    options.context
  ) {
    throw new Error(
      "La inspeccion de contexto no necesita proveedor."
    );
  }

  if (
    !options.interactive &&
    options.message === null
  ) {
    throw new Error(
      "Proporciona --message o utiliza --interactive."
    );
  }

  return options;
}

// =============================================
// CARGAR ESCENARIOS
// =============================================

async function loadScenarios() {
  const content = await readFile(
    SCENARIOS_URL,
    "utf8"
  );

  const scenarios = JSON.parse(content);

  if (!Array.isArray(scenarios)) {
    throw new Error(
      "Los escenarios de demostracion no son validos."
    );
  }

  return scenarios;
}

// =============================================
// ESCENARIO COMPLEJO
// =============================================

function createComplexScenario(scenarios) {
  const original = scenarios.find(
    (item) => item.id === "MOCK-01"
  );

  if (!original) {
    throw new Error(
      "No se encontro el escenario base MOCK-01."
    );
  }

  const scenario = structuredClone(original);

  scenario.id = "DEMO-COMPLEX";

  scenario.name =
    "Condiciones criticas y combinadas";

  scenario.description =
    "Escenario sintetico de condiciones simultaneas.";

  Object.assign(scenario.soil.measurements, {
    soilMoisture: 10,
    ph: 8.5,
    electricalConductivity: 3,
    nitrogen: 20
  });

  Object.assign(scenario.weather.measurements, {
    airTemperature: 32,
    windSpeed: 35,
    airHumidity: 25
  });

  return scenario;
}

function selectScenario(scenarios, options) {
  if (options.complex) {
    return createComplexScenario(scenarios);
  }

  const scenario = scenarios.find(
    (item) => item.id === options.scenario
  );

  if (!scenario) {
    throw new Error(
      "El escenario solicitado no existe."
    );
  }

  return structuredClone(scenario);
}

function printScenarios(scenarios) {
  console.table([
    ...scenarios.map((scenario) => ({
      id: scenario.id,

      name: scenario.name,

      referenceMode: scenario.referenceMode
    })),

    {
      id: "DEMO-COMPLEX",

      name: "Condiciones criticas y combinadas",

      referenceMode: "demo"
    }
  ]);
}

// =============================================
// HISTORIAL SINTÉTICO DE DEMOSTRACIÓN
// =============================================

function createDemoHistory(requirements) {
  if (
    !requirements.includeHistory ||

    requirements.historyPeriod !== "7d" ||

    !requirements.stationTypes.includes("soil") ||

    (
      requirements.variables.length > 0 &&
      !requirements.variables.includes("soilMoisture")
    )
  ) {
    return {};
  }

  const evaluatedAt = requirements.evaluatedAt;

  const endTime = Date.parse(evaluatedAt);

  const records = Array.from(
    { length: 20 },

    (_, index) => ({
      id: `preview-history-${index + 1}`,

      stationId: "soil-01",

      stationType: "soil",

      source: "mock",

      measuredAt: new Date(
        endTime -
        (20 - index) * 300000
      ).toISOString(),

      measurements: {
        soilMoisture: 20 + index
      },

      units: {
        soilMoisture: "%"
      },

      quality: {
        soilMoisture: "valid"
      }
    })
  );

  return {
    soil: {
      data: {
        stationType: "soil",

        records,

        statistics: [
          {
            variable: "soilMoisture",

            unit: "%",

            min: 20,

            max: 39,

            average: 29.5,

            validCount: 20,

            discardedCount: 0
          }
        ]
      },

      meta: {
        source: "mock",

        period: "7d",

        from: new Date(
          endTime - 7 * 24 * 60 * 60 * 1000
        ).toISOString(),

        to: evaluatedAt,

        returnedCount: records.length,

        truncated: true,

        statisticsScope: "returned_records"
      }
    }
  };
}

// =============================================
// CONSTRUIR CONTEXTO DE DEMOSTRACIÓN
// =============================================

function prepareContext({
  message,
  history = [],
  scenario,
  options
}) {
  const requirements = resolveContextRequirements({
    message,
    history,

    evaluatedAt: scenario.evaluatedAt
  });

  const analysis = requirements.includeAnalysis

    ? analyzeMeasurements({
        soil: scenario.soil,

        weather: scenario.weather,

        evaluatedAt: scenario.evaluatedAt,

        plantConfig: {
          ...getPlantConfig("mock"),

          referenceMode: scenario.referenceMode
        }
      })

    : null;

  const historyByStation = options.historyDemo
    ? createDemoHistory(requirements)
    : {};

  const context = buildChatContext({
    requirements,

    source: "mock",

    analysis,

    historyByStation
  });

  return {
    requirements,
    context
  };
}

// =============================================
// CLIENTE SIMULADO
// =============================================

// Este cliente solamente permite verificar
// el flujo tecnico de generacion y validacion.
//
// No utiliza inteligencia artificial generativa
// ni constituye el futuro mecanismo de fallback.

function createSimulatedClient() {
  return {
    models: {
      async generateContent(request) {
        const payload = JSON.parse(
          request.contents
        );

        const context = payload.context;

        const parts = [
          "[Respuesta de prueba local; no generada por Gemini.]"
        ];

        if (context.analysis) {
          parts.push(
            `Estado del sistema experto: ${context.analysis.overallStatus}.`,

            `Disponibilidad: ${context.analysis.dataStatus}.`
          );
        }

        for (const measurement of context.measurements) {
          if (
            ["normal", "warning", "critical", "no_reference"]
              .includes(measurement.status) &&

            Number.isFinite(measurement.value)
          ) {
            parts.push(
              `${measurement.label}: ${measurement.value}` +
              `${measurement.unit ? " " + measurement.unit : ""}.`
            );
          }
        }

        for (const alert of context.alerts) {
          parts.push(
            `Alerta: ${alert.title}.`
          );
        }

        for (const recommendation of context.recommendations) {
          parts.push(recommendation.title + ".");
        }

        for (const station of Object.values(
          context.historical?.stations ?? {}
        )) {
          for (const statistic of station.statistics) {
            if (
              statistic.validCount > 0 &&
              Number.isFinite(statistic.average)
            ) {
              parts.push(
                `Promedio de ${statistic.label}: ` +
                `${statistic.average}` +
                `${statistic.unit ? " " + statistic.unit : ""}.`
              );
            }
          }
        }

        // Mostrar las limitaciones sin repetir
        // individualmente todas las variables.

        const limitationCodes = new Set(
          context.limitations.map(
            (item) => item.code
          )
        );

        parts.push(
          `Limitaciones: ${[...limitationCodes].join(", ")}.`
        );

        const answer = parts.join("\n");

        return {
          text: JSON.stringify({
            answer: answer.length <= 2000
              ? answer
              : "[Respuesta de prueba local.] " +
                "El contexto fue recibido correctamente.",

            relatedAlertIds: context.alerts.map(
              (item) => item.id
            ),

            relatedRecommendationIds:
              context.recommendations.map(
                (item) => item.id
              )
          }),

          candidates: [
            {
              finishReason: "STOP"
            }
          ]
        };
      }
    }
  };
}

// =============================================
// CREAR PROVEEDOR
// =============================================

async function createProvider(options) {
  if (options.simulate) {
    return createGeminiProvider({
      enabled: true,

      apiKey: "local-test-key",

      model: "simulated-test-model",

      clientFactory: createSimulatedClient
    });
  }

  // Cargar las variables privadas solamente
  // cuando se requiere una consulta real.

  const { env } = await import(
    "../src/config/env.js"
  );

  return createGeminiProvider({
    enabled: env.ai.enabled &&
      env.ai.provider === "gemini",

    apiKey: env.ai.apiKey,

    model: env.ai.model
  });
}

// =============================================
// INFORMACIÓN DE LA CONSULTA
// =============================================

function buildQuerySummary({
  scenario,
  requirements,
  context,
  options
}) {
  return {
    scenario: scenario.id,

    mode: options.context
      ? "context"
      : options.simulate
        ? "simulated"
        : "gemini",

    source: context.source,

    evaluatedAt: context.evaluatedAt,

    intents: [...requirements.intents],

    variables: [...requirements.variables],

    stationTypes: [...requirements.stationTypes],

    overallStatus:
      context.analysis?.overallStatus ?? null,

    dataStatus:
      context.analysis?.dataStatus ?? null,

    referenceMode:
      context.analysis?.referenceMode ?? null,

    measurements: context.measurements.length,

    alerts: context.alerts.length,

    recommendations: context.recommendations.length,

    historyPeriod: requirements.historyPeriod,

    usedConversationHistory:
      requirements.usedConversationHistory,

    limitations: [
      ...new Set(
        context.limitations.map(
          (item) => item.code
        )
      )
    ]
  };
}

// =============================================
// EJECUTAR UNA CONSULTA
// =============================================

async function executeQuery({
  message,
  history = [],
  scenario,
  provider,
  options
}) {
  const { requirements, context } = prepareContext({
    message,
    history,
    scenario,
    options
  });

  const summary = buildQuerySummary({
    scenario,
    requirements,
    context,
    options
  });

  // Inspeccionar el contexto sin inicializar
  // ni consultar el proveedor.

  if (options.context) {
    const prompt = buildChatPrompt({
      message,
      history,
      context
    });

    return {
      message,

      summary,

      requirements,

      context,

      promptSize: {
        systemInstruction:
          prompt.systemInstruction.length,

        contents:
          prompt.contents.length
      }
    };
  }

  const startedAt = performance.now();

  const response = await generateChatResponse({
    message,
    history,
    context,
    provider
  });

  return {
    message,

    summary,

    response,

    relatedAlerts: context.alerts.filter(
      (item) =>
        response.relatedAlertIds.includes(item.id)
    ).map((item) => ({
      id: item.id,

      severity: item.severity,

      title: item.title
    })),

    relatedRecommendations:
      context.recommendations.filter(
        (item) =>
          response.relatedRecommendationIds.includes(
            item.id
          )
      ).map((item) => ({
        id: item.id,

        priority: item.priority,

        title: item.title,

        description: item.description
      })),

    durationMs: Math.round(
      performance.now() - startedAt
    )
  };
}

// =============================================
// MOSTRAR RESULTADOS
// =============================================

function printResult(result, options) {
  if (options.json) {
    console.log(
      JSON.stringify(result, null, 2)
    );

    return;
  }

  console.log("\n======================================");
  console.log("AGROBOT");
  console.log("======================================");

  console.log(
    "Escenario:",
    result.summary.scenario
  );

  console.log(
    "Modo:",
    result.summary.mode
  );

  console.log(
    "Fuente:",
    result.summary.source
  );

  console.log(
    "Pregunta:",
    result.message
  );

  console.log(
    "Intenciones:",
    result.summary.intents.join(", ")
  );

  console.log(
    "Variables:",
    result.summary.variables.join(", ") || "-"
  );

  console.log(
    "Historial conversacional utilizado:",
    result.summary.usedConversationHistory
      ? "Si"
      : "No"
  );

  console.table({
    overallStatus: result.summary.overallStatus,

    dataStatus: result.summary.dataStatus,

    referenceMode: result.summary.referenceMode,

    measurements: result.summary.measurements,

    alerts: result.summary.alerts,

    recommendations: result.summary.recommendations,

    historyPeriod: result.summary.historyPeriod
  });

  console.log(
    "Limitaciones:",
    result.summary.limitations.join(", ") || "-"
  );

  if (options.context) {
    console.log("\nCONTEXTO INTELIGENTE:");

    console.log(
      JSON.stringify(result.context, null, 2)
    );

    console.log("\nTAMANO DEL PROMPT:");

    console.table(result.promptSize);

    console.log(
      "Inspeccion completada sin consultar Gemini."
    );

    return;
  }

  console.log("\nRESPUESTA:");

  console.log(result.response.answer);

  if (result.relatedAlerts.length > 0) {
    console.log("\nALERTAS RELACIONADAS:");

    console.table(result.relatedAlerts);
  }

  if (result.relatedRecommendations.length > 0) {
    console.log("\nRECOMENDACIONES RELACIONADAS:");

    for (const item of result.relatedRecommendations) {
      console.log(
        `- ${item.title} [${item.priority}]`
      );

      console.log(
        `  ${item.id}`
      );

      console.log(
        `  ${item.description}`
      );
    }
  }

  console.log(
    "\nProveedor:",
    result.response.provider
  );

  console.log(
    "Modelo:",
    result.response.model
  );

  console.log(
    "Tiempo de respuesta:",
    result.durationMs,
    "ms"
  );

  console.log("Resultado: OK");
}

// =============================================
// MANEJO CONTROLADO DE ERRORES
// =============================================

function printError(error) {
  if (
    error instanceof GeminiProviderError ||
    error instanceof ResponseValidationError
  ) {
    console.error(
      JSON.stringify({
        name: error.name,

        code: error.code,

        message: error.message,

        status: error.status ?? null,

        retryable: error.retryable ?? false
      }, null, 2)
    );

    return;
  }

  // No imprimir mensajes, stack traces ni
  // objetos externos que puedan contener secretos.

  console.error(
    "No fue posible completar la demostracion. " +
    "Verifica los argumentos y la configuracion."
  );
}

// =============================================
// MODO INTERACTIVO
// =============================================

function printInteractiveHelp() {
  console.log(`
Comandos disponibles:

  /help    Mostrar esta ayuda.
  /status  Mostrar informacion de la sesion.
  /reset   Limpiar el historial conversacional.
  /exit    Finalizar la conversacion.

Escribe cualquier otra pregunta para consultar AgroBot.
`.trim());
}

async function runInteractive({
  scenario,
  provider,
  options
}) {
  let history = [];

  const terminal = createInterface({
    input: process.stdin,

    output: process.stdout,

    terminal: Boolean(process.stdin.isTTY)
  });

  terminal.setPrompt("Tu: ");

  console.log("\n======================================");
  console.log("AGROSMART - AGROBOT");
  console.log("======================================");

  console.log("Escenario:", scenario.id);

  console.log(
    "Modo:",
    options.simulate
      ? "PROVEEDOR SIMULADO"
      : "GEMINI REAL"
  );

  console.log(
    "Escribe /help para consultar los comandos."
  );

  try {
    terminal.prompt();

    for await (const line of terminal) {
      const message = line.trim();

      if (!message) {
        terminal.prompt();
        continue;
      }

      if (
  ["/exit", "exit", "/salir", "salir"].includes(
    message.toLowerCase()
  )
) {
  break;
}

      if (message === "/help") {
        printInteractiveHelp();

        terminal.prompt();

        continue;
      }

      if (message === "/reset") {
        history = [];

        console.log(
          "Historial conversacional limpiado."
        );

        terminal.prompt();

        continue;
      }

      if (message === "/status") {
        console.table({
          scenario: scenario.id,

          mode: options.simulate
            ? "simulated"
            : "gemini",

          historyMessages: history.length,

          historyDemo: options.historyDemo
        });

        terminal.prompt();

        continue;
      }

      if (message.length > 1000) {
        console.log(
          "La pregunta no debe superar 1000 caracteres."
        );

        terminal.prompt();

        continue;
      }

      try {
        const result = await executeQuery({
          message,
          history,
          scenario,
          provider,
          options
        });

        printResult(result, options);

        // Conservar solamente conversaciones
        // que obtuvieron respuestas validadas.

        history = [
          ...history,

          {
            role: "user",

            content: message
          },

          {
            role: "assistant",

            content: result.response.answer
          }
        ].slice(-MAX_HISTORY_LENGTH);

      } catch (error) {
        printError(error);

        if (
          STOP_CONVERSATION_CODES.has(error.code)
        ) {
          console.log(
            "La sesion finalizo por un problema del proveedor."
          );

          process.exitCode = 1;

          break;
        }

        // No guardar consultas fallidas
        // dentro del historial conversacional.
      }

      terminal.prompt();
    }

  } finally {
    terminal.close();
  }

  console.log("\nSesion de AgroBot finalizada.");
}

// =============================================
// FUNCIÓN PRINCIPAL
// =============================================

async function main() {
  const options = parseArguments(
    process.argv.slice(2)
  );

  if (options.help) {
    printHelp();

    return;
  }

  const scenarios = await loadScenarios();

  if (options.list) {
    printScenarios(scenarios);

    return;
  }

  const scenario = selectScenario(
    scenarios,
    options
  );

  const provider = options.context
    ? null
    : await createProvider(options);

  if (options.interactive) {
    await runInteractive({
      scenario,
      provider,
      options
    });

    return;
  }

  const result = await executeQuery({
    message: options.message,

    scenario,

    provider,

    options
  });

  printResult(result, options);
}

main().catch((error) => {
  printError(error);

  process.exitCode = 1;
});