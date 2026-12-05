import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateStatistics
} from "../../src/services/statistics.service.js";

// ========================================
// CONTRATO ESPERADO DE LAS VARIABLES
// ========================================

const VARIABLES = [
  {
    stationType: "soil",
    variable: "soilTemperature",
    unit: "°C",
    values: [-10, 0, 20],
    invalidValues: [-273.16]
  },

  {
    stationType: "soil",
    variable: "soilMoisture",
    unit: "%",
    values: [0, 40, 100],
    invalidValues: [-1, 101]
  },

  {
    stationType: "soil",
    variable: "ph",
    unit: null,
    values: [0, 7, 14],
    invalidValues: [-0.1, 14.1]
  },

  {
    stationType: "soil",
    variable: "electricalConductivity",
    unit: "dS/m",
    values: [0, 1.5, 3],
    invalidValues: [-0.1]
  },

  {
    stationType: "soil",
    variable: "nitrogen",
    unit: "mg/kg",
    values: [0, 30, 60],
    invalidValues: [-1]
  },

  {
    stationType: "soil",
    variable: "phosphorus",
    unit: "mg/kg",
    values: [0, 40, 80],
    invalidValues: [-1]
  },

  {
    stationType: "soil",
    variable: "potassium",
    unit: "mg/kg",
    values: [0, 50, 100],
    invalidValues: [-1]
  },

  {
    stationType: "weather",
    variable: "airTemperature",
    unit: "°C",
    values: [-10, 20, 30],
    invalidValues: [-273.16]
  },

  {
    stationType: "weather",
    variable: "airHumidity",
    unit: "%",
    values: [0, 50, 100],
    invalidValues: [-1, 101]
  },

  {
    stationType: "weather",
    variable: "windSpeed",
    unit: "km/h",
    values: [0, 10, 30],
    invalidValues: [-1]
  },

  {
    stationType: "weather",
    variable: "windDirection",
    unit: "°",
    values: [0, 10, 350],
    invalidValues: [-1, 360, 361],
    circular: true
  },

  {
    stationType: "weather",
    variable: "rainfall",
    unit: "mm",
    values: [0, 2, 4],
    invalidValues: [-0.1]
  },

  {
    stationType: "weather",
    variable: "luminosity",
    unit: "lx",
    values: [0, 1000, 30000],
    invalidValues: [-1]
  }
];

const STATION_TYPES = [
  "soil",
  "weather"
];

// ========================================
// REGISTROS NORMALIZADOS
// ========================================

function createReading(stationType) {
  const variables = VARIABLES.filter(
    (item) =>
      item.stationType === stationType
  );

  return {
    stationType,

    measurements: Object.fromEntries(
      variables.map((item) => [
        item.variable,
        item.values[1]
      ])
    ),

    units: Object.fromEntries(
      variables.map((item) => [
        item.variable,
        item.unit
      ])
    ),

    quality: Object.fromEntries(
      variables.map((item) => [
        item.variable,
        "valid"
      ])
    )
  };
}

function createVariableReading(
  definition,
  value,
  quality = "valid"
) {
  const {
    stationType,
    variable
  } = definition;

  const reading = createReading(
    stationType
  );

  reading.measurements[variable] = value;
  reading.quality[variable] = quality;

  return reading;
}

function calculateVariable(
  definition,
  records
) {
  const statistics = calculateStatistics({
    stationType: definition.stationType,
    records
  });

  const statistic = statistics.find(
    (item) =>
      item.variable === definition.variable
  );

  assert.ok(statistic);

  return statistic;
}

// ========================================
// FUNCIONES DE COMPROBACIÓN
// ========================================

function assertAlmostEqual(actual, expected) {
  assert.ok(Number.isFinite(actual));

  const tolerance =
    1e-10 * Math.max(1, Math.abs(expected));

  assert.ok(
    Math.abs(actual - expected) <= tolerance,

    `Esperado: ${expected}; recibido: ${actual}`
  );
}

