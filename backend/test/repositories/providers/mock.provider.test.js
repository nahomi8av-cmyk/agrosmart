import test from "node:test";
import assert from "node:assert/strict";

import {
  createMockProvider
} from "../../../src/repositories/providers/mock.provider.js";

import {
  ProviderError
} from "../../../src/repositories/providers/provider.error.js";

const NOW = new Date("2026-12-04T18:00:00.000Z");

// ========================================
// DATOS AUXILIARES
// ========================================

function createReading(stationType, index) {
  const measuredAt = new Date(
    Date.parse("2026-12-01T12:00:00.000Z") +
    index * 300000
  ).toISOString();

  const receivedAt = new Date(
    Date.parse(measuredAt) + 1000
  ).toISOString();

  const isSoil = stationType === "soil";

  return {
    id: `${stationType}-${index}`,
    stationId: `${stationType}-01`,
    stationType,
    measuredAt,
    receivedAt,
    source: "mock",

    measurements: isSoil
      ? {
          soilMoisture: 30 + index,
          soilTemperature: 20,
          ph: 6.5,
          electricalConductivity: 1.2,
          nitrogen: 40,
          phosphorus: 35,
          potassium: 110
        }
      : {
          airTemperature: 24,
          airHumidity: 55,
          windSpeed: 0,
          windDirection: 270,
          rainfall: 0,
          luminosity: 15000
        },

    units: isSoil
      ? {
          soilMoisture: "%",
          soilTemperature: "°C",
          ph: null,
          electricalConductivity: "dS/m",
          nitrogen: "mg/kg",
          phosphorus: "mg/kg",
          potassium: "mg/kg"
        }
      : {
          airTemperature: "°C",
          airHumidity: "%",
          windSpeed: "km/h",
          windDirection: "°",
          rainfall: "mm",
          luminosity: "lx"
        },

    quality: isSoil
      ? {
          soilMoisture: "valid",
          soilTemperature: "valid",
          ph: "valid",
          electricalConductivity: "valid",
          nitrogen: "valid",
          phosphorus: "valid",
          potassium: "valid"
        }
      : {
          airTemperature: "valid",
          airHumidity: "valid",
          windSpeed: "valid",
          windDirection: "valid",
          rainfall: "valid",
          luminosity: "valid"
        }
  };
}

function createRecords(stationType, count = 5) {
  return Array.from(
    { length: count },
    (_, index) => createReading(stationType, index)
  );
}

function createFileReader({
  soilRecords = createRecords("soil"),
  weatherRecords = createRecords("weather"),
  soilError = null,
  weatherError = null,
  soilContent,
  weatherContent
} = {}) {
  const calls = [];

  async function readFileFn(filePath, encoding) {
    calls.push({ filePath, encoding });

    if (filePath.endsWith("soil.json")) {
      if (soilError) {
        throw soilError;
      }

      return soilContent ??
        JSON.stringify(soilRecords);
    }

    if (filePath.endsWith("weather.json")) {
      if (weatherError) {
        throw weatherError;
      }

      return weatherContent ??
        JSON.stringify(weatherRecords);
    }

    throw new Error("Unexpected file");
  }

  return { calls, readFileFn };
}

async function createTestProvider(options = {}) {
  const reader = createFileReader(options);

  const provider = await createMockProvider({
    now: NOW,
    readFileFn: reader.readFileFn
  });

  return { provider, reader };
}

function createHistoryQuery(overrides = {}) {
  return {
    from: new Date(
      NOW.getTime() - 86400000
    ).toISOString(),

    to: NOW.toISOString(),

    limit: 100,

    ...overrides
  };
}

function assertProviderError(
  code,
  stationType
) {
  return (error) => {
    assert.ok(error instanceof ProviderError);
    assert.equal(error.code, code);
    assert.equal(error.source, "mock");

    if (stationType !== undefined) {
      assert.equal(error.stationType, stationType);
    }

    return true;
  };
}

// ========================================
// CREACIÓN DEL PROVEEDOR
// ========================================

test("Identifica la fuente como mock", async () => {
  const { provider } = await createTestProvider();

  assert.equal(provider.source, "mock");
});

