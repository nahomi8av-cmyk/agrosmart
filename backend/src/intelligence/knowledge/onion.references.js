// Conocimiento agronómico para cebolla (Allium cepa).
//
// Las referencias bibliográficas no equivalen
// automáticamente a referencias compatibles con
// los instrumentos de medición del prototipo.

const ICAR_SOURCE = Object.freeze({
  institution:
    "ICAR - Directorate of Onion and Garlic Research",

  title: "Onion Agropedia",

  url:
    "https://dogr.res.in/index.php/component/content/article/onion-agropedia-2"
});

const INFONET_SOURCE = Object.freeze({
  institution: "Infonet Biovision",

  title: "Onion (Revised)",

  url:
    "https://infonet-biovision.org/crops-fruits-vegetables/onion-revised"
});

// =============================================
// REFERENCIAS BIBLIOGRÁFICAS
// =============================================

export const onionAgronomicKnowledge =
  Object.freeze({
    commonName: "Cebolla",

    scientificName: "Allium cepa",

    // Temperatura ambiental.
    airTemperature: Object.freeze({
      unit: "°C",

      vegetative: Object.freeze({
        min: 13,
        max: 24
      }),

      bulbDevelopment: Object.freeze({
        min: 16,
        max: 25
      }),

      // Intervalo orientativo derivado.
      general: Object.freeze({
        min: 13,
        max: 25
      }),

      source: ICAR_SOURCE
    }),

    // Humedad relativa ambiental.
    airHumidity: Object.freeze({
      unit: "%",

      target: 70,

      approximate: true,

      source: ICAR_SOURCE
    }),

    // Acidez del suelo.
    ph: Object.freeze({
      unit: null,

      min: 6.0,
      max: 6.8,

      requiresMethodValidation: true,

      source: INFONET_SOURCE
    }),

    // Condiciones de cultivo.
    cultivation: Object.freeze({
      requiresGoodDrainage: true,

      recommendations: Object.freeze([
        "Mantener humedad suficiente sin provocar encharcamiento.",

        "Favorecer el drenaje y la aireación del sustrato.",

        "Verificar las condiciones del suelo antes de incrementar el riego."
      ]),

      sources: Object.freeze([
        ICAR_SOURCE,
        INFONET_SOURCE
      ])
    })
  });

// =============================================
// REFERENCIAS PARA EVALUACIÓN AUTOMÁTICA
// =============================================

export const onionThresholds = Object.freeze({
  soil: Object.freeze({}),

  weather: Object.freeze({
    airTemperature: Object.freeze({
      variable: "airTemperature",

      unit: "°C",

      min:
        onionAgronomicKnowledge
          .airTemperature.general.min,

      max:
        onionAgronomicKnowledge
          .airTemperature.general.max,

      // No existen límites críticos confirmados
      // para las condiciones del prototipo.
      criticalMin: null,
      criticalMax: null,

      measurementBasis: "ambient_air",

      scientificName: "Allium cepa",

      referenceType: "general_guidance",

      isDemo: false,

      source: ICAR_SOURCE.institution,

      sourceUrl: ICAR_SOURCE.url,

      limitations:
        "Intervalo orientativo derivado de las etapas vegetativa y de desarrollo del bulbo. No representa límites críticos."
    })
  })
});