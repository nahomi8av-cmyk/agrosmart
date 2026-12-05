import test from "node:test";
import assert from "node:assert/strict";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// DATOS AUXILIARES
// ========================================

function createConfig(overrides = {}) {
  return {
    dataSource: "mock",
    soilMaxAgeSeconds: 600,
    weatherMaxAgeSeconds: 600,
    ...overrides
  };
}

function createTestProvider({
  source = "supabase",
  latest = null
} = {}) {
  const calls = [];

  const provider = {
    source,

    async getLatest(stationType) {
      calls.push({
        method: "getLatest",
        stationType
      });

      return latest;
    },

    async getHistory(stationType, query) {
      calls.push({
        method: "getHistory",
        stationType,
        query
      });

      return [];
    }
  };

  return { provider, calls };
}

function createRawReading(overrides = {}) {
  return {
    id: 41,
    device_id: "SENSOR_02",

    created_at: new Date(
      Date.now() - 60000
    ).toISOString(),

    temperatura: 18.3,
    humedad: 29.8,
    ph: 7,
    ec: 605,
    nitrogeno: 43,
    fosforo: 60,
    potasio: 121,
    tiempo_ms: 2041,

    ...overrides
  };
}

// ========================================
// INICIALIZACIÓN
// ========================================

test("Construye todos los componentes de suelo", async () => {
  const { provider } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.deepEqual(
  Object.keys(dependencies).sort(),
  [
    "provider",

    "soilRepository",
    "soilService",
    "soilController",
    "soilRoutes",

    "weatherRepository",
    "weatherService",
    "weatherController",
    "weatherRoutes"
  ].sort()
);

  assert.equal(
    typeof dependencies.soilRepository.getLatest,
    "function"
  );

  assert.equal(
    typeof dependencies.soilRepository.getHistory,
    "function"
  );

  assert.equal(
    typeof dependencies.soilService.getLatestSnapshot,
    "function"
  );

  assert.equal(
    typeof dependencies.soilController.getLatest,
    "function"
  );

  assert.equal(
    typeof dependencies.soilRoutes,
    "function"
  );
});

test("El objeto de dependencias es inmutable", async () => {
  const { provider } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.equal(
    Object.isFrozen(dependencies),
    true
  );
});

test("Inicializa el proveedor una sola vez", async () => {
  let factoryCalls = 0;

  const { provider } = createTestProvider();

  await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => {
      factoryCalls++;

      return provider;
    }
  });

  assert.equal(factoryCalls, 1);
});

test("Transmite la configuración completa a la fábrica", async () => {
  const config = createConfig();

  const { provider } = createTestProvider({
    source: "mock"
  });

  let receivedConfig;

  await createDependencies({
    config,

    providerFactory: async (options) => {
      receivedConfig = options.config;

      return provider;
    }
  });

  assert.strictEqual(
    receivedConfig,
    config
  );
});

test("Conserva la instancia original del proveedor", async () => {
  const { provider } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.strictEqual(
    dependencies.provider,
    provider
  );
});

test("No consulta mediciones durante la inicialización", async () => {
  const {
    provider,
    calls
  } = createTestProvider();

  await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.equal(calls.length, 0);
});

