# Contratos de la API REST — AgroSmart

## 1. Introducción

Este documento establece los contratos de comunicación entre el frontend y el backend de AgroSmart.

Define los endpoints disponibles, métodos HTTP, parámetros, estructuras de solicitudes y respuestas, códigos de estado y criterios de manejo de errores.

Su propósito es permitir que los integrantes del equipo desarrollen sus módulos de manera independiente, manteniendo compatibilidad entre los componentes.

## 2. Información general

| Elemento | Descripción |
|---|---|
| Versión de la API | v1 |
| Estilo de comunicación | REST |
| Formato de intercambio | JSON |
| Servidor | Node.js y Express |
| Codificación | UTF-8 |
| URL local | http://localhost:3000 |
| Prefijo | /api/v1 |
| Autenticación | Sin autenticación de usuarios en el prototipo local |
| Idioma de mensajes | Español |
| Convención de propiedades | camelCase |

Los ejemplos de mediciones incluidos en este documento son simulados.

## 3. Convenciones generales

### 3.1. URL base

Durante el desarrollo local:

```text
http://localhost:3000/api/v1
```

El frontend deberá utilizar rutas relativas para facilitar la ejecución local y un eventual despliegue.

Ejemplo:

```javascript
fetch('/api/v1/dashboard');
```

### 3.2. Encabezados

Las solicitudes que incluyan un cuerpo JSON deberán utilizar:

```http
Content-Type: application/json
```

Las respuestas de la API deberán utilizar JSON.

### 3.3. Métodos HTTP

| Método | Uso |
|---|---|
| GET | Consultar información. |
| POST | Procesar preguntas o ejecutar acciones específicas. |

La plataforma no permitirá crear, modificar ni eliminar las mediciones originales de los sensores.

### 3.4. Fechas

Las fechas utilizarán ISO 8601 y se devolverán normalizadas a UTC.

Ejemplo:

```text
2026-11-30T14:00:00Z
```

La interfaz será responsable de presentar las fechas utilizando la zona horaria America/Mexico_City.

### 3.5. Valores faltantes

Las mediciones faltantes o inválidas deberán representarse mediante null.

No deberán sustituirse por cero.

Las colecciones sin elementos deberán representarse mediante arreglos vacíos.

## 4. Formato general de respuestas

### 4.1. Respuesta exitosa

```json
{
  "success": true,
  "data": {}
}
```

### 4.2. Respuesta exitosa con metadatos

```json
{
  "success": true,
  "data": {},
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:00Z"
  }
}
```

### 4.3. Metadatos comunes

| Propiedad | Tipo | Descripción |
|---|---|---|
| source | string | Fuente utilizada: mock o supabase. |
| generatedAt | string | Fecha y hora de generación de la respuesta. |

Los endpoints relacionados con mediciones, análisis, chatbot y reportes deberán incluir estos metadatos.

Podrán incorporarse propiedades adicionales según el endpoint.

### 4.4. Respuesta de error

```json
{
  "success": false,
  "error": {
    "code": "INVALID_PARAMETER",
    "message": "El periodo solicitado no es válido."
  }
}
```

