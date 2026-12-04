import {
  stationVariables
} from "../classifier.js";

// =============================================
// INTENCIONES RECONOCIDAS
// =============================================

export const ChatIntent = Object.freeze({
  GREETING: "greeting",

  GENERAL_STATUS: "general_status",

  CURRENT_MEASUREMENT: "current_measurement",

  ALERTS: "alerts",

  RECOMMENDATIONS: "recommendations",

  HISTORICAL: "historical",

  CONCEPTUAL: "conceptual",

  CAPABILITIES: "capabilities",

  UNKNOWN: "unknown"
});

// =============================================
// PERIODOS HISTÓRICOS
// =============================================

export const HistoryPeriod = Object.freeze({
  LAST_DAY: "24h",
  LAST_WEEK: "7d",
  LAST_MONTH: "30d"
});

export const PeriodResolution = Object.freeze({
  NONE: "none",
  EXPLICIT: "explicit",
  DEFAULT: "default",
  APPROXIMATE: "approximate",
  UNSUPPORTED: "unsupported"
});

const DEFAULT_HISTORY_PERIOD =
  HistoryPeriod.LAST_WEEK;

const MAX_MESSAGE_LENGTH = 1000;

const MAX_HISTORY_LENGTH = 10;

const MAX_HISTORY_CONTENT_LENGTH = 2000;

// =============================================
// NORMALIZACIÓN DEL TEXTO
// =============================================