// ========================================
// FUENTE DE DATOS
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Mantiene la fuente ${source} en todas las capas`, async () => {
    const { provider } = createTestProvider({
      source
    });

    const dependencies = await createDependencies({
      config: createConfig({
        dataSource: source
      }),

      providerFactory: async () => provider
    });

    assert.equal(
      dependencies.provider.source,
      source
    );

    assert.equal(
      dependencies.soilRepository.source,
      source
    );

    assert.equal(
      dependencies.soilService.source,
      source
    );
  });
}

// ========================================
// CONFIGURACIÓN DE ANTIGÜEDAD
// ========================================

for (const maxAgeSeconds of [
  120,
  600,
  3600
]) {
  test(`Transmite el límite de antigüedad ${maxAgeSeconds}`, async () => {
    const { provider } = createTestProvider();

    const dependencies = await createDependencies({
      config: createConfig({
        dataSource: "supabase",
        soilMaxAgeSeconds: maxAgeSeconds
      }),

      providerFactory: async () => provider
    });

    const snapshot =
      await dependencies.soilService
        .getLatestSnapshot();

    assert.equal(
      snapshot.availability.maxAgeSeconds,
      maxAgeSeconds
    );
  });
}

// ========================================
// REUTILIZACIÓN DEL PROVEEDOR
// ========================================

test("Reutiliza el proveedor al realizar consultas posteriores", async () => {
  let factoryCalls = 0;

  const {
    provider,
    calls
  } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => {
      factoryCalls++;
      return provider;
    }
  });

  await dependencies.soilService
    .getLatestSnapshot();

  await dependencies.soilService
    .getLatestSnapshot();

  assert.equal(factoryCalls, 1);

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "soil"
    },
    {
      method: "getLatest",
      stationType: "soil"
    }
  ]);
});

// ========================================
// MANEJO DE ERRORES
// ========================================

test("Propaga errores de inicialización de la fábrica", async () => {
  const expectedError = new ProviderError(
    "INVALID_CONFIGURATION",
    "Configuración incorrecta."
  );

  await assert.rejects(
    () => createDependencies({
      config: createConfig(),

      providerFactory: async () => {
        throw expectedError;
      }
    }),

    (error) => error === expectedError
  );
});

test("Rechaza un proveedor incorrecto", async () => {
  await assert.rejects(
    () => createDependencies({
      config: createConfig(),

      providerFactory: async () => ({})
    }),

    (error) => {
      assert.ok(
        error instanceof ProviderError
      );

      assert.equal(
        error.code,
        "INVALID_CONFIGURATION"
      );

      return true;
    }
  );
});

for (const soilMaxAgeSeconds of [
  0,
  -1,
  "600",
  null
]) {
  test(`Rechaza antigüedad máxima incorrecta ${soilMaxAgeSeconds}`, async () => {
    const { provider } = createTestProvider();

    await assert.rejects(
      () => createDependencies({
        config: createConfig({
          dataSource: "supabase",
          soilMaxAgeSeconds
        }),

        providerFactory: async () => provider
      }),

      (error) => {
        assert.ok(
          error instanceof ProviderError
        );

        assert.equal(
          error.code,
          "INVALID_CONFIGURATION"
        );

        return true;
      }
    );
  });
}

// ========================================
// INTEGRACIÓN DE DEPENDENCIAS
// ========================================

test("Inicializa las dependencias con el proveedor mock real", async () => {
  const dependencies = await createDependencies({
    config: createConfig()
  });

  const snapshot =
    await dependencies.soilService
      .getLatestSnapshot();

  assert.equal(
    dependencies.provider.source,
    "mock"
  );

  assert.equal(
    snapshot.reading.source,
    "mock"
  );

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.equal(
    Object.keys(snapshot.reading.measurements).length,
    7
  );
});

test("Integra un registro Supabase sin conexión externa", async () => {
  const { provider } = createTestProvider({
    latest: createRawReading()
  });

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  const snapshot =
    await dependencies.soilService
      .getLatestSnapshot();

  assert.equal(
    snapshot.reading.id,
    "soil-supabase-41"
  );

  assert.equal(
    snapshot.reading.measurements.electricalConductivity,
    0.605
  );

  assert.equal(
    snapshot.availability.status,
    "available"
  );
});

// ========================================
// DEPENDENCIAS METEOROLÓGICAS - AGR-006
// ========================================

test("Construye todos los componentes meteorológicos", async () => {
  const { provider } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.equal(
    typeof dependencies.weatherRepository.getLatest,
    "function"
  );

  assert.equal(
    typeof dependencies.weatherRepository.getHistory,
    "function"
  );

  assert.equal(
    typeof dependencies.weatherService.getLatestSnapshot,
    "function"
  );

  assert.equal(
    typeof dependencies.weatherController.getLatest,
    "function"
  );

  assert.equal(
    typeof dependencies.weatherRoutes,
    "function"
  );
});

for (const source of ["mock", "supabase"]) {
  test(`Conserva la fuente ${source} en las dependencias meteorológicas`, async () => {
    const { provider } = createTestProvider({
      source
    });

    const dependencies = await createDependencies({
      config: createConfig({
        dataSource: source
      }),

      providerFactory: async () => provider
    });

    assert.equal(
      dependencies.weatherRepository.source,
      source
    );

    assert.equal(
      dependencies.weatherService.source,
      source
    );
  });
}

for (const weatherMaxAgeSeconds of [
  120,
  600,
  900,
  3600
]) {
  test(`Transmite el límite meteorológico ${weatherMaxAgeSeconds}`, async () => {
    const { provider } = createTestProvider();

    const dependencies = await createDependencies({
      config: createConfig({
        dataSource: "supabase",
        weatherMaxAgeSeconds
      }),

      providerFactory: async () => provider
    });

    const snapshot =
      await dependencies.weatherService
        .getLatestSnapshot();

    assert.equal(
      snapshot.availability.maxAgeSeconds,
      weatherMaxAgeSeconds
    );
  });
}

for (const weatherMaxAgeSeconds of [
  0,
  -1,
  1.5,
  "600",
  null,
  NaN,
  Infinity
]) {
  test(`Rechaza límite meteorológico incorrecto ${String(weatherMaxAgeSeconds)}`, async () => {
    const { provider } = createTestProvider();

    await assert.rejects(
      () => createDependencies({
        config: createConfig({
          dataSource: "supabase",
          weatherMaxAgeSeconds
        }),

        providerFactory: async () => provider
      }),

      (error) => {
        assert.ok(error instanceof ProviderError);

        assert.equal(
          error.code,
          "INVALID_CONFIGURATION"
        );

        assert.equal(
          error.stationType,
          "weather"
        );

        return true;
      }
    );
  });
}

// ========================================
// INDEPENDENCIA ENTRE ESTACIONES
// ========================================

test("Mantiene límites de antigüedad independientes", async () => {
  const { provider } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase",
      soilMaxAgeSeconds: 300,
      weatherMaxAgeSeconds: 900
    }),

    providerFactory: async () => provider
  });

  const [soil, weather] = await Promise.all([
    dependencies.soilService.getLatestSnapshot(),
    dependencies.weatherService.getLatestSnapshot()
  ]);

  assert.equal(
    soil.availability.maxAgeSeconds,
    300
  );

  assert.equal(
    weather.availability.maxAgeSeconds,
    900
  );

  assert.equal(
    soil.availability.stationId,
    "soil-01"
  );

  assert.equal(
    weather.availability.stationId,
    "weather-01"
  );
});

test("Ambas estaciones reutilizan una sola instancia del proveedor", async () => {
  let factoryCalls = 0;

  const {
    provider,
    calls
  } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => {
      factoryCalls++;

      return provider;
    }
  });

  await dependencies.soilService
    .getLatestSnapshot();

  await dependencies.weatherService
    .getLatestSnapshot();

  assert.equal(factoryCalls, 1);

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "soil"
    },
    {
      method: "getLatest",
      stationType: "weather"
    }
  ]);
});

test("La inicialización meteorológica no realiza consultas adicionales", async () => {
  const {
    provider,
    calls
  } = createTestProvider();

  await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.equal(calls.length, 0);
});

// ========================================
// INTEGRACIÓN CON MOCK REAL
// ========================================

test("Inicializa las dos estaciones con el proveedor mock real", async () => {
  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "mock"
    })
  });

  const [soil, weather] = await Promise.all([
    dependencies.soilService.getLatestSnapshot(),
    dependencies.weatherService.getLatestSnapshot()
  ]);

  assert.equal(
    soil.reading.source,
    "mock"
  );

  assert.equal(
    weather.reading.source,
    "mock"
  );

  assert.equal(
    soil.reading.stationId,
    "soil-01"
  );

  assert.equal(
    weather.reading.stationId,
    "weather-01"
  );

  assert.equal(
    Object.keys(soil.reading.measurements).length,
    7
  );

  assert.equal(
    Object.keys(weather.reading.measurements).length,
    6
  );

  assert.equal(
    soil.availability.status,
    "available"
  );

  assert.equal(
    weather.availability.status,
    "available"
  );
});

test("Conserva la precipitación válida igual a cero de mock", async () => {
  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "mock"
    })
  });

  const snapshot =
    await dependencies.weatherService
      .getLatestSnapshot();

  assert.equal(
    snapshot.reading.measurements.rainfall,
    0
  );

  assert.equal(
    snapshot.reading.quality.rainfall,
    "valid"
  );

  assert.equal(
    snapshot.reading.metadata.rainfallMode,
    "interval"
  );
});

// ========================================
// DEPENDENCIAS HISTÓRICAS - AGR-007
// ========================================

const historyStations = [
  {
    stationType: "soil",
    repositoryKey: "soilRepository",
    serviceKey: "soilService",
    controllerKey: "soilController",
    variables: 7
  },

  {
    stationType: "weather",
    repositoryKey: "weatherRepository",
    serviceKey: "weatherService",
    controllerKey: "weatherController",
    variables: 6
  }
];

// ========================================
// INTERFACES HISTÓRICAS
// ========================================

for (const station of historyStations) {
  test(`Expone las operaciones históricas de ${station.stationType}`, async () => {
    const { provider } = createTestProvider();

    const dependencies =
      await createDependencies({
        config: createConfig({
          dataSource: "supabase"
        }),

        providerFactory: async () => provider
      });

    assert.equal(
      typeof dependencies[
        station.repositoryKey
      ].getHistoryPage,

      "function"
    );

    assert.equal(
      typeof dependencies[
        station.serviceKey
      ].getHistory,

      "function"
    );

    assert.equal(
      typeof dependencies[
        station.controllerKey
      ].getHistory,

      "function"
    );
  });
}

// ========================================
// PROVEEDOR COMPARTIDO
// ========================================

function createHistoryTestProvider() {
  const calls = [];

  const provider = {
    source: "supabase",

    async getLatest(stationType) {
      calls.push({
        method: "getLatest",
        stationType
      });

      return null;
    },

    async getHistory(stationType, query) {
      calls.push({
        method: "getHistory",
        stationType,
        query
      });

      return [];
    },

    async getHistoryPage(stationType, query) {
      calls.push({
        method: "getHistoryPage",
        stationType,
        query
      });

      return {
        records: [],
        truncated: false
      };
    }
  };

  return {
    provider,
    calls
  };
}

test("Las dependencias históricas reutilizan una sola instancia del proveedor", async () => {
  let factoryCalls = 0;

  const {
    provider,
    calls
  } = createHistoryTestProvider();

  const dependencies =
    await createDependencies({
      config: createConfig({
        dataSource: "supabase"
      }),

      providerFactory: async () => {
        factoryCalls++;

        return provider;
      }
    });

  await dependencies.soilService.getHistory({
    period: "7d",
    limit: 100
  });

  await dependencies.weatherService.getHistory({
    period: "30d",
    limit: 500
  });

  assert.equal(factoryCalls, 1);

  assert.equal(
    dependencies.provider,
    provider
  );

  assert.deepEqual(
    calls.map((call) => ({
      method: call.method,
      stationType: call.stationType,
      limit: call.query.limit
    })),

    [
      {
        method: "getHistoryPage",
        stationType: "soil",
        limit: 100
      },

      {
        method: "getHistoryPage",
        stationType: "weather",
        limit: 500
      }
    ]
  );
});

test("La inicialización no realiza consultas históricas", async () => {
  const {
    provider,
    calls
  } = createHistoryTestProvider();

  await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.equal(calls.length, 0);
});

// ========================================
// VALIDACIONES SIN CONSULTAS
// ========================================

for (const station of historyStations) {
  test(`Una consulta inválida de ${station.stationType} no accede al proveedor`, async () => {
    const {
      provider,
      calls
    } = createHistoryTestProvider();

    const dependencies =
      await createDependencies({
        config: createConfig({
          dataSource: "supabase"
        }),

        providerFactory: async () => provider
      });

    await assert.rejects(
      () => dependencies[
        station.serviceKey
      ].getHistory({
        limit: 1001
      }),

      (error) =>
        error.name === "ValidationError" &&
        error.code === "INVALID_PARAMETER"
    );

    assert.equal(calls.length, 0);
  });
}

// ========================================
// INTEGRACIÓN CON MOCK REAL
// ========================================

for (const station of historyStations) {
  test(`Integra el historial mock de ${station.stationType}`, async () => {
    const dependencies =
      await createDependencies({
        config: createConfig({
          dataSource: "mock"
        })
      });

    const result =
      await dependencies[
        station.serviceKey
      ].getHistory({
        period: "7d",
        limit: 100
      });

    assert.equal(
      result.data.stationType,
      station.stationType
    );

    assert.equal(
      result.meta.source,
      "mock"
    );

    assert.equal(
      result.data.records.length,
      100
    );

    assert.equal(
      result.meta.returnedCount,
      100
    );

    assert.equal(
      result.meta.truncated,
      true
    );

    assert.equal(
      result.meta.statisticsScope,
      "returned_records"
    );

    assert.equal(
      result.data.statistics.length,
      station.variables
    );

    for (const statistic of result.data.statistics) {
      assert.equal(
        statistic.validCount +
        statistic.discardedCount,

        100
      );
    }
  });
}

// ========================================
// INDEPENDENCIA ENTRE ESTACIONES
// ========================================

test("Un error histórico de suelo no afecta el historial meteorológico", async () => {
  const {
    provider
  } = createHistoryTestProvider();

  const expectedError = new ProviderError(
    "CONNECTION_ERROR",
    "Error de suelo simulado."
  );

  provider.getHistoryPage = async (
    stationType
  ) => {
    if (stationType === "soil") {
      throw expectedError;
    }

    return {
      records: [],
      truncated: false
    };
  };

  const dependencies =
    await createDependencies({
      config: createConfig({
        dataSource: "supabase"
      }),

      providerFactory: async () => provider
    });

  const [soil, weather] =
    await Promise.allSettled([
      dependencies.soilService.getHistory(),

      dependencies.weatherService.getHistory()
    ]);

  assert.equal(
    soil.status,
    "rejected"
  );

  assert.equal(
    soil.reason,
    expectedError
  );

  assert.equal(
    weather.status,
    "fulfilled"
  );

  assert.equal(
    weather.value.meta.returnedCount,
    0
  );

  assert.equal(
    weather.value.meta.truncated,
    false
  );
});

test("Un error histórico meteorológico no afecta el historial de suelo", async () => {
  const {
    provider
  } = createHistoryTestProvider();

  const expectedError = new ProviderError(
    "CONNECTION_ERROR",
    "Error meteorológico simulado."
  );

  provider.getHistoryPage = async (
    stationType
  ) => {
    if (stationType === "weather") {
      throw expectedError;
    }

    return {
      records: [],
      truncated: false
    };
  };

  const dependencies =
    await createDependencies({
      config: createConfig({
        dataSource: "supabase"
      }),

      providerFactory: async () => provider
    });

  const [soil, weather] =
    await Promise.allSettled([
      dependencies.soilService.getHistory(),

      dependencies.weatherService.getHistory()
    ]);

  assert.equal(
    soil.status,
    "fulfilled"
  );

  assert.equal(
    soil.value.meta.returnedCount,
    0
  );

  assert.equal(
    weather.status,
    "rejected"
  );

  assert.equal(
    weather.reason,
    expectedError
  );
});

// ========================================
// INDEPENDENCIA ENTRE ÚLTIMA MEDICIÓN
// E HISTORIAL
// ========================================

test("Consultar la última medición no recupera el historial", async () => {
  const {
    provider,
    calls
  } = createHistoryTestProvider();

  const dependencies =
    await createDependencies({
      config: createConfig({
        dataSource: "supabase"
      }),

      providerFactory: async () => provider
    });

  await dependencies.soilService
    .getLatestSnapshot();

  await dependencies.weatherService
    .getLatestSnapshot();

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "soil"
    },

    {
      method: "getLatest",
      stationType: "weather"
    }
  ]);
});

test("Consultar el historial no recupera la última medición", async () => {
  const {
    provider,
    calls
  } = createHistoryTestProvider();

  const dependencies =
    await createDependencies({
      config: createConfig({
        dataSource: "supabase"
      }),

      providerFactory: async () => provider
    });

  await dependencies.soilService.getHistory();

  await dependencies.weatherService.getHistory();

  assert.equal(calls.length, 2);

  assert.ok(
    calls.every(
      (call) =>
        call.method === "getHistoryPage"
    )
  );
});