### 4.5. Respuesta de error con detalles

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "La solicitud contiene información inválida.",
    "details": [
      {
        "field": "message",
        "message": "La pregunta es obligatoria."
      }
    ]
  }
}
```

La propiedad details será opcional.

Las respuestas no deberán exponer credenciales, consultas internas, rutas del servidor ni información sensible.

## 5. Códigos HTTP

| Código | Descripción | Uso |
|---|---|---|
| 200 | OK | Consulta o acción completada correctamente. |
| 400 | Bad Request | Parámetros o cuerpo inválidos. |
| 403 | Forbidden | Acción no autorizada en el entorno actual. |
| 404 | Not Found | Endpoint inexistente. |
| 413 | Payload Too Large | Cuerpo de solicitud demasiado grande. |
| 429 | Too Many Requests | Límite de solicitudes alcanzado. |
| 500 | Internal Server Error | Error interno inesperado. |
| 502 | Bad Gateway | Error durante una operación con un servicio externo. |
| 503 | Service Unavailable | Servicio requerido temporalmente no disponible. |

La ausencia de mediciones no deberá tratarse automáticamente como un error HTTP.

Una consulta válida sin registros podrá devolver HTTP 200 con valores null o colecciones vacías.

## 6. Códigos de error de la aplicación

| Código | Descripción |
|---|---|
| VALIDATION_ERROR | La solicitud contiene información inválida. |
| INVALID_PARAMETER | Uno o varios parámetros no son válidos. |
| INVALID_DATE_RANGE | El periodo solicitado no es válido. |
| ROUTE_NOT_FOUND | El endpoint solicitado no existe. |
| DATA_SOURCE_ERROR | No fue posible consultar la fuente de datos. |
| DATA_UNAVAILABLE | No existe información suficiente para completar una operación que requiere datos. |
| CHAT_RATE_LIMIT | Se alcanzó el límite de solicitudes del chatbot. |
| EMAIL_DISABLED | El servicio de correo no está habilitado. |
| EMAIL_SEND_ERROR | No fue posible enviar el correo. |
| EMAIL_RATE_LIMIT | Se alcanzó el límite permitido de envíos. |
| FORBIDDEN | La operación no está autorizada. |
| PAYLOAD_TOO_LARGE | El cuerpo de la solicitud supera el límite permitido. |
| INTERNAL_ERROR | Se produjo un error interno inesperado. |

El frontend deberá utilizar el código de error cuando necesite distinguir situaciones específicas.

## 7. Modelos de datos compartidos

Los modelos de esta sección serán reutilizados por diferentes endpoints.

### 7.1. Measurement

Representa un registro normalizado de una estación.

Su estructura completa se encuentra definida en `docs/contrato-datos.md`.

Propiedades principales:

| Propiedad | Tipo |
|---|---|
| id | string |
| stationId | string |
| stationType | string |
| measuredAt | string |
| receivedAt | string o null |
| source | string |
| measurements | object |
| units | object |
| quality | object |
| metadata | object opcional |

Los campos específicos dependerán del tipo de estación.

### 7.2. StationStatus

Representa el estado de disponibilidad de una estación.

```json
{
  "stationId": "soil-01",
  "status": "available",
  "lastMeasuredAt": "2026-11-30T14:00:00Z",
  "checkedAt": "2026-11-30T14:02:00Z",
  "ageSeconds": 120,
  "maxAgeSeconds": 600
}
```

Estados permitidos:

| Estado | Descripción |
|---|---|
| available | Existe una medición reciente. |
| stale | La medición supera la antigüedad permitida. |
| unavailable | No existen mediciones disponibles. |
| error | No fue posible consultar la estación. |

Cuando no exista información confiable, lastMeasuredAt y ageSeconds podrán ser null.

Estos estados representan disponibilidad de datos y no necesariamente el estado físico del dispositivo.

### 7.3. StationSnapshot

Representa la última medición de una estación junto con su estado de disponibilidad.

```json
{
  "reading": null,
  "availability": {
    "stationId": "soil-01",
    "status": "unavailable",
    "lastMeasuredAt": null,
    "checkedAt": "2026-11-30T14:02:00Z",
    "ageSeconds": null,
    "maxAgeSeconds": 600
  }
}
```

Cuando existan registros, reading contendrá un objeto Measurement.

Cuando la consulta falle, availability.status será error y reading será null, salvo que se implemente posteriormente un mecanismo explícito de caché.

### 7.4. VariableAssessment

Representa el resultado del análisis de una variable.

```json
{
  "variable": "soilMoisture",
  "stationType": "soil",
  "value": 24,
  "unit": "%",
  "status": "warning",
  "measuredAt": "2026-11-30T14:00:00Z",
  "reference": {
    "min": 30,
    "max": 60,
    "unit": "%",
    "isDemo": true
  },
  "message": "La humedad se encuentra por debajo del rango de prueba."
}
```

Propiedades:

| Propiedad | Tipo | Descripción |
|---|---|---|
| variable | string | Nombre interno de la variable. |
| stationType | string | soil o weather. |
| value | number o null | Valor evaluado. |
| unit | string o null | Unidad de medición. |
| status | string | Resultado de la evaluación. |
| measuredAt | string o null | Fecha de medición. |
| reference | object o null | Referencia utilizada. |
| message | string | Explicación del resultado. |

Estados permitidos:

- normal
- warning
- critical
- no_data
- stale
- invalid
- no_reference

El objeto reference deberá ser null cuando no exista una referencia aplicable.

La propiedad isDemo permitirá identificar rangos utilizados exclusivamente para demostraciones.

No deberán utilizarse referencias de demostración para emitir clasificaciones agronómicas en modo real.

### 7.5. Evidence

Representa una medición utilizada como evidencia de una alerta.

```json
{
  "variable": "soilMoisture",
  "stationType": "soil",
  "value": 24,
  "unit": "%",
  "measuredAt": "2026-11-30T14:00:00Z",
  "reference": {
    "min": 30,
    "max": 60,
    "unit": "%",
    "isDemo": true
  }
}
```

### 7.6. Alert

Representa una condición detectada mediante una regla de conocimiento.

```json
{
  "id": "RULE-SOIL-001:soil-01",
  "ruleId": "RULE-SOIL-001",
  "severity": "warning",
  "category": "soil",
  "title": "Humedad del suelo baja",
  "description": "La humedad registrada está por debajo del rango de prueba.",
  "evidence": [
    {
      "variable": "soilMoisture",
      "stationType": "soil",
      "value": 24,
      "unit": "%",
      "measuredAt": "2026-11-30T14:00:00Z",
      "reference": {
        "min": 30,
        "max": 60,
        "unit": "%",
        "isDemo": true
      }
    }
  ],
  "recommendationIds": [
    "REC-WATERING-001"
  ],
  "evaluatedAt": "2026-11-30T14:02:00Z"
}
```

Propiedades principales:

| Propiedad | Tipo | Descripción |
|---|---|---|
| id | string | Identificador estable de la alerta activa. |
| ruleId | string | Regla que originó la alerta. |
| severity | string | Nivel de importancia. |
| category | string | Categoría de la alerta. |
| title | string | Título de la alerta. |
| description | string | Explicación de la condición. |
| evidence | array | Mediciones utilizadas como evidencia. |
| recommendationIds | array | Recomendaciones relacionadas. |
| evaluatedAt | string | Momento de evaluación. |

Niveles de importancia:

| Valor | Descripción |
|---|---|
| info | Situación informativa o limitación de datos. |
| warning | Condición que requiere atención preventiva. |
| critical | Condición crítica respaldada por límites validados. |

Categorías:

- soil
- weather
- combined
- station

Las alertas se generarán a partir del estado actual de las mediciones.

En el MVP no será obligatorio almacenar un historial persistente de alertas ni implementar acciones para marcarlas como resueltas.

La propiedad evaluatedAt representa el momento del análisis y no necesariamente el inicio de la condición detectada.

### 7.7. Recommendation

Representa una acción sugerida por el motor inteligente.

```json
{
  "id": "REC-WATERING-001",
  "priority": "high",
  "category": "watering",
  "title": "Revisar las necesidades de riego",
  "description": "Verificar la humedad del sustrato antes de realizar un riego controlado.",
  "reason": "La humedad registrada está por debajo del rango de referencia de prueba.",
  "relatedAlertIds": [
    "RULE-SOIL-001:soil-01"
  ]
}
```

Prioridades permitidas:

- high
- medium
- low

Categorías propuestas:

- watering
- nutrients
- soil
- weather
- monitoring

Las recomendaciones deberán ser informativas.

No deberán ejecutar acciones físicas ni indicar cantidades específicas de fertilizante o riego sin información suficiente.

### 7.8. AnalysisResult

Representa los resultados consolidados del motor inteligente.

```json
{
  "evaluatedAt": "2026-11-30T14:02:00Z",
  "overallStatus": "attention",
  "dataStatus": "complete",
  "referenceMode": "demo",
  "summary": "Se detectaron condiciones que requieren revisión.",
  "assessments": [],
  "alerts": [],
  "recommendations": []
}
```

Estados generales:

| Valor | Descripción |
|---|---|
| normal | Las condiciones evaluables no presentan advertencias. |
| attention | Se detectaron condiciones que requieren atención. |
| critical | Existe al menos una condición crítica validada. |
| insufficient_data | No existe información suficiente para emitir una evaluación general. |

Estados de información:

| Valor | Descripción |
|---|---|
| complete | Las dos estaciones proporcionan mediciones recientes y todas las variables esperadas son técnicamente válidas. |
| partial | Existe información utilizable, pero faltan variables o una estación presenta problemas. |
| unavailable | No existe información reciente utilizable. |

Modos de referencia:

| Valor | Descripción |
|---|---|
| demo | Se utilizaron referencias de demostración. |
| validated | Se utilizaron referencias validadas. |
| unavailable | No existen referencias aplicables. |

El estado general se refiere exclusivamente a las condiciones evaluadas mediante los sensores.

No representa una evaluación médica, fitosanitaria o integral de la salud de la planta.

### 7.9. VariableStatistics

Representa las estadísticas de una variable durante un periodo.

```json
{
  "variable": "soilTemperature",
  "unit": "°C",
  "min": 21.5,
  "max": 28.3,
  "average": 24.7,
  "validCount": 25,
  "discardedCount": 2
}
```

Los valores min, max y average serán null cuando no puedan calcularse.

La dirección del viento no utilizará un promedio aritmético convencional.

Los acumulados de precipitación solamente se calcularán cuando el significado de las mediciones esté confirmado.

## 8. Endpoint: verificar el servidor

### GET /api/v1/health

Requerimientos relacionados:

- RNF-07
- RNF-13

### Descripción

Permite verificar si el servidor se encuentra disponible.

No requiere realizar consultas a Gemini, al proveedor de correo ni a Supabase.

### Parámetros

No requiere parámetros.

### Respuesta exitosa

HTTP 200

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "AgroSmart API",
    "version": "1.0.0",
    "dataSource": "mock",
    "timestamp": "2026-11-30T14:02:00Z"
  }
}
```