test("Expone las operaciones de consulta requeridas", async () => {
  const { provider } = await createTestProvider();

  assert.equal(typeof provider.getLatest, "function");
  assert.equal(typeof provider.getHistory, "function");
});

test("El proveedor es inmutable", async () => {
  const { provider } = await createTestProvider();

  assert.equal(Object.isFrozen(provider), true);
});

test("Carga ambos archivos JSON una sola vez", async () => {
  const { provider, reader } =
    await createTestProvider();

  await provider.getLatest("soil");
  await provider.getLatest("weather");

  await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  assert.equal(reader.calls.length, 2);
});

test("Lee los archivos utilizando UTF-8", async () => {
  const { reader } = await createTestProvider();

  for (const call of reader.calls) {
    assert.equal(call.encoding, "utf8");
  }
});

// ========================================
// ÚLTIMAS MEDICIONES
// ========================================

for (const stationType of ["soil", "weather"]) {
  test(`Obtiene la última medición de ${stationType}`, async () => {
    const { provider } = await createTestProvider();

    const reading = await provider.getLatest(
      stationType
    );

    assert.equal(reading.id, `${stationType}-4`);
    assert.equal(reading.stationType, stationType);
    assert.equal(reading.source, "mock");
  });
}

test("Identifica la última medición aunque los archivos estén desordenados", async () => {
  const { provider } = await createTestProvider({
    soilRecords: createRecords("soil").reverse()
  });

  const reading = await provider.getLatest("soil");

  assert.equal(reading.id, "soil-4");
});

test("Devuelve null cuando una estación no tiene registros", async () => {
  const { provider } = await createTestProvider({
    soilRecords: []
  });

  assert.equal(
    await provider.getLatest("soil"),
    null
  );
});

test("Rechaza estaciones desconocidas", async () => {
  const { provider } = await createTestProvider();

  await assert.rejects(
    () => provider.getLatest("unknown"),
    assertProviderError("INVALID_STATION")
  );
});

// ========================================
// ALINEACIÓN TEMPORAL
// ========================================

test("Ajusta la última medición a 60 segundos antes de now", async () => {
  const { provider } = await createTestProvider();

  const reading = await provider.getLatest("soil");

  assert.equal(
    Date.parse(reading.measuredAt),
    NOW.getTime() - 60000
  );
});

test("Conserva los intervalos originales de cinco minutos", async () => {
  const { provider } = await createTestProvider();

  const records = await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  for (let index = 1; index < records.length; index++) {
    assert.equal(
      Date.parse(records[index].measuredAt) -
      Date.parse(records[index - 1].measuredAt),
      300000
    );
  }
});

test("Conserva la diferencia entre medición y recepción", async () => {
  const { provider } = await createTestProvider();

  const reading = await provider.getLatest("soil");

  assert.equal(
    Date.parse(reading.receivedAt) -
    Date.parse(reading.measuredAt),
    1000
  );
});

test("Mantiene la diferencia temporal entre ambas estaciones", async () => {
  const { provider } = await createTestProvider({
    soilRecords: createRecords("soil", 5),
    weatherRecords: createRecords("weather", 4)
  });

  const soil = await provider.getLatest("soil");
  const weather = await provider.getLatest("weather");

  assert.equal(
    Date.parse(soil.measuredAt) -
    Date.parse(weather.measuredAt),
    300000
  );
});

test("Permite configurar la antigüedad inicial", async () => {
  const reader = createFileReader();

  const provider = await createMockProvider({
    now: NOW,
    latestAgeSeconds: 120,
    readFileFn: reader.readFileFn
  });

  const reading = await provider.getLatest("soil");

  assert.equal(
    Date.parse(reading.measuredAt),
    NOW.getTime() - 120000
  );
});

test("Las fechas permanecen estables entre consultas", async () => {
  const { provider } = await createTestProvider();

  const first = await provider.getLatest("soil");
  const second = await provider.getLatest("soil");

  assert.deepEqual(first, second);
});

// ========================================
// CONSULTAS HISTÓRICAS
// ========================================

for (const stationType of ["soil", "weather"]) {
  test(`Consulta el historial de ${stationType}`, async () => {
    const { provider } = await createTestProvider();

    const records = await provider.getHistory(
      stationType,
      createHistoryQuery()
    );

    assert.equal(records.length, 5);

    assert.ok(
      records.every(
        (record) => record.stationType === stationType
      )
    );
  });
}

