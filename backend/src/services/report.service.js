import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const DAY_MS = 86_400_000;
const HISTORY_LIMIT = 1000;

function isDataSourceError(error) {
  return (
    error instanceof ProviderError &&
    ![
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      PROVIDER_ERROR_CODES.INVALID_QUERY,
      PROVIDER_ERROR_CODES.INVALID_STATION
    ].includes(error.code)
  );
}

// ========================================
// SERVICIO DE REPORTES
// ========================================

export function createReportService({
  dashboardService,
  soilService,
  weatherService
} = {}) {
  if (
    !dashboardService ||
    typeof dashboardService.getDashboard !== "function" ||

    !soilService ||
    typeof soilService.getHistory !== "function" ||

    !weatherService ||
    typeof weatherService.getHistory !== "function"
  ) {
    throw new TypeError(
      "Las dependencias del servicio de reportes no son válidas."
    );
  }

  const source = dashboardService.source;

  if (
    !["mock", "supabase"].includes(source) ||
    soilService.source !== source ||
    weatherService.source !== source
  ) {
    throw new TypeError(
      "Las fuentes de datos del reporte no coinciden."
    );
  }

  // ========================================
  // RECUPERAR ESTADÍSTICAS
  // ========================================

  async function getHistoricalStatistics(
    service,
    stationType,
    period
  ) {
    try {
      const result = await service.getHistory({
        period: "custom",
        from: period.from,
        to: period.to,
        limit: HISTORY_LIMIT
      });

      // Verificar la correspondencia del historial.
      if (
        result.data.stationType !== stationType ||
        result.meta.source !== source ||
        result.meta.from !== period.from ||
        result.meta.to !== period.to ||
        result.meta.statisticsScope !== "returned_records" ||
        typeof result.meta.truncated !== "boolean" ||
        !Array.isArray(result.data.statistics)
      ) {
        throw new TypeError(
          "El historial no corresponde al periodo del reporte."
        );
      }

      return {
        status: result.meta.returnedCount > 0
          ? "available"
          : "unavailable",

        statistics: result.data.statistics,
        truncated: result.meta.truncated,
        returnedCount: result.meta.returnedCount
      };
    } catch (error) {
      if (!isDataSourceError(error)) {
        throw error;
      }

      // Conservar la información de la otra estación.
      return {
        status: "error",
        statistics: [],
        truncated: false,
        returnedCount: 0
      };
    }
  }

  // ========================================
  // GENERAR REPORTE DIARIO
  // ========================================

  async function generateDailyReport() {
    // 1. Recuperar mediciones y análisis actuales.
    const dashboard =
      await dashboardService.getDashboard();

    const {
      soil,
      weather,
      analysis
    } = dashboard.data;

    // 2. Establecer el instante de referencia.
    // El reporte representa las condiciones evaluadas
    // en este momento, no al finalizar las consultas.
    const generatedAt = analysis.evaluatedAt;

    const timestamp = Date.parse(generatedAt);

    if (!Number.isFinite(timestamp)) {
      throw new TypeError(
        "La fecha del análisis no es válida."
      );
    }

    const period = {
      from: new Date(
        timestamp - DAY_MS
      ).toISOString(),

      to: generatedAt
    };

    // 3. Recuperar ambos historiales concurrentemente.
    const [
      soilHistory,
      weatherHistory
    ] = await Promise.all([
      getHistoricalStatistics(
        soilService,
        "soil",
        period
      ),

      getHistoricalStatistics(
        weatherService,
        "weather",
        period
      )
    ]);

    // ========================================
    // 4. CONSTRUIR RESUMEN Y LIMITACIONES
    // ========================================

    const messages = [
      analysis.summary,

      "El periodo del reporte corresponde a las últimas 24 horas, no a un día calendario.",

      "Las alertas y recomendaciones corresponden al análisis actual, no a un historial de alertas."
    ];

    if (source === "mock") {
      messages.push(
        "El reporte utiliza datos simulados y no representa mediciones físicas actuales."
      );
    }

    for (const [
      stationName,
      history
    ] of [
      ["Estación de suelo", soilHistory],
      ["Estación meteorológica", weatherHistory]
    ]) {
      if (history.status === "error") {
        messages.push(
          `${stationName}: no fue posible consultar el historial. Las estadísticas de esta estación no están disponibles.`
        );

        continue;
      }

      if (history.status === "unavailable") {
        messages.push(
          `${stationName}: no existen registros históricos disponibles durante el periodo consultado.`
        );

        continue;
      }

      messages.push(
        `${stationName}: se procesaron ${history.returnedCount} registros históricos.`
      );

      if (history.truncated) {
        messages.push(
          `${stationName}: el historial fue truncado. Las estadísticas corresponden únicamente a los registros devueltos y no a todo el periodo.`
        );
      }

      const hasValidMeasurements =
        history.statistics.some(
          (item) => item.validCount > 0
        );

      if (!hasValidMeasurements) {
        messages.push(
          `${stationName}: no existen mediciones históricas válidas para calcular estadísticas.`
        );
      }
    }

    // Los acumulados originales permanecen dentro
    // de weather.reading.metadata.
    messages.push(
      "Los valores de precipitación conservan su significado original. Los acumulados no se suman para calcular la precipitación total del periodo."
    );

    // ========================================
    // 5. RESPUESTA CONSOLIDADA
    // ========================================

    return {
      data: {
        reportType: "daily",
        generatedAt,
        period,

        overallStatus: analysis.overallStatus,
        dataStatus: analysis.dataStatus,
        referenceMode: analysis.referenceMode,

        summary: messages.join("\n\n"),

        latestMeasurements: {
          soil,
          weather
        },

        statistics: {
          soil: soilHistory.statistics,
          weather: weatherHistory.statistics
        },

        alerts: analysis.alerts,
        recommendations: analysis.recommendations
      },

      meta: {
        source,
        generatedAt,

        historyTruncated: {
          soil: soilHistory.truncated,
          weather: weatherHistory.truncated
        },

        statisticsScope: "returned_records"
      }
    };
  }

  return Object.freeze({
    source,
    generateDailyReport
  });
}