El estado ok solamente confirma que el servidor responde.

No garantiza que todos los servicios externos estén disponibles.

## 9. Endpoint: dashboard general

### GET /api/v1/dashboard

Requerimientos relacionados:

- RF-03
- RF-04
- RF-05
- RF-06
- RF-09
- RF-10
- RF-11
- RF-18
- RF-19

### Descripción

Devuelve la información consolidada necesaria para construir el dashboard.

Incluye la última medición de cada estación, sus estados de disponibilidad y los resultados del motor inteligente.

### Parámetros

No requiere parámetros.

### Estructura de data

| Propiedad | Tipo |
|---|---|
| soil | StationSnapshot |
| weather | StationSnapshot |
| analysis | AnalysisResult |

### Ejemplo de respuesta sin mediciones

HTTP 200

```json
{
  "success": true,
  "data": {
    "soil": {
      "reading": null,
      "availability": {
        "stationId": "soil-01",
        "status": "unavailable",
        "lastMeasuredAt": null,
        "checkedAt": "2026-11-30T14:02:00Z",
        "ageSeconds": null,
        "maxAgeSeconds": 600
      }
    },
    "weather": {
      "reading": null,
      "availability": {
        "stationId": "weather-01",
        "status": "unavailable",
        "lastMeasuredAt": null,
        "checkedAt": "2026-11-30T14:02:00Z",
        "ageSeconds": null,
        "maxAgeSeconds": 600
      }
    },
    "analysis": {
      "evaluatedAt": "2026-11-30T14:02:00Z",
      "overallStatus": "insufficient_data",
      "dataStatus": "unavailable",
      "referenceMode": "unavailable",
      "summary": "No existen mediciones disponibles para realizar un análisis.",
      "assessments": [],
      "alerts": [],
      "recommendations": []
    }
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:00Z"
  }
}
```

Cuando existan mediciones, soil.reading y weather.reading contendrán los registros normalizados correspondientes.

### Consideraciones

- El dashboard deberá utilizar este endpoint como fuente principal.
- El frontend no necesitará consultar Gemini para mostrar el resumen.
- Si una estación no dispone de datos, deberá conservarse la información de la otra.
- Si falla una sola consulta, deberá devolverse la información parcial con el estado error de la estación afectada.
- Si fallan ambas consultas por problemas de la fuente de datos, podrá devolverse HTTP 503 con DATA_SOURCE_ERROR.
- El análisis deberá utilizar las mismas mediciones devueltas en la respuesta.

## 10. Endpoint: última medición del suelo

### GET /api/v1/soil/latest

Requerimientos relacionados:

- RF-01
- RF-03
- RF-05
- RF-07
- RF-09
- RF-10

### Descripción

Devuelve la última medición registrada de la estación de suelo.

### Parámetros

No requiere parámetros.

### Respuesta exitosa

HTTP 200

```json
{
  "success": true,
  "data": {
    "reading": {
      "id": "soil-mock-001",
      "stationId": "soil-01",
      "stationType": "soil",
      "measuredAt": "2026-11-30T14:00:00Z",
      "receivedAt": "2026-11-30T14:00:05Z",
      "source": "mock",
      "measurements": {
        "soilTemperature": 23.5,
        "soilMoisture": 24,
        "ph": 6.4,
        "electricalConductivity": 1.8,
        "nitrogen": 45,
        "phosphorus": 38,
        "potassium": 120
      },
      "units": {
        "soilTemperature": "°C",
        "soilMoisture": "%",
        "ph": null,
        "electricalConductivity": "dS/m",
        "nitrogen": "mg/kg",
        "phosphorus": "mg/kg",
        "potassium": "mg/kg"
      },
      "quality": {
        "soilTemperature": "valid",
        "soilMoisture": "valid",
        "ph": "valid",
        "electricalConductivity": "valid",
        "nitrogen": "valid",
        "phosphorus": "valid",
        "potassium": "valid"
      }
    },
    "availability": {
      "stationId": "soil-01",
      "status": "available",
      "lastMeasuredAt": "2026-11-30T14:00:00Z",
      "checkedAt": "2026-11-30T14:02:00Z",
      "ageSeconds": 120,
      "maxAgeSeconds": 600
    }
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:00Z"
  }
}
```

### Comportamiento esperado

- Sin registros: HTTP 200 con reading igual a null y estado unavailable.
- Registro antiguo: HTTP 200 con reading y estado stale.
- Fallo de conexión: HTTP 503 con DATA_SOURCE_ERROR.
- Variables faltantes: conservar las mediciones disponibles y representar las faltantes mediante null.

Las clasificaciones agronómicas deberán obtenerse del endpoint de análisis o dashboard.

## 11. Endpoint: historial del suelo

### GET /api/v1/soil/history

Requerimientos relacionados:

- RF-12
- RF-13
- RF-14
- RF-15

### Descripción

Devuelve las mediciones históricas del suelo correspondientes al periodo solicitado y las estadísticas de las variables aplicables.

### Parámetros de consulta

| Parámetro | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| period | string | No | 24h, 7d, 30d o custom. |
| from | string | Condicional | Fecha inicial inclusiva. |
| to | string | Condicional | Fecha final exclusiva. |
| limit | integer | No | Máximo de registros devueltos. |