export function normalizeChatText(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// =============================================
// VALIDACIÓN DE ENTRADAS
// =============================================

function validateInput({
  message,
  history,
  evaluatedAt
}) {
  if (
    typeof message !== "string" ||
    message.trim().length === 0 ||
    message.length > MAX_MESSAGE_LENGTH
  ) {
    throw new Error(
      "El mensaje debe contener entre 1 y 1000 caracteres."
    );
  }

  if (
    !Array.isArray(history) ||
    history.length > MAX_HISTORY_LENGTH
  ) {
    throw new Error(
      "El historial conversacional no es válido."
    );
  }

  for (const item of history) {
    if (
      !item ||
      !["user", "assistant"].includes(item.role) ||
      typeof item.content !== "string" ||
      item.content.trim().length === 0 ||
      item.content.length > MAX_HISTORY_CONTENT_LENGTH
    ) {
      throw new Error(
        "El historial contiene mensajes no válidos."
      );
    }
  }

  if (
    typeof evaluatedAt !== "string" ||
    !Number.isFinite(Date.parse(evaluatedAt))
  ) {
    throw new Error(
      "La fecha de evaluación no es válida."
    );
  }
}

// =============================================
// IDENTIFICACIÓN DE VARIABLES
// =============================================

const variablePatterns = Object.freeze({
  soilTemperature:
    /\btemperatura(?: del suelo| de la tierra| del sustrato)\b|\btemperatura edafica\b/,

  soilMoisture:
    /\bhumedad(?: del suelo| de la tierra| del sustrato)\b|\bhumedad edafica\b|\bsuelo seco\b|\btierra seca\b/,

  ph:
    /\b(?:ph|acidez|alcalinidad)\b/,

  electricalConductivity:
    /\b(?:conductividad electrica|conductividad|salinidad|ec)\b/,

  nitrogen:
    /\bnitrogeno\b/,

  phosphorus:
    /\bfosforo\b/,

  potassium:
    /\bpotasio\b/,

  airTemperature:
    /\btemperatura(?: ambiental| del aire| exterior| ambiente)\b|\bcalor\b|\bfrio\b/,

  airHumidity:
    /\bhumedad(?: ambiental| del aire| exterior| ambiente| relativa)\b/,

  windSpeed:
    /\b(?:velocidad del viento|rapidez del viento|viento fuerte)\b/,

  windDirection:
    /\b(?:direccion del viento|orientacion del viento)\b/,

  rainfall:
    /\b(?:lluvia|lluvias|precipitacion|precipitaciones|llovido|llueve)\b/,

  luminosity:
    /\b(?:luminosidad|luz|iluminacion|intensidad luminosa)\b/
});

const allVariables = Object.freeze([
  ...stationVariables.soil,
  ...stationVariables.weather
]);

function orderVariables(variables) {
  return allVariables.filter(
    (variable) => variables.has(variable)
  );
}

export function detectVariables(text) {
  const normalized = normalizeChatText(text);

  const detected = new Set();

  for (const [variable, pattern] of Object.entries(
    variablePatterns
  )) {
    if (pattern.test(normalized)) {
      detected.add(variable);
    }
  }

  // NPK y nutrientes monitoreados.
  if (
    /\b(?:npk|nutrientes|macronutrientes)\b/
      .test(normalized)
  ) {
    detected.add("nitrogen");
    detected.add("phosphorus");
    detected.add("potassium");
  }

  // Temperatura sin estación explícita.
  //
  // Se eliminan primero las expresiones específicas
  // para identificar menciones independientes.

  const genericTemperature = normalized
    .replace(
      /\btemperatura(?: del suelo| de la tierra| del sustrato| edafica| ambiental| del aire| exterior| ambiente)\b/g,
      ""
    );

  if (
    /\btemperaturas?\b/.test(genericTemperature)
  ) {
    detected.add("soilTemperature");
    detected.add("airTemperature");
  }

  // Humedad sin estación explícita.
  const genericHumidity = normalized
    .replace(
      /\bhumedad(?: del suelo| de la tierra| del sustrato| edafica| ambiental| del aire| exterior| ambiente| relativa)\b/g,
      ""
    );

  if (
    /\bhumedad\b/.test(genericHumidity)
  ) {
    detected.add("soilMoisture");
    detected.add("airHumidity");
  }

  // Viento sin especificar dirección o velocidad.
  const genericWind = normalized
    .replace(
      /\b(?:direccion|orientacion|velocidad|rapidez) del viento\b/g,
      ""
    )
    .replace(/\bviento fuerte\b/g, "");

  if (
    /\bviento\b/.test(genericWind)
  ) {
    detected.add("windSpeed");
    detected.add("windDirection");
  }

  return orderVariables(detected);
}

// =============================================
// IDENTIFICACIÓN DE PERIODOS
// =============================================

export function detectHistoryPeriod(text) {
  const normalized = normalizeChatText(text);

  const unsupported =
    /\b(?:ayer|hoy|anteayer|anoche|esta manana|esta tarde|este mes|mes pasado|semana pasada|desde|hasta|entre el)\b/
      .test(normalized) ||

    /\b\d{4}\s+\d{1,2}\s+\d{1,2}\b/
      .test(normalized) ||

    /\b\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/
      .test(normalized);

  if (unsupported) {
    return {
      period: null,
      resolution: PeriodResolution.UNSUPPORTED
    };
  }

  const matches = new Set();

  if (
    /\b(?:ultimas? 24 horas|ultimas? veinticuatro horas|ultimo dia|24h)\b/
      .test(normalized)
  ) {
    matches.add(HistoryPeriod.LAST_DAY);
  }

  if (
    /\b(?:ultimos? 7 dias|ultimos? siete dias|ultima semana|7d)\b/
      .test(normalized)
  ) {
    matches.add(HistoryPeriod.LAST_WEEK);
  }

  if (
    /\b(?:ultimos? 30 dias|ultimos? treinta dias|30d)\b/
      .test(normalized)
  ) {
    matches.add(HistoryPeriod.LAST_MONTH);
  }

  // Detectar duraciones numéricas diferentes
  // de las admitidas por el prototipo.

  const durations = [
    ...normalized.matchAll(
      /\b(?:ultimos?|ultimas?|durante|hace)\s+(\d+)\s+(dias?|horas?|semanas?|meses?)\b/g
    )
  ];

  for (const [, rawAmount, unit] of durations) {
    const amount = Number(rawAmount);

    if (amount === 24 && unit.startsWith("hora")) {
      matches.add(HistoryPeriod.LAST_DAY);

    } else if (amount === 7 && unit.startsWith("dia")) {
      matches.add(HistoryPeriod.LAST_WEEK);

    } else if (amount === 30 && unit.startsWith("dia")) {
      matches.add(HistoryPeriod.LAST_MONTH);

    } else {
      return {
        period: null,
        resolution: PeriodResolution.UNSUPPORTED
      };
    }
  }

  let approximate = false;

  if (/\besta semana\b/.test(normalized)) {
    matches.add(HistoryPeriod.LAST_WEEK);
    approximate = true;
  }

  if (/\bultimo mes\b/.test(normalized)) {
    matches.add(HistoryPeriod.LAST_MONTH);
    approximate = true;
  }

  // No seleccionar arbitrariamente un periodo
  // cuando el usuario solicita varios diferentes.
  if (matches.size > 1) {
    return {
      period: null,
      resolution: PeriodResolution.UNSUPPORTED
    };
  }

  if (matches.size === 1) {
    return {
      period: [...matches][0],

      resolution: approximate
        ? PeriodResolution.APPROXIMATE
        : PeriodResolution.EXPLICIT
    };
  }

  return {
    period: null,
    resolution: PeriodResolution.NONE
  };
}

// =============================================
// IDENTIFICACIÓN DE INTENCIONES
// =============================================

function detectIntents(text, variables, period) {
  const intents = new Set();

  const greeting =
    /\b(?:hola|buenos dias|buenas tardes|buenas noches|buen dia|saludos)\b/
      .test(text);

  const capabilities =
    /\b(?:que puedes hacer|quien eres|como funcionas|en que me puedes ayudar|para que sirves|que haces)\b/
      .test(text);

  const conceptual =
    /\b(?:que es|que significa|que mide|para que sirve|como se mide|define|definicion|explica el concepto)\b/
      .test(text);

  const current =
    /\b(?:actualmente|actual|ahora|en este momento|cuanto|cuanta|cuantos|cuantas|cual|cuales|que valor|que nivel|medicion actual|lectura actual)\b/
      .test(text);

  const generalStatus =
    /\b(?:como esta|como se encuentra|estado general|estado de mi planta|resumen|diagnostico|todo bien|esta bien|salud de mi planta)\b/
      .test(text);

  const alerts =
    /\b(?:alerta|alertas|advertencia|advertencias|problema|problemas|riesgo|riesgos|critico|critica|criticas|criticos|necesita atencion|requiere atencion|fuera de rango)\b/
      .test(text);

  const recommendations =
    /\b(?:recomendacion|recomendaciones|recomiendas|recomienda|consejo|consejos|que debo hacer|que puedo hacer|como mejorar|como cuidar|necesito regar|debo regar|regar|riego|fertilizar|fertilizante|fertilizantes|abonar)\b/
      .test(text);

  const historical =
    /\b(?:historial|historico|historica|tendencia|tendencias|evolucion|ha cambiado|han cambiado|ha variado|variacion|promedio|promedios|media|maximo|minimo|maxima|minima|estadisticas|comparar|comparacion|registro historico)\b/
      .test(text) ||

    /\b(?:ayer|anteayer|anoche|ultimas horas|ultimos dias|ultimas semanas|ultimos meses)\b/
      .test(text) ||

    period.resolution !== PeriodResolution.NONE &&
      // "Hoy" o "desde" no implican historial
      // automáticamente en cualquier consulta.
      (
        period.resolution !== PeriodResolution.UNSUPPORTED ||
        /\b(?:ayer|anteayer|anoche|desde|hasta|durante|ultimos|ultimas|semana|mes|promedio|maximo|minimo)\b/
          .test(text)
      );

  // Saludos y capacidades pueden coexistir
  // con otras solicitudes.
  if (greeting) {
    intents.add(ChatIntent.GREETING);
  }

  if (capabilities) {
    intents.add(ChatIntent.CAPABILITIES);
  }

  if (conceptual && !capabilities) {
    intents.add(ChatIntent.CONCEPTUAL);
  }

  if (generalStatus) {
    intents.add(ChatIntent.GENERAL_STATUS);
  }

  if (alerts) {
    intents.add(ChatIntent.ALERTS);
  }

  // Una explicación conceptual sobre el riego
  // no requiere recomendaciones automáticamente.
  if (
    recommendations &&
    (
      !conceptual ||
      /\b(?:mi planta|debo|necesito|me recomiendas|que hago)\b/
        .test(text)
    )
  ) {
    intents.add(ChatIntent.RECOMMENDATIONS);
  }

  if (historical) {
    intents.add(ChatIntent.HISTORICAL);
  }

  // Solicitar mediciones actuales cuando existen
  // variables y no se trata solamente de una
  // consulta conceptual o histórica.
  const historicalOnly =
    historical &&
    !/\b(?:actualmente|actual|ahora|en este momento)\b/
      .test(text);

  if (
    variables.length > 0 &&
    !historicalOnly &&
    (
      !conceptual ||
      current ||
      generalStatus ||
      alerts
    )
  ) {
    intents.add(ChatIntent.CURRENT_MEASUREMENT);
  }

  // Consultas directas a los sensores.
  if (
    !conceptual &&
    !historical &&
    /\b(?:mediciones|sensores|lecturas|datos actuales)\b/
      .test(text)
  ) {
    intents.add(ChatIntent.CURRENT_MEASUREMENT);
  }

  if (intents.size === 0) {
    intents.add(ChatIntent.UNKNOWN);
  }

  return intents;
}

// =============================================
// CONTEXTO CONVERSACIONAL LIMITADO
// =============================================

function isFollowUp(text) {
  return /^(?:y|tambien|entonces|ademas|ahora|pero)\b/
    .test(text) ||

    /\b(?:esa variable|ese valor|esa medicion|la misma variable|ese dato|esa lectura)\b/
      .test(text);
}

function findPreviousUserTopic(history) {
  // No utilizar respuestas anteriores del asistente
  // como fuente de mediciones o hechos confiables.

  for (let index = history.length - 1; index >= 0; index--) {
    const item = history[index];

    if (item.role !== "user") {
      continue;
    }

    const variables = detectVariables(
      item.content
    );

    if (variables.length > 0) {
      return variables;
    }
  }

  return [];
}

// =============================================
// RELACIONAR VARIABLES CON ESTACIONES
// =============================================

function resolveStationTypes(variables, text) {
  const stationTypes = [];

  if (
    variables.some(
      (variable) =>
        stationVariables.soil.includes(variable)
    )
  ) {
    stationTypes.push("soil");
  }

  if (
    variables.some(
      (variable) =>
        stationVariables.weather.includes(variable)
    )
  ) {
    stationTypes.push("weather");
  }

  // Consultas generales a una estación,
  // sin identificar una variable específica.

  if (stationTypes.length === 0) {
    if (
      /\b(?:suelo|tierra|sustrato|estacion de suelo)\b/
        .test(text)
    ) {
      stationTypes.push("soil");
    }

    if (
      /\b(?:meteorologia|meteorologicas?|meteorologicos?|clima|ambiente|estacion meteorologica)\b/
        .test(text)
    ) {
      stationTypes.push("weather");
    }
  }

  return stationTypes;
}

// =============================================
// FUNCIÓN PRINCIPAL
// =============================================

export function resolveContextRequirements({
  message,
  history = [],
  evaluatedAt
}) {
  validateInput({
    message,
    history,
    evaluatedAt
  });

  const text = normalizeChatText(message);

  let variables = detectVariables(text);

  const period = detectHistoryPeriod(message);

  let intents = detectIntents(
    text,
    variables,
    period
  );

  let usedConversationHistory = false;

  // Recuperar el tema de una consulta anterior
  // cuando la pregunta actual es una continuación
  // y no identifica ninguna variable propia.

  if (
    variables.length === 0 &&
    isFollowUp(text) &&
    (
      intents.has(ChatIntent.HISTORICAL) ||
      intents.has(ChatIntent.CURRENT_MEASUREMENT) ||
      intents.has(ChatIntent.UNKNOWN)
    )
  ) {
    const previousVariables =
      findPreviousUserTopic(history);

    if (previousVariables.length > 0) {
      variables = previousVariables;

      usedConversationHistory = true;

      intents = detectIntents(
        text,
        variables,
        period
      );
    }
  }

  const historical =
    intents.has(ChatIntent.HISTORICAL);

  const generalStatus =
    intents.has(ChatIntent.GENERAL_STATUS);

  const alerts =
    intents.has(ChatIntent.ALERTS);

  const recommendations =
    intents.has(ChatIntent.RECOMMENDATIONS);

  const currentMeasurement =
    intents.has(ChatIntent.CURRENT_MEASUREMENT);

  // Una consulta que no reconocemos utilizará
  // un contexto general conservador.
  const unknown =
    intents.has(ChatIntent.UNKNOWN);

  const includeAnalysis =
    generalStatus ||
    alerts ||
    recommendations ||
    currentMeasurement ||
    unknown;

  const includeLatest =
    includeAnalysis;

  const includeAlerts =
    generalStatus ||
    alerts ||
    recommendations ||
    unknown;

  const includeRecommendations =
    generalStatus ||
    recommendations ||
    unknown;

  // Las consultas conceptuales, los saludos
  // y las preguntas de capacidades no requieren
  // datos cuando son las únicas intenciones.

  let historyPeriod = null;

  let periodResolution =
    PeriodResolution.NONE;

  if (historical) {
    if (
      period.resolution ===
      PeriodResolution.NONE
    ) {
      historyPeriod = DEFAULT_HISTORY_PERIOD;

      periodResolution =
        PeriodResolution.DEFAULT;

    } else {
      historyPeriod = period.period;

      periodResolution = period.resolution;
    }
  }

  const includeHistory =
    historical && historyPeriod !== null;

  const includeStatistics = includeHistory;

  let stationTypes = resolveStationTypes(
    variables,
    text
  );

  // El estado general y las recomendaciones
  // pueden depender de reglas entre estaciones.

  if (
    generalStatus ||
    recommendations ||
    alerts ||
    unknown ||
    (
      (includeLatest || includeHistory) &&
      stationTypes.length === 0
    )
  ) {
    stationTypes = ["soil", "weather"];
  }

  return {
    intents: [...intents],

    variables,

    stationTypes,

    includeLatest,

    includeAnalysis,

    includeAlerts,

    includeRecommendations,

    includeHistory,

    includeStatistics,

    historyPeriod,

    periodResolution,

    usedConversationHistory,

    evaluatedAt: new Date(
      evaluatedAt
    ).toISOString()
  };
}