function assertStatistics(
  statistic,
  definition,
  validValues,
  discardedCount
) {
  const validCount = validValues.length;

  const notApplicable =
    definition.circular || validCount === 0;

  assert.equal(
    statistic.variable,
    definition.variable
  );

  assert.equal(
    statistic.unit,
    definition.unit
  );

  assert.equal(
    statistic.validCount,
    validCount
  );

  assert.equal(
    statistic.discardedCount,
    discardedCount
  );

  if (notApplicable) {
    assert.equal(statistic.min, null);
    assert.equal(statistic.max, null);
    assert.equal(statistic.average, null);
  } else {
    assert.equal(
      statistic.min,
      Math.min(...validValues)
    );

    assert.equal(
      statistic.max,
      Math.max(...validValues)
    );

    const expectedAverage =
      validValues.reduce(
        (sum, value) => sum + value,
        0
      ) / validCount;

    assertAlmostEqual(
      statistic.average,
      expectedAverage
    );
  }
}

// ========================================
// ESTRUCTURA DEL CONTRATO
// ========================================

const STATISTICS_KEYS = [
  "variable",
  "unit",
  "min",
  "max",
  "average",
  "validCount",
  "discardedCount"
].sort();

for (const stationType of STATION_TYPES) {
  test(`${stationType}: conserva el contrato VariableStatistics`, () => {
    const records = [
      createReading(stationType)
    ];

    const statistics = calculateStatistics({
      stationType,
      records
    });

    const expectedVariables = VARIABLES
      .filter((item) =>
        item.stationType === stationType
      )
      .map((item) => item.variable);

    assert.deepEqual(
      statistics.map(
        (item) => item.variable
      ),

      expectedVariables
    );

    for (const statistic of statistics) {
      assert.deepEqual(
        Object.keys(statistic).sort(),
        STATISTICS_KEYS
      );
    }
  });

  test(`${stationType}: historial vacío devuelve estadísticas vacías`, () => {
    assert.deepEqual(
      calculateStatistics({
        stationType,
        records: []
      }),

      []
    );
  });
}

// ========================================
// PRUEBAS PARAMETRIZADAS POR VARIABLE
// ========================================