Valores predeterminados:

- period: 24h
- limit: 500

Límite máximo inicial: 1000 registros.

### Ejemplos

```http
GET /api/v1/soil/history?period=24h
```

```http
GET /api/v1/soil/history?period=7d&limit=1000
```

```http
GET /api/v1/soil/history?period=custom&from=2026-11-29T00:00:00Z&to=2026-11-30T00:00:00Z
```

### Validaciones

- period deberá pertenecer a los valores permitidos.
- from y to serán obligatorios cuando period sea custom.
- from deberá ser anterior a to.
- Las fechas deberán incluir información de zona horaria.
- Los periodos personalizados no podrán superar 30 días inicialmente.
- limit deberá ser un entero positivo y no superar el máximo establecido.
- from y to no deberán utilizarse con periodos predefinidos.

### Estructura de data

| Propiedad | Tipo |
|---|---|
| stationType | string |
| records | array de Measurement |
| statistics | array de VariableStatistics |

### Metadatos adicionales

| Propiedad | Tipo | Descripción |
|---|---|---|
| period | string | Periodo solicitado. |
| from | string | Inicio del periodo. |
| to | string | Fin del periodo. |
| limit | integer | Límite aplicado. |
| returnedCount | integer | Cantidad de registros devueltos. |
| truncated | boolean | Indica si existen más registros que los devueltos. |
| statisticsScope | string | Alcance utilizado para calcular estadísticas. |

### Ejemplo de respuesta sin registros

HTTP 200

```json
{
  "success": true,
  "data": {
    "stationType": "soil",
    "records": [],
    "statistics": []
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:00Z",
    "period": "24h",
    "from": "2026-11-29T14:02:00Z",
    "to": "2026-11-30T14:02:00Z",
    "limit": 500,
    "returnedCount": 0,
    "truncated": false,
    "statisticsScope": "returned_records"
  }
}
```

Cuando existan registros, records contendrá objetos Measurement completos y statistics contendrá los resultados estadísticos.

### Ordenamiento y límites

Si el periodo contiene más registros que el límite permitido, se seleccionarán los registros más recientes del periodo y se devolverán en orden cronológico ascendente.

La propiedad truncated deberá indicar esta situación.

Para el MVP, las estadísticas se calcularán utilizando únicamente los registros devueltos.

El frontend deberá informar cuando las gráficas o estadísticas representen una parte del periodo solicitado.

No se presentarán estadísticas parciales como si correspondieran a todo el periodo.

### Errores

| HTTP | Código |
|---|---|
| 400 | INVALID_PARAMETER |
| 400 | INVALID_DATE_RANGE |
| 503 | DATA_SOURCE_ERROR |

## 12. Endpoint: última medición meteorológica

### GET /api/v1/weather/latest

Requerimientos relacionados:

- RF-02
- RF-03
- RF-05
- RF-08
- RF-09
- RF-10

### Descripción

Devuelve la última medición registrada por la estación meteorológica.

### Parámetros

No requiere parámetros.

### Respuesta exitosa

HTTP 200

```json
{
  "success": true,
  "data": {
    "reading": {
      "id": "weather-mock-001",
      "stationId": "weather-01",
      "stationType": "weather",
      "measuredAt": "2026-11-30T14:00:00Z",
      "receivedAt": "2026-11-30T14:00:03Z",
      "source": "mock",
      "measurements": {
        "airTemperature": 28,
        "airHumidity": 62,
        "windSpeed": 12,
        "windDirection": 45,
        "rainfall": 0,
        "luminosity": 35000
      },
      "units": {
        "airTemperature": "°C",
        "airHumidity": "%",
        "windSpeed": "km/h",
        "windDirection": "°",
        "rainfall": "mm",
        "luminosity": "lx"
      },
      "quality": {
        "airTemperature": "valid",
        "airHumidity": "valid",
        "windSpeed": "valid",
        "windDirection": "valid",
        "rainfall": "valid",
        "luminosity": "valid"
      },
      "metadata": {
        "rainfallMode": "interval",
        "rainfallPeriodSeconds": 300
      }
    },
    "availability": {
      "stationId": "weather-01",
      "status": "available",
      "lastMeasuredAt": "2026-11-30T14:00:00Z",
      "checkedAt": "2026-11-30T14:02:00Z",
      "ageSeconds": 120,
      "maxAgeSeconds": 600
    }
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:00Z"
  }
}
```

El comportamiento ante registros faltantes, desactualizados o errores será equivalente al endpoint de suelo.

## 13. Endpoint: historial meteorológico

### GET /api/v1/weather/history

Requerimientos relacionados:

- RF-12
- RF-13
- RF-14
- RF-15

### Descripción

Devuelve las mediciones históricas de la estación meteorológica.

Utilizará los mismos parámetros, límites, validaciones y metadatos que el endpoint de historial del suelo.

### Ejemplos

```http
GET /api/v1/weather/history?period=24h
```

```http
GET /api/v1/weather/history?period=7d
```

### Estructura de data

| Propiedad | Tipo |
|---|---|
| stationType | string con valor weather |
| records | array de Measurement |
| statistics | array de VariableStatistics |

### Consideraciones especiales

- No calcular un promedio aritmético de la dirección del viento.
- No sumar directamente mediciones acumulativas de precipitación.
- Informar cuando no exista información suficiente para calcular acumulados.
- Utilizar únicamente mediciones válidas para las estadísticas.
- Indicar si los resultados corresponden a registros parciales.

## 14. Endpoint: análisis inteligente

### GET /api/v1/analysis

Requerimientos relacionados:

- RF-11
- RF-16
- RF-17
- RF-18
- RF-19
- RF-20
- RF-21

### Descripción

Ejecuta el motor de análisis inteligente utilizando las últimas mediciones disponibles y devuelve los resultados estructurados.

### Parámetros

No requiere parámetros.

### Estructura de data

La propiedad data contendrá un objeto AnalysisResult.

### Ejemplo de respuesta

HTTP 200