test("Ordena el historial cronológicamente", async () => {
  const { provider } = await createTestProvider({
    soilRecords: createRecords("soil").reverse()
  });

  const records = await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  assert.deepEqual(
    records.map((record) => record.id),
    ["soil-0", "soil-1", "soil-2", "soil-3", "soil-4"]
  );
});

test("Recupera los registros más recientes cuando existe un límite", async () => {
  const { provider } = await createTestProvider();

  const records = await provider.getHistory(
    "soil",
    createHistoryQuery({ limit: 2 })
  );

  assert.deepEqual(
    records.map((record) => record.id),
    ["soil-3", "soil-4"]
  );
});

test("Incluye el límite temporal inicial", async () => {
  const { provider } = await createTestProvider();

  const all = await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  const records = await provider.getHistory(
    "soil",
    createHistoryQuery({
      from: all[2].measuredAt
    })
  );

  assert.equal(records.length, 3);
  assert.equal(records[0].id, "soil-2");
});

test("Excluye el límite temporal final", async () => {
  const { provider } = await createTestProvider();

  const all = await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  const records = await provider.getHistory(
    "soil",
    createHistoryQuery({
      to: all[2].measuredAt
    })
  );

  assert.deepEqual(
    records.map((record) => record.id),
    ["soil-0", "soil-1"]
  );
});

test("Devuelve un arreglo vacío fuera del intervalo disponible", async () => {
  const { provider } = await createTestProvider();

  const records = await provider.getHistory("soil", {
    from: "2000-01-01T00:00:00Z",
    to: "2000-01-02T00:00:00Z",
    limit: 10
  });

  assert.deepEqual(records, []);
});

test("Devuelve historial vacío cuando no existen mediciones", async () => {
  const { provider } = await createTestProvider({
    soilRecords: []
  });

  assert.deepEqual(
    await provider.getHistory(
      "soil",
      createHistoryQuery()
    ),
    []
  );
});

test("Rechaza parámetros históricos incorrectos", async () => {
  const { provider } = await createTestProvider();

  await assert.rejects(
    () => provider.getHistory(
      "soil",
      createHistoryQuery({ limit: 0 })
    ),
    assertProviderError("INVALID_QUERY", "soil")
  );
});

// ========================================
// PROTECCIÓN DE LOS DATOS
// ========================================

test("Modificar una lectura devuelta no altera el proveedor", async () => {
  const { provider } = await createTestProvider();

  const reading = await provider.getLatest("soil");

  reading.measurements.soilMoisture = 999;

  const next = await provider.getLatest("soil");

  assert.equal(
    next.measurements.soilMoisture,
    34
  );
});

test("Modificar un historial no altera consultas posteriores", async () => {
  const { provider } = await createTestProvider();

  const records = await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  records[0].measurements.soilMoisture = 999;
  records.pop();

  const next = await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  assert.equal(next.length, 5);
  assert.equal(next[0].measurements.soilMoisture, 30);
});

test("Conserva las mediciones válidas con valor cero", async () => {
  const { provider } = await createTestProvider();

  const weather = await provider.getLatest("weather");

  assert.equal(weather.measurements.rainfall, 0);
  assert.equal(weather.measurements.windSpeed, 0);
  assert.equal(weather.quality.rainfall, "valid");
});

test("Conserva mediciones nulas y su calidad original", async () => {
  const records = createRecords("soil");

  records[4].measurements.nitrogen = null;
  records[4].quality.nitrogen = "missing";

  const { provider } = await createTestProvider({
    soilRecords: records
  });

  const reading = await provider.getLatest("soil");

  assert.equal(reading.measurements.nitrogen, null);
  assert.equal(reading.quality.nitrogen, "missing");
});

// ========================================
// ARCHIVOS INEXISTENTES O INCORRECTOS
// ========================================

