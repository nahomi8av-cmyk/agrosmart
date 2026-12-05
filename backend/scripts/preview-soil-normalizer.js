import {
  createDataProvider
} from "../src/repositories/providers/provider.factory.js";

import {
  normalizeSoilReading
} from "../src/normalizers/soil.normalizer.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

const BASE_READING = Object.freeze({
  id: 41,
  created_at: "2026-12-02T18:56:54.701985+00:00",
  device_id: "SENSOR_02",
  humedad: 29.8,
  temperatura: 18.3,
  ph: 7,
  ec: 605,
  nitrogeno: 43,
  fosforo: 60,
  potasio: 121,
  tiempo_ms: 2041
});

function printReading(
  title,
  original,
  source
) {
  console.log("\n========================================");
  console.log(title);
  console.log("========================================");

  const normalized = normalizeSoilReading(
    original,
    source
  );

  console.log("\nRegistro original:");
  console.dir(original, { depth: null });

  console.log("\nRegistro normalizado:");
  console.dir(normalized, { depth: null });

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
}

async function main() {
  const mode = process.argv[2] ?? "all";

  const allowedModes = [
    "all",
    "mock",
    "complete",
    "missing",
    "invalid",
    "zero",
    "structure"
  ];

  if (!allowedModes.includes(mode)) {
    console.error("Modo no reconocido.");
    console.log("Modos:", allowedModes.join(", "));
    process.exitCode = 1;
    return;
  }

  // Registro procedente del proveedor mock.
  if (mode === "all" || mode === "mock") {
    const provider = await createDataProvider({
      config: {
        dataSource: "mock"
      }
    });

    const reading = await provider.getLatest(
      "soil"
    );

    printReading(
      "CASO 1 - REGISTRO MOCK",
      reading,
      "mock"
    );
  }

  // Registro completo.
  if (mode === "all" || mode === "complete") {
    printReading(
      "CASO 2 - REGISTRO SUPABASE COMPLETO",
      { ...BASE_READING },
      "supabase"
    );
  }

  // Mediciones faltantes.
  if (mode === "all" || mode === "missing") {
    const reading = {
      ...BASE_READING,
      nitrogeno: null,
      fosforo: null
    };

    delete reading.potasio;

    printReading(
      "CASO 3 - MEDICIONES FALTANTES",
      reading,
      "supabase"
    );
  }

  // Mediciones incorrectas.
  if (mode === "all" || mode === "invalid") {
    printReading(
      "CASO 4 - MEDICIONES INVÁLIDAS",
      {
        ...BASE_READING,
        humedad: 130,
        ph: 18,
        ec: -605,
        nitrogeno: "43"
      },
      "supabase"
    );
  }

  // Valores cero.
  if (mode === "all" || mode === "zero") {
    printReading(
      "CASO 5 - MEDICIONES CON VALOR CERO",
      {
        ...BASE_READING,
        temperatura: 0,
        humedad: 0,
        ec: 0,
        nitrogeno: 0
      },
      "supabase"
    );
  }

  // Error estructural.
  if (mode === "all" || mode === "structure") {
    console.log("\n========================================");
    console.log("CASO 6 - ERROR ESTRUCTURAL");
    console.log("========================================");

    try {
      normalizeSoilReading(
        {
          ...BASE_READING,
          created_at: "invalid-date"
        },
        "supabase"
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

main().catch((error) => {
  console.error(error.name, error.code);
  console.error(error.message);

  process.exitCode = 1;
});