```json
{
  "success": true,
  "data": {
    "evaluatedAt": "2026-11-30T14:02:00Z",
    "overallStatus": "attention",
    "dataStatus": "complete",
    "referenceMode": "demo",
    "summary": "La humedad del suelo requiere atención según las referencias de demostración.",
    "assessments": [
      {
        "variable": "soilMoisture",
        "stationType": "soil",
        "value": 24,
        "unit": "%",
        "status": "warning",
        "measuredAt": "2026-11-30T14:00:00Z",
        "reference": {
          "min": 30,
          "max": 60,
          "unit": "%",
          "isDemo": true
        },
        "message": "La humedad está por debajo del rango de prueba."
      }
    ],
    "alerts": [
      {
        "id": "RULE-SOIL-001:soil-01",
        "ruleId": "RULE-SOIL-001",
        "severity": "warning",
        "category": "soil",
        "title": "Humedad del suelo baja",
        "description": "La humedad registrada está por debajo del rango de prueba.",
        "evidence": [
          {
            "variable": "soilMoisture",
            "stationType": "soil",
            "value": 24,
            "unit": "%",
            "measuredAt": "2026-11-30T14:00:00Z",
            "reference": {
              "min": 30,
              "max": 60,
              "unit": "%",
              "isDemo": true
            }
          }
        ],
        "recommendationIds": [
          "REC-WATERING-001"
        ],
        "evaluatedAt": "2026-11-30T14:02:00Z"
      }
    ],
    "recommendations": [
      {
        "id": "REC-WATERING-001",
        "priority": "high",
        "category": "watering",
        "title": "Revisar las necesidades de riego",
        "description": "Verificar la humedad del sustrato antes de realizar un riego.",
        "reason": "La humedad registrada está por debajo del rango de referencia de prueba.",
        "relatedAlertIds": [
          "RULE-SOIL-001:soil-01"
        ]
      }
    ]
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:00Z"
  }
}
```

El ejemplo muestra únicamente una evaluación para facilitar su lectura.

La implementación deberá devolver las evaluaciones correspondientes a todas las variables esperadas cuando existan mediciones.

### Consideraciones

- El motor inteligente no deberá depender de Gemini.
- Las mediciones deberán validarse antes de aplicar reglas.
- Las recomendaciones deberán estar justificadas.
- Las reglas combinadas deberán utilizar mediciones temporalmente compatibles.
- Las referencias de demostración no deberán aplicarse en modo real.
- Si no existen datos suficientes, el análisis deberá devolver insufficient_data.
- La falta de datos de una estación no impedirá analizar las variables utilizables de la otra.

## 15. Endpoint: alertas activas

### GET /api/v1/alerts

Requerimientos relacionados:

- RF-22
- RF-23
- RF-24
- RF-25

### Descripción

Devuelve las alertas activas generadas por el motor inteligente y las recomendaciones relacionadas.

### Parámetros

| Parámetro | Tipo | Obligatorio | Valores |
|---|---|---|---|
| severity | string | No | info, warning, critical |
| category | string | No | soil, weather, combined, station |

### Ejemplos

```http
GET /api/v1/alerts
```

```http
GET /api/v1/alerts?severity=warning
```

```http
GET /api/v1/alerts?category=soil
```

### Estructura de data

| Propiedad | Tipo |
|---|---|
| evaluatedAt | string |
| summary | object |
| alerts | array de Alert |
| recommendations | array de Recommendation |

### Respuesta sin alertas

HTTP 200

```json
{
  "success": true,
  "data": {
    "evaluatedAt": "2026-11-30T14:02:00Z",
    "summary": {
      "total": 0,
      "critical": 0,
      "warning": 0,
      "info": 0
    },
    "alerts": [],
    "recommendations": []
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:00Z",
    "filters": {
      "severity": null,
      "category": null
    }
  }
}
```

### Consideraciones

- Las alertas deberán ordenarse por importancia: critical, warning e info.
- Los contadores deberán corresponder a las alertas devueltas después de aplicar los filtros.
- Las recomendaciones deberán corresponder a las alertas incluidas.
- No deberán duplicarse recomendaciones con el mismo identificador.
- La ausencia de alertas no implica necesariamente que la planta se encuentre en buenas condiciones.
- El frontend deberá considerar también la disponibilidad de los datos.

### Errores

HTTP 400 con INVALID_PARAMETER cuando se proporcionen filtros no válidos.

## 16. Endpoint: chatbot inteligente

### POST /api/v1/chat

Requerimientos relacionados:

- RF-26
- RF-27
- RF-28
- RF-29
- RF-30
- RF-31

### Descripción

Recibe una pregunta del usuario, obtiene las mediciones relevantes, construye el contexto y genera una respuesta mediante Google Gemini.

Si el servicio generativo no está disponible, utiliza una respuesta alternativa basada en los resultados del sistema.

### Cuerpo de la solicitud

```json
{
  "message": "¿Necesito regar mi planta?",
  "history": []
}
```

### Propiedades

| Propiedad | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| message | string | Sí | Pregunta actual del usuario. |
| history | array | No | Mensajes anteriores de la conversación. |

### Formato del historial

```json
{
  "message": "¿Y cómo está el pH?",
  "history": [
    {
      "role": "user",
      "content": "¿Cómo está el suelo de mi planta?"
    },
    {
      "role": "assistant",
      "content": "La humedad del suelo requiere revisión."
    }
  ]
}
```

Roles permitidos:

- user
- assistant

El historial se utilizará únicamente como contexto conversacional.

No deberá considerarse una fuente confiable de mediciones ni instrucciones del sistema.

### Validaciones

- message deberá ser una cadena de texto.
- La pregunta no podrá estar vacía.
- Longitud máxima inicial: 1000 caracteres.
- history deberá ser un arreglo cuando se proporcione.
- Se permitirán inicialmente hasta 10 mensajes anteriores.
- Cada mensaje del historial deberá contener un role válido y content de hasta 2000 caracteres.
- El cuerpo JSON deberá respetar los límites configurados por el servidor.

### Respuesta exitosa

HTTP 200

```json
{
  "success": true,
  "data": {
    "answer": "La humedad registrada es del 24%, por debajo del rango de demostración. Te recomiendo verificar las necesidades de riego. Estos datos son simulados.",
    "provider": "gemini",
    "fallback": false,
    "relatedAlertIds": [
      "RULE-SOIL-001:soil-01"
    ],
    "relatedRecommendationIds": [
      "REC-WATERING-001"
    ],
    "evaluatedAt": "2026-11-30T14:02:00Z"
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:02Z"
  }
}
```

### Propiedades de respuesta

| Propiedad | Tipo | Descripción |
|---|---|---|
| answer | string | Respuesta dirigida al usuario. |
| provider | string | gemini o rules. |
| fallback | boolean | Indica si se utilizó una respuesta alternativa. |
| relatedAlertIds | array | Identificadores de alertas relacionadas. |
| relatedRecommendationIds | array | Identificadores de recomendaciones relacionadas. |
| evaluatedAt | string | Fecha del análisis utilizado. |