for (const definition of VARIABLES) {
  const {
    stationType,
    variable,
    values,
    invalidValues
  } = definition;

  const prefix =
    `${stationType}/${variable}`;

  // ========================================
  // CÁLCULOS BÁSICOS
  // ========================================

  test(`${prefix}: calcula estadísticas con valores conocidos`, () => {
    const records = values.map(
      (value) =>
        createVariableReading(
          definition,
          value
        )
    );

    assertStatistics(
      calculateVariable(definition, records),
      definition,
      values,
      0
    );
  });

  test(`${prefix}: una sola medición válida`, () => {
    const value = values[1];

    const records = [
      createVariableReading(
        definition,
        value
      )
    ];

    assertStatistics(
      calculateVariable(definition, records),
      definition,
      [value],
      0
    );
  });

  test(`${prefix}: mediciones repetidas`, () => {
    const value = values[1];

    const repeated = [
      value,
      value,
      value
    ];

    const records = repeated.map(
      (item) =>
        createVariableReading(
          definition,
          item
        )
    );

    assertStatistics(
      calculateVariable(definition, records),
      definition,
      repeated,
      0
    );
  });

  test(`${prefix}: conserva ceros válidos`, () => {
    const records = [
      createVariableReading(definition, 0),
      createVariableReading(definition, 0)
    ];

    assertStatistics(
      calculateVariable(definition, records),
      definition,
      [0, 0],
      0
    );
  });

  test(`${prefix}: conserva cero junto con otros valores`, () => {
    const selected = [
      0,
      values[1],
      values[2]
    ];

    const records = selected.map(
      (value) =>
        createVariableReading(
          definition,
          value
        )
    );

    assertStatistics(
      calculateVariable(definition, records),
      definition,
      selected,
      0
    );
  });

  // ========================================
  // CALIDAD DE MEDICIONES
  // ========================================

  for (const [name, quality] of [
    ["faltante", "missing"],
    ["inválida", "invalid"],
    ["desconocida", "unknown"],
    ["nula", null],
    ["undefined", undefined]
  ]) {
    test(`${prefix}: descarta calidad ${name}`, () => {
      const valid = createVariableReading(
        definition,
        values[1]
      );

      const invalid = createVariableReading(
        definition,
        values[2]
      );

      invalid.quality[variable] = quality;

      assertStatistics(
        calculateVariable(
          definition,
          [valid, invalid]
        ),

        definition,
        [values[1]],
        1
      );
    });
  }

  // ========================================
  // TIPOS Y VALORES INCORRECTOS
  // ========================================

  for (const [name, value] of [
    ["null", null],
    ["undefined", undefined],
    ["cadena", "10"],
    ["cadena vacía", ""],
    ["booleano verdadero", true],
    ["booleano falso", false],
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["Infinity negativo", -Infinity],
    ["objeto", {}],
    ["arreglo", [10]]
  ]) {
    test(`${prefix}: descarta valor ${name}`, () => {
      const records = [
        createVariableReading(
          definition,
          values[1]
        ),

        createVariableReading(
          definition,
          value
        )
      ];

      assertStatistics(
        calculateVariable(definition, records),
        definition,
        [values[1]],
        1
      );
    });
  }

  // ========================================
  // LÍMITES TÉCNICOS
  // ========================================

  for (const value of invalidValues) {
    test(`${prefix}: descarta valor fuera de rango ${value}`, () => {
      const records = [
        createVariableReading(
          definition,
          values[1]
        ),

        createVariableReading(
          definition,
          value
        )
      ];

      assertStatistics(
        calculateVariable(definition, records),
        definition,
        [values[1]],
        1
      );
    });
  }

  // ========================================
  // UNIDADES INCOMPATIBLES
  // ========================================

  for (const [name, unit] of [
    ["unidad incorrecta", "incompatible"],
    ["unidad vacía", ""],
    ["unidad numérica", 10],
    ["unidad undefined", undefined]
  ]) {
    test(`${prefix}: descarta ${name}`, () => {
      const valid = createVariableReading(
        definition,
        values[1]
      );

      const invalid = createVariableReading(
        definition,
        values[2]
      );

      invalid.units[variable] = unit;

      assertStatistics(
        calculateVariable(
          definition,
          [valid, invalid]
        ),

        definition,
        [values[1]],
        1
      );
    });
  }

  // ========================================
  // PROPIEDADES AUSENTES
  // ========================================

  for (const property of [
    "measurements",
    "units",
    "quality"
  ]) {
    test(`${prefix}: descarta variable ausente en ${property}`, () => {
      const valid = createVariableReading(
        definition,
        values[1]
      );

      const invalid = createVariableReading(
        definition,
        values[2]
      );

      delete invalid[property][variable];

      assertStatistics(
        calculateVariable(
          definition,
          [valid, invalid]
        ),

        definition,
        [values[1]],
        1
      );
    });
  }

  // ========================================
  // SIN VALORES UTILIZABLES
  // ========================================

  test(`${prefix}: todos los registros faltantes`, () => {
    const records = Array.from(
      { length: 3 },

      () => createVariableReading(
        definition,
        null,
        "missing"
      )
    );

    assertStatistics(
      calculateVariable(definition, records),
      definition,
      [],
      3
    );
  });

  test(`${prefix}: todos los registros inválidos`, () => {
    const records = Array.from(
      { length: 3 },

      () => createVariableReading(
        definition,
        null,
        "invalid"
      )
    );

    assertStatistics(
      calculateVariable(definition, records),
      definition,
      [],
      3
    );
  });

  test(`${prefix}: combina valores válidos, faltantes e inválidos`, () => {
    const records = [
      ...values.map(
        (value) =>
          createVariableReading(
            definition,
            value
          )
      ),

      createVariableReading(
        definition,
        null,
        "missing"
      ),

      createVariableReading(
        definition,
        null,
        "invalid"
      )
    ];

    assertStatistics(
      calculateVariable(definition, records),
      definition,
      values,
      2
    );
  });

  // ========================================
  // INDEPENDENCIA DE LOS RESULTADOS
  // ========================================

  test(`${prefix}: no modifica los registros originales`, () => {
    const records = values.map(
      (value) =>
        createVariableReading(
          definition,
          value
        )
    );

    const original = structuredClone(records);

    calculateVariable(
      definition,
      records
    );

    assert.deepEqual(
      records,
      original
    );
  });
}

// ========================================
// LÍMITES ESPECÍFICOS DE TEMPERATURA
// ========================================

