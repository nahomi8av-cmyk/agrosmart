import {
  createDataProvider
} from "../src/repositories/providers/provider.factory.js";

import {
  normalizeWeatherReading
} from "../src/normalizers/weather.normalizer.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

// ========================================
// REGISTRO DE REFERENCIA
// ========================================

const BASE_READING = Object.freeze({
  id: 670,
  created_at: "2026-12-05T02:08:20.463087+00:00",

  wind_speed: 10.3,
  wind_direction: 270,

  rainfall: 1.2,
  rainfall_last_hour: 2.5,
  rainfall_last_day: 8.2,

  temperatura: 24.22,
  humedad: 52.66,
  luminosidad: 0.07
});

// ========================================
// MOSTRAR NORMALIZACIÓN
// ========================================

function printReading(
  title,
  original,
  source
) {
  console.log("\n========================================");
  console.log(title);
  console.log("========================================");

  const normalized = normalizeWeatherReading(
    original,
    source
  );

  console.log("\nRegistro original:");

  console.dir(original, {
    depth: null
  });

  console.log("\nRegistro normalizado:");

  console.dir(normalized, {
    depth: null
  });

  console.log("\nResumen de mediciones:");

  console.table(
    Object.keys(normalized.measurements)
      .map((variable) => ({
        variable,
        valor: normalized.measurements[variable],
        unidad: normalized.units[variable],
        calidad: normalized.quality[variable]
      }))
  );

  console.log("\nMetadatos:");

  console.dir(normalized.metadata, {
    depth: null
  });
}

// ========================================
// ESCENARIOS
// ========================================

async function main() {
  const mode = process.argv[2] ?? "all";

  const allowedModes = [
    "all",
    "mock",
    "mock-zero",
    "complete",
    "missing",
    "invalid",
    "ambiguous-zero",
    "direction",
    "accumulations",
    "structure"
  ];

  if (!allowedModes.includes(mode)) {
    console.error("Modo no reconocido.");

    console.log(
      "Modos:",
      allowedModes.join(", ")
    );

    process.exitCode = 1;
    return;
  }

  // ========================================
  // CASO 1 - MOCK
  // ========================================

  if (
    mode === "all" ||
    mode === "mock" ||
    mode === "mock-zero"
  ) {
    const provider = await createDataProvider({
      config: {
        dataSource: "mock"
      }
    });

    const reading = await provider.getLatest(
      "weather"
    );

    if (mode === "all" || mode === "mock") {
      printReading(
        "CASO 1 - REGISTRO MOCK",
        reading,
        "mock"
      );
    }

    // ========================================
    // CASO 2 - CEROS VÁLIDOS EN MOCK
    // ========================================

    if (
      mode === "all" ||
      mode === "mock-zero"
    ) {
      const zeroReading = structuredClone(
        reading
      );

      for (const variable of Object.keys(
        zeroReading.measurements
      )) {
        zeroReading.measurements[variable] = 0;
        zeroReading.quality[variable] = "valid";
      }

      printReading(
        "CASO 2 - CEROS VÁLIDOS EN MOCK",
        zeroReading,
        "mock"
      );
    }
  }

  // ========================================
  // CASO 3 - REGISTRO COMPLETO
  // ========================================

  if (mode === "all" || mode === "complete") {
    printReading(
      "CASO 3 - REGISTRO SUPABASE COMPLETO",
      { ...BASE_READING },
      "supabase"
    );
  }

  // ========================================
  // CASO 4 - MEDICIONES FALTANTES
  // ========================================

  if (mode === "all" || mode === "missing") {
    printReading(
      "CASO 4 - MEDICIONES FALTANTES",
      {
        ...BASE_READING,

        temperatura: null,
        humedad: null,
        luminosidad: undefined
      },
      "supabase"
    );
  }

  // ========================================
  // CASO 5 - MEDICIONES INVÁLIDAS
  // ========================================

  if (mode === "all" || mode === "invalid") {
    printReading(
      "CASO 5 - MEDICIONES INVÁLIDAS",
      {
        ...BASE_READING,

        humedad: 130,
        wind_speed: -5,
        wind_direction: 361,
        rainfall: "1.2"
      },
      "supabase"
    );
  }

  // ========================================
  // CASO 6 - CEROS AMBIGUOS
  // ========================================

  if (
    mode === "all" ||
    mode === "ambiguous-zero"
  ) {
    printReading(
      "CASO 6 - CEROS AMBIGUOS DE SUPABASE",
      {
        ...BASE_READING,

        wind_speed: 0,
        rainfall: 0,
        rainfall_last_hour: 0,
        rainfall_last_day: 0
      },
      "supabase"
    );
  }

  // ========================================
  // CASO 7 - DIRECCIÓN DEL VIENTO
  // ========================================

  if (mode === "all" || mode === "direction") {
    printReading(
      "CASO 7A - DIRECCIÓN ORIGINAL DE 360 GRADOS",
      {
        ...BASE_READING,
        wind_direction: 360
      },
      "supabase"
    );

    printReading(
      "CASO 7B - DIRECCIÓN ORIGINAL DE 0 GRADOS",
      {
        ...BASE_READING,
        wind_direction: 0
      },
      "supabase"
    );
  }

  // ========================================
  // CASO 8 - ACUMULADOS DE PRECIPITACIÓN
  // ========================================

  if (
    mode === "all" ||
    mode === "accumulations"
  ) {
    printReading(
      "CASO 8A - ACUMULADOS VÁLIDOS",
      {
        ...BASE_READING,

        rainfall_last_hour: 2.5,
        rainfall_last_day: 8.2
      },
      "supabase"
    );

    printReading(
      "CASO 8B - ACUMULADOS INCORRECTOS",
      {
        ...BASE_READING,

        rainfall_last_hour: -5,
        rainfall_last_day: null
      },
      "supabase"
    );
  }

  // ========================================
  // CASO 9 - ERRORES ESTRUCTURALES
  // ========================================

  if (mode === "all" || mode === "structure") {
    console.log(
      "\n=== CASO 9 - ERRORES ESTRUCTURALES ==="
    );

    for (const createdAt of [
      null,
      undefined,
      "invalid-date"
    ]) {
      console.log(
        "\nFecha original:",
        createdAt
      );

      try {
        normalizeWeatherReading(
          {
            ...BASE_READING,
            created_at: createdAt
          },
          "supabase"
        );

        throw new Error(
          "Se esperaba un error de normalización."
        );
      } catch (error) {
        if (!(error instanceof ProviderError)) {
          throw error;
        }

        console.log("Tipo:", error.name);
        console.log("Código:", error.code);
        console.log("Fuente:", error.source);
        console.log("Estación:", error.stationType);
        console.log("Mensaje:", error.message);
      }
    }
  }
}

main().catch((error) => {
  console.error(error.name, error.code);
  console.error(error.message);

  process.exitCode = 1;
});