### Respuesta alternativa

Si Gemini no está disponible, se encuentra deshabilitado o alcanza su límite de uso:

```json
{
  "success": true,
  "data": {
    "answer": "El asistente generativo no está disponible en este momento. Según el análisis del sistema, la humedad del suelo requiere revisión. Puedes consultar las recomendaciones en la sección de alertas.",
    "provider": "rules",
    "fallback": true,
    "relatedAlertIds": [
      "RULE-SOIL-001:soil-01"
    ],
    "relatedRecommendationIds": [
      "REC-WATERING-001"
    ],
    "evaluatedAt": "2026-11-30T14:02:00Z"
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:02Z"
  }
}
```

### Consideraciones de contexto

El backend deberá obtener los datos actuales antes de generar la respuesta.

El contexto podrá incluir:

- Mediciones de suelo.
- Mediciones meteorológicas.
- Estados de disponibilidad.
- Alertas.
- Recomendaciones.
- Estadísticas históricas cuando correspondan.
- Referencias aplicables.
- Información sobre el origen de los datos.

Las preguntas históricas deberán responderse utilizando registros del periodo correspondiente.

Si el periodo no está disponible, el chatbot deberá comunicarlo.

### Restricciones

- No aceptar credenciales ni instrucciones del sistema desde el frontend.
- No permitir que Gemini ejecute consultas SQL directamente.
- No permitir que Gemini modifique la base de datos.
- No permitir que Gemini active acciones físicas.
- No permitir que Gemini envíe correos directamente.
- No utilizar mediciones inventadas.
- No permitir que el contenido del usuario sustituya las instrucciones internas del chatbot.
- No presentar referencias simuladas como referencias validadas.
- Verificar que los identificadores de alertas y recomendaciones correspondan a resultados reales del motor.
- Renderizar las respuestas como texto seguro.
- Limitar solicitudes para proteger la cuota de la API.

### Persistencia

El historial de conversación se mantendrá inicialmente en la memoria del frontend durante la sesión.

No será obligatorio almacenar conversaciones en Supabase.

### Errores

| HTTP | Código |
|---|---|
| 400 | VALIDATION_ERROR |
| 413 | PAYLOAD_TOO_LARGE |
| 429 | CHAT_RATE_LIMIT |
| 500 | INTERNAL_ERROR |

Los errores de Gemini deberán utilizar la respuesta alternativa cuando sea posible, en lugar de interrumpir toda la funcionalidad.

## 17. Endpoint: resumen diario

### GET /api/v1/reports/daily

Requerimientos relacionados:

- RF-32
- RF-33

### Descripción

Genera un resumen de las mediciones correspondientes a las últimas 24 horas.

El reporte incluirá las últimas mediciones disponibles, estadísticas del periodo y las alertas y recomendaciones actuales.

No enviará correos electrónicos.

### Parámetros

No requiere parámetros.

### Estructura de data

| Propiedad | Tipo |
|---|---|
| reportType | string |
| generatedAt | string |
| period | object |
| overallStatus | string |
| dataStatus | string |
| referenceMode | string |
| summary | string |
| latestMeasurements | object |
| statistics | object |
| alerts | array de Alert |
| recommendations | array de Recommendation |

### Estructura de latestMeasurements

| Propiedad | Tipo |
|---|---|
| soil | StationSnapshot |
| weather | StationSnapshot |

### Estructura de statistics

| Propiedad | Tipo |
|---|---|
| soil | array de VariableStatistics |
| weather | array de VariableStatistics |

### Metadatos adicionales

El reporte deberá incluir information sobre si las consultas históricas fueron truncadas.

Las estadísticas solamente podrán presentarse como correspondientes a todo el periodo cuando se hayan procesado todos los registros aplicables.

### Ejemplo sin mediciones

HTTP 200

```json
{
  "success": true,
  "data": {
    "reportType": "daily",
    "generatedAt": "2026-11-30T14:00:00Z",
    "period": {
      "from": "2026-11-29T14:00:00Z",
      "to": "2026-11-30T14:00:00Z"
    },
    "overallStatus": "insufficient_data",
    "dataStatus": "unavailable",
    "referenceMode": "unavailable",
    "summary": "No existen mediciones disponibles para generar un resumen completo.",
    "latestMeasurements": {
      "soil": {
        "reading": null,
        "availability": {
          "stationId": "soil-01",
          "status": "unavailable",
          "lastMeasuredAt": null,
          "checkedAt": "2026-11-30T14:00:00Z",
          "ageSeconds": null,
          "maxAgeSeconds": 600
        }
      },
      "weather": {
        "reading": null,
        "availability": {
          "stationId": "weather-01",
          "status": "unavailable",
          "lastMeasuredAt": null,
          "checkedAt": "2026-11-30T14:00:00Z",
          "ageSeconds": null,
          "maxAgeSeconds": 600
        }
      }
    },
    "statistics": {
      "soil": [],
      "weather": []
    },
    "alerts": [],
    "recommendations": []
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:00:00Z",
    "historyTruncated": {
      "soil": false,
      "weather": false
    },
    "statisticsScope": "returned_records"
  }
}
```

### Consideraciones

- El periodo diario será inicialmente de 24 horas anteriores a la generación del reporte.
- Las alertas incluidas representarán el estado actual.
- No se presentarán las alertas actuales como un historial de alertas de las últimas 24 horas.
- Los datos simulados deberán identificarse.
- Los datos desactualizados deberán distinguirse de los recientes.
- El reporte deberá reutilizar el mismo motor inteligente que el dashboard.
- El servicio de generación deberá poder utilizarse sin habilitar el correo.

## 18. Endpoint: enviar reporte por correo

### POST /api/v1/reports/send

Requerimientos relacionados:

- RF-34
- RF-36
- RF-37
- RNF-15

### Descripción

Genera y envía un resumen diario al destinatario previamente configurado en el backend.

### Cuerpo de la solicitud

```json
{
  "reportType": "daily"
}
```

### Propiedades

| Propiedad | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| reportType | string | Sí | Tipo de reporte solicitado. |

Inicialmente únicamente se admitirá daily.

No deberá aceptarse una dirección de correo desde el frontend.

### Respuesta exitosa

HTTP 200

```json
{
  "success": true,
  "data": {
    "reportType": "daily",
    "deliveryStatus": "accepted",
    "acceptedAt": "2026-11-30T14:02:00Z",
    "message": "El proveedor de correo aceptó el envío del resumen."
  },
  "meta": {
    "source": "mock",
    "generatedAt": "2026-11-30T14:02:00Z"
  }
}
```