test("Controla archivos inexistentes", async () => {
  const missingFile = new Error("File not found");
  missingFile.code = "ENOENT";

  const { provider } = await createTestProvider({
    soilError: missingFile
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError("FILE_NOT_FOUND", "soil")
  );
});

test("Controla errores generales de lectura", async () => {
  const { provider } = await createTestProvider({
    soilError: new Error("Internal filesystem error")
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError("QUERY_ERROR", "soil")
  );
});

test("Controla archivos con JSON inválido", async () => {
  const { provider } = await createTestProvider({
    soilContent: "{invalid json"
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError("INVALID_DATA", "soil")
  );
});

test("Rechaza archivos cuya raíz no sea un arreglo", async () => {
  const { provider } = await createTestProvider({
    soilContent: JSON.stringify({ records: [] })
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError("INVALID_DATA", "soil")
  );
});

const invalidRecords = [
  {
    name: "identificador ausente",
    modify(record) {
      delete record.id;
    }
  },
  {
    name: "tipo de estación incorrecto",
    modify(record) {
      record.stationType = "weather";
    }
  },
  {
    name: "fuente incorrecta",
    modify(record) {
      record.source = "supabase";
    }
  },
  {
    name: "fecha de medición inválida",
    modify(record) {
      record.measuredAt = "invalid";
    }
  },
  {
    name: "fecha de recepción inválida",
    modify(record) {
      record.receivedAt = null;
    }
  },
  {
    name: "mediciones ausentes",
    modify(record) {
      delete record.measurements;
    }
  },
  {
    name: "unidades incorrectas",
    modify(record) {
      record.units = [];
    }
  },
  {
    name: "calidad ausente",
    modify(record) {
      delete record.quality;
    }
  }
];

for (const item of invalidRecords) {
  test(`Rechaza registros con ${item.name}`, async () => {
    const records = createRecords("soil");

    item.modify(records[0]);

    const { provider } = await createTestProvider({
      soilRecords: records
    });

    await assert.rejects(
      () => provider.getLatest("soil"),
      assertProviderError("INVALID_DATA", "soil")
    );
  });
}

test("Rechaza identificadores duplicados", async () => {
  const records = createRecords("soil");

  records[1].id = records[0].id;

  const { provider } = await createTestProvider({
    soilRecords: records
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError("INVALID_DATA", "soil")
  );
});

// ========================================
// INDEPENDENCIA DE LAS ESTACIONES
// ========================================

test("Un fallo del archivo de suelo no impide consultar clima", async () => {
  const { provider } = await createTestProvider({
    soilContent: "invalid JSON"
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError("INVALID_DATA", "soil")
  );

  const weather = await provider.getLatest("weather");

  assert.equal(weather.id, "weather-4");
});

test("Un fallo del archivo meteorológico no impide consultar suelo", async () => {
  const { provider } = await createTestProvider({
    weatherContent: "invalid JSON"
  });

  await assert.rejects(
    () => provider.getLatest("weather"),
    assertProviderError("INVALID_DATA", "weather")
  );

  const soil = await provider.getLatest("soil");

  assert.equal(soil.id, "soil-4");
});

// ========================================
// CONFIGURACIÓN INCORRECTA
// ========================================

test("Rechaza una antigüedad inicial negativa", async () => {
  await assert.rejects(
    () => createMockProvider({
      now: NOW,
      latestAgeSeconds: -1
    }),
    assertProviderError("INVALID_CONFIGURATION")
  );
});

test("Rechaza una antigüedad inicial decimal", async () => {
  await assert.rejects(
    () => createMockProvider({
      now: NOW,
      latestAgeSeconds: 1.5
    }),
    assertProviderError("INVALID_CONFIGURATION")
  );
});

test("Rechaza una fecha de referencia inválida", async () => {
  await assert.rejects(
    () => createMockProvider({
      now: new Date("invalid")
    }),
    assertProviderError("INVALID_CONFIGURATION")
  );
});

// ========================================
// ARCHIVOS ORIGINALES DE AGROSMART
// ========================================

test("Consulta las últimas mediciones de los archivos originales", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const soil = await provider.getLatest("soil");
  const weather = await provider.getLatest("weather");

  assert.equal(soil.stationType, "soil");
  assert.equal(weather.stationType, "weather");
  assert.equal(soil.source, "mock");
  assert.equal(weather.source, "mock");

  assert.equal(
    Object.keys(soil.measurements).length,
    7
  );

  assert.equal(
    Object.keys(weather.measurements).length,
    6
  );
});

test("Recupera 288 registros simulados de suelo en 24 horas", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const records = await provider.getHistory(
    "soil",
    createHistoryQuery({ limit: 1000 })
  );

  assert.equal(records.length, 288);
});

test("Recupera 288 registros meteorológicos en 24 horas", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const records = await provider.getHistory(
    "weather",
    createHistoryQuery({ limit: 1000 })
  );

  assert.equal(records.length, 288);
});

test("Respeta el límite máximo sobre los historiales originales", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const records = await provider.getHistory(
    "soil",
    {
      from: new Date(
        NOW.getTime() - 7 * 86400000
      ).toISOString(),

      to: NOW.toISOString(),
      limit: 1000
    }
  );

  assert.equal(records.length, 1000);
});

// ========================================
// PAGINACIÓN HISTÓRICA - AGR-007
// ========================================

test("Expone getHistoryPage en el proveedor mock", async () => {
  const provider = await createMockProvider();

  assert.equal(
    typeof provider.getHistoryPage,
    "function"
  );
});

const historyPageCases = [
  // Días, límite, registros esperados,
  // truncamiento esperado.

  [1, 500, 288, false],
  [1, 288, 288, false],
  [1, 287, 287, true],
  [7, 500, 500, true],
  [7, 1000, 1000, true],
  [30, 1000, 1000, true],
  [7, 1, 1, true]
];

for (const stationType of [
  "soil",
  "weather"
]) {
  for (const [
    days,
    limit,
    expectedCount,
    expectedTruncated
  ] of historyPageCases) {
    test(`Pagina ${stationType}: ${days} días, límite ${limit}`, async () => {
      const provider =
        await createMockProvider();

      const latest =
        await provider.getLatest(
          stationType
        );

      const end =
        Date.parse(latest.measuredAt) + 1;

      const query = {
        from: new Date(
          end - days * 86400000
        ).toISOString(),

        to: new Date(end).toISOString(),

        limit
      };

      const result =
        await provider.getHistoryPage(
          stationType,
          query
        );

      assert.equal(
        result.records.length,
        expectedCount
      );

      assert.equal(
        result.truncated,
        expectedTruncated
      );

      assert.deepEqual(
        result.records,

        await provider.getHistory(
          stationType,
          query
        )
      );

      assert.equal(
        result.records.at(-1).id,
        latest.id
      );

      const identifiers = new Set(
        result.records.map(
          (record) => record.id
        )
      );

      assert.equal(
        identifiers.size,
        result.records.length
      );
    });
  }

  test(`Devuelve historial vacío paginado de ${stationType}`, async () => {
    const provider =
      await createMockProvider();

    const result =
      await provider.getHistoryPage(
        stationType,

        {
          from: "2000-01-01T00:00:00Z",
          to: "2000-01-02T00:00:00Z",
          limit: 500
        }
      );

    assert.deepEqual(
      result,
      {
        records: [],
        truncated: false
      }
    );
  });
}

test("Rechaza límites superiores a 1000 en historial paginado mock", async () => {
  const provider =
    await createMockProvider();

  await assert.rejects(
    () => provider.getHistoryPage(
      "weather",

      {
        from: "2026-12-01T00:00:00Z",
        to: "2026-12-05T00:00:00Z",
        limit: 1001
      }
    ),

    (error) =>
      error instanceof ProviderError &&
      error.code === "INVALID_QUERY"
  );
});

test("Los resultados paginados mock son independientes", async () => {
  const provider =
    await createMockProvider();

  const latest = await provider.getLatest(
    "weather"
  );

  const end =
    Date.parse(latest.measuredAt) + 1;

  const query = {
    from: new Date(
      end - 86400000
    ).toISOString(),

    to: new Date(end).toISOString(),

    limit: 5
  };

  const first =
    await provider.getHistoryPage(
      "weather",
      query
    );

  const second =
    await provider.getHistoryPage(
      "weather",
      query
    );

  first.records[0]
    .measurements.airTemperature = 999;

  assert.notEqual(
    second.records[0]
      .measurements.airTemperature,

    999
  );
});