for (const definition of VARIABLES.filter(
  (item) =>
    item.variable === "soilTemperature" ||
    item.variable === "airTemperature"
)) {
  test(`${definition.variable}: acepta límite inferior técnico`, () => {
    const records = [
      createVariableReading(
        definition,
        -273.15
      )
    ];

    assertStatistics(
      calculateVariable(definition, records),
      definition,
      [-273.15],
      0
    );
  });
}

// ========================================
// PH SIN UNIDAD
// ========================================

test("Acepta null como unidad explícita del pH", () => {
  const definition = VARIABLES.find(
    (item) => item.variable === "ph"
  );

  const reading = createVariableReading(
    definition,
    7
  );

  assert.equal(reading.units.ph, null);

  assertStatistics(
    calculateVariable(
      definition,
      [reading]
    ),

    definition,
    [7],
    0
  );
});

test("No confunde ausencia de unidad con unidad null del pH", () => {
  const definition = VARIABLES.find(
    (item) => item.variable === "ph"
  );

  const reading = createVariableReading(
    definition,
    7
  );

  delete reading.units.ph;

  assertStatistics(
    calculateVariable(
      definition,
      [reading]
    ),

    definition,
    [],
    1
  );
});

// ========================================
// DIRECCIÓN DEL VIENTO
// ========================================

const directionDefinition = VARIABLES.find(
  (item) =>
    item.variable === "windDirection"
);

for (const values of [
  [350, 10],
  [90, 270],
  [0, 180],
  [359.999, 0],
  [0, 90, 180, 270]
]) {
  test(`Dirección del viento: no calcula promedio de ${values.join(", ")}`, () => {
    const records = values.map(
      (value) =>
        createVariableReading(
          directionDefinition,
          value
        )
    );

    assertStatistics(
      calculateVariable(
        directionDefinition,
        records
      ),

      directionDefinition,
      values,
      0
    );
  });
}

// ========================================
// PRECIPITACIÓN
// ========================================

const rainfallDefinition = VARIABLES.find(
  (item) =>
    item.variable === "rainfall"
);

for (const rainfallMode of [
  "unknown",
  "interval"
]) {
  test(`Precipitación: no genera acumulados en modo ${rainfallMode}`, () => {
    const values = [2, 4, 6];

    const records = values.map(
      (value) => {
        const reading =
          createVariableReading(
            rainfallDefinition,
            value
          );

        reading.metadata = {
          rainfallMode,
          rainfallLastHour: 50,
          rainfallLastDay: 100
        };

        return reading;
      }
    );

    const original = structuredClone(records);

    const statistics = calculateStatistics({
      stationType: "weather",
      records
    });

    const rainfall = statistics.find(
      (item) =>
        item.variable === "rainfall"
    );

    assertStatistics(
      rainfall,
      rainfallDefinition,
      values,
      0
    );

    assert.deepEqual(
      Object.keys(rainfall).sort(),
      STATISTICS_KEYS
    );

    assert.equal(
      statistics.some(
        (item) =>
          item.variable === "rainfallLastHour" ||
          item.variable === "rainfallLastDay"
      ),

      false
    );

    assert.deepEqual(
      records,
      original
    );
  });
}

// ========================================
// ESTABILIDAD NUMÉRICA
// ========================================

const luminosityDefinition = VARIABLES.find(
  (item) =>
    item.variable === "luminosity"
);

for (const count of [
  2,
  10,
  100,
  1000
]) {
  test(`Promedio finito con ${count} valores máximos de JavaScript`, () => {
    const records = Array.from(
      { length: count },

      () => createVariableReading(
        luminosityDefinition,
        Number.MAX_VALUE
      )
    );

    const statistic = calculateVariable(
      luminosityDefinition,
      records
    );

    assert.equal(
      statistic.min,
      Number.MAX_VALUE
    );

    assert.equal(
      statistic.max,
      Number.MAX_VALUE
    );

    assert.equal(
      statistic.average,
      Number.MAX_VALUE
    );

    assert.equal(
      statistic.validCount,
      count
    );
  });
}

test("Calcula correctamente el promedio de temperaturas positivas y negativas", () => {
  const definition = VARIABLES.find(
    (item) =>
      item.variable === "airTemperature"
  );

  const values = [-10, -5, 0, 5, 10];

  const records = values.map(
    (value) =>
      createVariableReading(
        definition,
        value
      )
  );

  assertStatistics(
    calculateVariable(definition, records),
    definition,
    values,
    0
  );
});