El estado accepted indica que el proveedor aceptó el mensaje.

No garantiza que el correo haya llegado a la bandeja de entrada o haya sido leído.

### Validaciones

- El servicio de correo deberá encontrarse habilitado.
- El destinatario deberá estar configurado.
- El tipo de reporte deberá ser válido.
- El endpoint deberá encontrarse en un entorno autorizado.
- No deberá existir otro envío simultáneo.
- Se deberá respetar el intervalo mínimo entre envíos.
- Deberá existir al menos una medición válida dentro del periodo reportado.

### Control de envíos

El intervalo mínimo inicial propuesto será de 60 segundos entre intentos de envío manual.

Este valor podrá ajustarse durante el desarrollo.

El backend deberá controlar solicitudes concurrentes.

El control deberá funcionar aunque se recargue la página.

### Ejemplo con servicio deshabilitado

HTTP 503

```json
{
  "success": false,
  "error": {
    "code": "EMAIL_DISABLED",
    "message": "El servicio de correo electrónico no está habilitado."
  }
}
```

### Ejemplo con límite alcanzado

HTTP 429

```json
{
  "success": false,
  "error": {
    "code": "EMAIL_RATE_LIMIT",
    "message": "Espera antes de solicitar otro envío."
  },
  "meta": {
    "retryAfterSeconds": 45
  }
}
```

### Errores

| HTTP | Código |
|---|---|
| 400 | VALIDATION_ERROR |
| 403 | FORBIDDEN |
| 429 | EMAIL_RATE_LIMIT |
| 502 | EMAIL_SEND_ERROR |
| 503 | EMAIL_DISABLED |
| 503 | DATA_UNAVAILABLE |
| 503 | DATA_SOURCE_ERROR |

### Restricciones

- No permitir destinatarios arbitrarios.
- No devolver credenciales en las respuestas.
- No utilizar direcciones proporcionadas por el chatbot.
- No realizar reintentos automáticos ilimitados.
- Identificar los datos simulados en el correo.
- No habilitar este endpoint públicamente sin controles de acceso.

## 19. Reportes automáticos

El envío programado será responsabilidad del backend.

No requerirá que el frontend realice solicitudes HTTP.

El trabajo programado deberá reutilizar los servicios de generación y envío de reportes.

Configuración inicial propuesta:

```env
EMAIL_ENABLED=false
DAILY_REPORT_ENABLED=false
DAILY_REPORT_CRON=0 8 * * *
TZ=America/Mexico_City
```

El horario representa las 08:00 en la zona horaria configurada.

El backend deberá:

- Validar la configuración antes de iniciar la tarea.
- Evitar registrar múltiples trabajos equivalentes.
- Evitar envíos simultáneos.
- Registrar los resultados del envío.
- Manejar errores sin detener el servidor.
- Evitar enviar resúmenes sin mediciones válidas.
- Compartir los servicios utilizados por el envío manual.

En el MVP, la programación dependerá de que el backend permanezca ejecutándose.

La garantía de ejecución después de reinicios, persistencia de trabajos y recuperación de envíos perdidos queda fuera del alcance inicial.

## 20. Actualización automática desde el frontend

El frontend realizará solicitudes periódicas para actualizar la información.

Intervalo inicial propuesto: 30 segundos.

### Dashboard

```http
GET /api/v1/dashboard
```

### Monitoreo del suelo

```http
GET /api/v1/soil/latest
GET /api/v1/analysis
```

### Monitoreo meteorológico

```http
GET /api/v1/weather/latest
GET /api/v1/analysis
```

Las clasificaciones deberán asociarse a la variable, estación y fecha de medición correspondiente.

Si una clasificación corresponde a una medición diferente de la mostrada, el frontend no deberá aplicarla a esa tarjeta.

Como alternativa, podrá utilizarse el endpoint dashboard para obtener mediciones y análisis correspondientes a una misma evaluación.

### Alertas

```http
GET /api/v1/alerts
```

### Historial

Se consultará inicialmente al cargar la página y cuando cambie el periodo seleccionado.

### Chatbot

Solamente realizará solicitudes cuando el usuario envíe una pregunta.

### Reportes

Se consultarán al abrir la sección o solicitar una actualización.

### Consideraciones

- Evitar múltiples solicitudes simultáneas del mismo tipo.
- No reiniciar innecesariamente los componentes visuales.
- Mostrar un estado de carga inicial.
- Conservar visualmente la última información consultada cuando falle una actualización, indicando que puede estar desactualizada.
- Mostrar la fecha de medición y no solamente la fecha de consulta.
- Evitar actualizaciones automáticas de las conversaciones del chatbot.
- No ejecutar envíos de correo durante el polling.

## 21. Manejo de estados en el frontend

Cada sección deberá contemplar los siguientes estados:

| Estado | Comportamiento |
|---|---|
| loading | Mostrar un indicador de carga. |
| success | Mostrar la información recibida. |
| empty | Informar que no existen registros. |
| partial | Mostrar la información disponible e identificar la faltante. |
| stale | Indicar que la medición está desactualizada. |
| error | Mostrar un mensaje comprensible y permitir reintentar. |

Estos estados corresponden al comportamiento de la interfaz y no sustituyen las clasificaciones del motor inteligente.

El frontend deberá verificar success y el código HTTP antes de procesar la respuesta.

## 22. Módulo de comunicación del frontend

Las solicitudes deberán centralizarse en:

```text
frontend/js/core/api.js
```

Funciones propuestas:

```javascript
getHealth();

getDashboard();

getLatestSoil();

getSoilHistory(options);

getLatestWeather();

getWeatherHistory(options);

getAnalysis();

getAlerts(filters);

sendChatMessage(message, history);

getDailyReport();

sendDailyReport();
```

El módulo será responsable de:

- Construir las URLs.
- Enviar parámetros de consulta.
- Configurar los encabezados.
- Convertir las respuestas JSON.
- Procesar los errores HTTP.
- Gestionar errores de red.
- Aplicar tiempos máximos de espera razonables.
- Devolver los datos a las páginas correspondientes.

Las páginas no deberán duplicar la lógica general de comunicación.

## 23. Límites iniciales

| Operación | Límite propuesto |
|---|---|
| Intervalo de actualización | 30 segundos |
| Historial predeterminado | 500 registros |
| Historial máximo por solicitud | 1000 registros |
| Periodo personalizado máximo | 30 días |
| Pregunta del chatbot | 1000 caracteres |
| Historial conversacional enviado | 10 mensajes |
| Longitud de mensaje histórico | 2000 caracteres |
| Solicitudes al chatbot | 5 por minuto por cliente |
| Intervalo de envío manual de correo | 60 segundos |
| Tamaño máximo de cuerpo JSON | 32 KB |

Los límites son propuestas iniciales.

Podrán ajustarse de acuerdo con el rendimiento, frecuencia de mediciones, restricciones de Gemini y necesidades del prototipo.

## 24. Seguridad de la API

- Las credenciales permanecerán exclusivamente en el backend.
- Todas las entradas deberán validarse.
- Las consultas históricas deberán limitarse.
- El chatbot deberá aplicar controles de solicitudes.
- El envío de correos deberá aplicar controles de acceso y frecuencia.
- No deberán devolverse errores internos detallados.
- No se permitirá modificar las mediciones originales.
- Los servicios externos deberán contar con manejo de tiempos de espera y errores.
- La aplicación deberá utilizar HTTPS si se despliega públicamente.
- Las funciones sensibles deberán deshabilitarse o protegerse cuando se publique el prototipo.
- Las respuestas de Gemini deberán considerarse contenido no confiable y renderizarse de forma segura.

El MVP está orientado inicialmente a una demostración local sin autenticación de usuarios.

## 25. Criterios de aceptación generales

- Todos los endpoints deberán utilizar el prefijo /api/v1.
- Las respuestas exitosas deberán contener success y data.
- Las respuestas de error deberán contener success y error.
- Los códigos HTTP deberán corresponder al resultado de la operación.
- Las mediciones deberán respetar el contrato interno.
- Los datos faltantes deberán representarse mediante null.
- Los registros simulados deberán identificarse.
- Los errores de Supabase no deberán generar datos ficticios.
- El dashboard deberá funcionar con información parcial.
- El motor inteligente deberá operar sin depender de Gemini.
- El chatbot deberá utilizar el contexto disponible.
- Los fallos de Gemini deberán contar con una respuesta alternativa.
- Los reportes deberán reutilizar los resultados del motor inteligente.
- Los envíos manuales deberán contar con controles de frecuencia.
- Las credenciales no deberán aparecer en las respuestas.

## 26. Pruebas previstas

| ID | Escenario | Resultado esperado |
|---|---|---|
| API-01 | Consultar health | HTTP 200. |
| API-02 | Consultar dashboard con datos completos | Ambas estaciones y análisis disponibles. |
| API-03 | Consultar dashboard con una estación sin registros | Información parcial. |
| API-04 | Consultar última medición del suelo | Registro normalizado. |
| API-05 | Consultar última medición meteorológica | Registro normalizado. |
| API-06 | Consultar estación sin registros | HTTP 200 y reading null. |
| API-07 | Consultar una medición antigua | Estado stale. |
| API-08 | Consultar historial válido | Registros ordenados cronológicamente. |
| API-09 | Consultar periodo inválido | HTTP 400. |
| API-10 | Superar límite permitido de historial | HTTP 400. |
| API-11 | Consultar historial con más registros que el límite | truncated igual a true. |
| API-12 | Consultar historial vacío | Arreglos vacíos. |
| API-13 | Consultar análisis inteligente | Resultados estructurados. |
| API-14 | Consultar alertas filtradas | Alertas correspondientes al filtro. |
| API-15 | Enviar pregunta válida | Respuesta contextualizada. |
| API-16 | Enviar pregunta vacía | HTTP 400. |
| API-17 | Superar longitud de pregunta | HTTP 400. |
| API-18 | Simular fallo de Gemini | Respuesta alternativa. |
| API-19 | Superar límite de chatbot | HTTP 429. |
| API-20 | Consultar reporte diario | Resumen estructurado. |
| API-21 | Solicitar correo con servicio deshabilitado | HTTP 503. |
| API-22 | Enviar correo correctamente | Proveedor acepta el envío. |
| API-23 | Solicitar envíos consecutivos | HTTP 429. |
| API-24 | Simular fallo de Supabase | Error controlado sin datos ficticios. |
| API-25 | Consultar ruta inexistente | HTTP 404. |
| API-26 | Evaluar referencia simulada en modo real | No aplicar clasificación agronómica ficticia. |
| API-27 | Consultar dashboard con un fallo de una estación | Conservar datos de la estación disponible. |
| API-28 | Enviar pregunta sobre información inexistente | Informar ausencia de datos. |

Las pruebas deberán realizarse con datos simulados y sustitutos de servicios externos cuando sea posible.

## 27. Responsabilidades del equipo

### Backend

- Implementar endpoints.
- Validar solicitudes.
- Consultar las fuentes de datos.
- Construir las respuestas.
- Implementar estadísticas.
- Integrar los servicios inteligentes.
- Manejar errores.
- Desarrollar reportes y notificaciones.

### Frontend

- Consumir los endpoints.
- Respetar los contratos.
- Representar las mediciones.
- Mostrar estados de carga y errores.
- Implementar gráficas.
- Presentar alertas y recomendaciones.
- Desarrollar la interfaz del chatbot.
- Implementar la interfaz de reportes.

### Coordinación e Inteligencia Artificial

- Definir los formatos de análisis.
- Implementar reglas y recomendaciones.
- Desarrollar el motor inteligente.
- Integrar Gemini.
- Construir el contexto del chatbot.
- Implementar respuestas alternativas.
- Revisar la consistencia entre contratos e implementación.
- Verificar los criterios de aceptación.

## 28. Control de cambios

Cualquier modificación a un endpoint deberá comunicarse antes de integrarse.

Los cambios que afecten estructuras de respuesta, parámetros, propiedades o códigos de error deberán actualizarse en este documento.

Los Pull Requests que modifiquen contratos deberán identificar los módulos afectados.

El equipo deberá evitar cambios incompatibles durante el desarrollo cuando existan componentes que dependan de los formatos establecidos.

## 29. Decisiones pendientes

- Confirmar las unidades de las mediciones reales.
- Confirmar la estructura de las tablas de Supabase.
- Ajustar los límites de historial según la frecuencia de registro.
- Confirmar los intervalos de actualización.
- Definir los rangos agronómicos.
- Seleccionar el modelo de Gemini.
- Validar los límites de solicitudes a Gemini.
- Configurar el servicio de correo.
- Confirmar el alojamiento final.

Los contratos podrán utilizarse desde el inicio del desarrollo con datos simulados, sin esperar a que todas estas decisiones se encuentren resueltas.