// ========================================
// ALCANCE DE LAS ESTADÍSTICAS
// ========================================

for (const stationType of STATION_TYPES) {
  for (const count of [
    1,
    5,
    100,
    288,
    500,
    1000
  ]) {
    test(`${stationType}: estadísticas sobre ${count} registros devueltos`, () => {
      const records = Array.from(
        { length: count },

        () => createReading(stationType)
      );

      const statistics = calculateStatistics({
        stationType,
        records
      });

      for (const statistic of statistics) {
        assert.equal(
          statistic.validCount,
          count
        );

        assert.equal(
          statistic.discardedCount,
          0
        );

        assert.equal(
          statistic.validCount +
          statistic.discardedCount,

          count
        );
      }
    });
  }

  test(`${stationType}: cada variable tiene contadores independientes`, () => {
    const records = [
      createReading(stationType),
      createReading(stationType),
      createReading(stationType)
    ];

    const variable =
      Object.keys(records[0].measurements)[0];

    records[0].measurements[variable] = null;
    records[0].quality[variable] = "missing";

    const statistics = calculateStatistics({
      stationType,
      records
    });

    for (const statistic of statistics) {
      if (statistic.variable === variable) {
        assert.equal(statistic.validCount, 2);
        assert.equal(statistic.discardedCount, 1);
      } else {
        assert.equal(statistic.validCount, 3);
        assert.equal(statistic.discardedCount, 0);
      }
    }
  });

  test(`${stationType}: devuelve resultados independientes`, () => {
    const records = [
      createReading(stationType)
    ];

    const first = calculateStatistics({
      stationType,
      records
    });

    const second = calculateStatistics({
      stationType,
      records
    });

    const original = structuredClone(second);

    first[0].average = 999;
    first[0].validCount = 0;

    assert.deepEqual(
      second,
      original
    );
  });
}

// ========================================
// ENTRADAS INCORRECTAS
// ========================================

for (const stationType of [
  undefined,
  null,
  "",
  "unknown",
  "SOIL",
  "constructor",
  "toString",
  123,
  {},
  []
]) {
  test(`Rechaza tipo de estación: ${String(stationType)}`, () => {
    assert.throws(
      () => calculateStatistics({
        stationType,
        records: []
      }),

      TypeError
    );
  });
}

for (const stationType of STATION_TYPES) {
  for (const [name, records] of [
    ["undefined", undefined],
    ["null", null],
    ["objeto", {}],
    ["cadena", "invalid"],
    ["número", 123],
    ["booleano", true]
  ]) {
    test(`${stationType}: rechaza historial como ${name}`, () => {
      assert.throws(
        () => calculateStatistics({
          stationType,
          records
        }),

        TypeError
      );
    });
  }

  const otherStation =
    stationType === "soil"
      ? "weather"
      : "soil";

  const invalidReadings = [
    ["registro nulo", null],
    ["registro undefined", undefined],
    ["registro como cadena", "invalid"],
    ["registro como arreglo", []],
    ["registro vacío", {}],
    ["otra estación", createReading(otherStation)],

    [
      "mediciones nulas",
      {
        ...createReading(stationType),
        measurements: null
      }
    ],

    [
      "unidades nulas",
      {
        ...createReading(stationType),
        units: null
      }
    ],

    [
      "calidad nula",
      {
        ...createReading(stationType),
        quality: null
      }
    ],

    [
      "mediciones como arreglo",
      {
        ...createReading(stationType),
        measurements: []
      }
    ],

    [
      "unidades como arreglo",
      {
        ...createReading(stationType),
        units: []
      }
    ],

    [
      "calidad como arreglo",
      {
        ...createReading(stationType),
        quality: []
      }
    ]
  ];

  for (const [name, reading] of invalidReadings) {
    test(`${stationType}: rechaza ${name}`, () => {
      assert.throws(
        () => calculateStatistics({
          stationType,

          records: [
            createReading(stationType),
            reading
          ]
        }),

        TypeError
      );
    });
  }
}

test("Rechaza llamada sin configuración", () => {
  assert.throws(
    () => calculateStatistics(),
    TypeError
  );
});