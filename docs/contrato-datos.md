# Contrato de datos — AgroSmart

## 1. Introducción

Este documento establece la estructura, convenciones, tipos de datos y criterios de validación de las mediciones utilizadas por AgroSmart.

Su propósito es garantizar que el frontend, backend, motor inteligente, chatbot y módulo de reportes trabajen con formatos consistentes, independientemente del origen de las mediciones.

## 2. Estado del contrato

Versión: 1.0.0

Estado: Provisional, pendiente de validación con el equipo de hardware.

El contrato define el formato interno de la aplicación y no representa necesariamente la estructura física de las tablas de Supabase.

Los nombres originales de las columnas, unidades de medición y características de los sensores deberán confirmarse antes de integrar las estaciones físicas.

Los ejemplos incluidos en este documento contienen datos simulados.

## 3. Objetivos

- Establecer un formato común para las mediciones.
- Permitir el desarrollo independiente de los módulos.
- Facilitar el uso de datos simulados.
- Facilitar la integración con Supabase.
- Evitar inconsistencias entre las diferentes secciones.
- Identificar mediciones faltantes, inválidas o desactualizadas.
- Proporcionar información confiable al motor inteligente.
- Evitar modificaciones innecesarias cuando cambie la estructura de la base de datos.

## 4. Origen de los datos

AgroSmart utilizará dos estaciones físicas.

### 4.1. Estación de suelo

Responsable de obtener:

- Temperatura del suelo.
- Humedad del suelo.
- pH.
- Conductividad eléctrica.
- Nitrógeno.
- Fósforo.
- Potasio.

La estación transmite las mediciones mediante LoRa hacia un microcontrolador receptor, encargado de almacenar la información en Supabase.

### 4.2. Estación meteorológica

Responsable de obtener:

- Temperatura ambiental.
- Humedad relativa.
- Velocidad del viento.
- Dirección del viento.
- Precipitación.
- Luminosidad.

El mecanismo definitivo de transmisión y almacenamiento deberá confirmarse con el equipo de hardware.

## 5. Convenciones generales

### 5.1. Nombres de propiedades

Las propiedades del contrato interno utilizarán nombres en inglés y la convención camelCase.

Ejemplos:

- soilTemperature
- soilMoisture
- airTemperature
- windSpeed
- measuredAt

Los nombres de columnas originales de Supabase podrán utilizar convenciones diferentes.

Los repositorios serán responsables de transformar los registros originales al contrato interno.

### 5.2. Tipos de datos

| Tipo | Descripción |
|---|---|
| string | Cadena de texto. |
| number | Valor numérico entero o decimal finito. |
| boolean | Valor verdadero o falso. |
| null | Información no disponible o descartada durante la normalización. |
| object | Conjunto de propiedades. |
| array | Colección de elementos. |

Las mediciones numéricas no deberán enviarse como cadenas de texto.

Ejemplo correcto:

```json
{
  "soilTemperature": 23.5
}
```

Ejemplo incorrecto:

```json
{
  "soilTemperature": "23.5 °C"
}
```

Los valores numéricos y sus unidades deberán mantenerse separados.

### 5.3. Precisión

Los repositorios deberán conservar la precisión disponible de las mediciones originales.

El redondeo visual deberá realizarse en el frontend.

El motor inteligente utilizará los valores normalizados sin aplicar redondeos visuales innecesarios.

### 5.4. Valores faltantes

Cuando una medición no esté disponible, deberá representarse mediante null.

Ejemplo:

```json
{
  "soilMoisture": null
}
```

No deberá sustituirse automáticamente por cero.

Un valor de cero puede representar una medición válida, como ausencia de precipitación o velocidad del viento igual a cero.

## 6. Identificación de estaciones

Inicialmente el sistema monitoreará una sola planta mediante dos estaciones.

| Identificador interno | Estación |
|---|---|
| soil-01 | Estación de monitoreo del suelo. |
| weather-01 | Estación meteorológica. |

Los identificadores son provisionales y podrán asociarse con los identificadores reales de los dispositivos.

### Tipos de estación

| Valor | Descripción |
|---|---|
| soil | Estación de suelo. |
| weather | Estación meteorológica. |

## 7. Propiedades comunes

Cada registro normalizado deberá contener las siguientes propiedades.

| Propiedad | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| id | string | Sí | Identificador estable del registro. |
| stationId | string | Sí | Identificador interno de la estación. |
| stationType | string | Sí | Tipo de estación: soil o weather. |
| measuredAt | string | Sí | Fecha y hora de la medición. |
| receivedAt | string o null | Sí | Fecha y hora de recepción o almacenamiento, cuando se conozca. |
| source | string | Sí | Origen de los datos: mock o supabase. |
| measurements | object | Sí | Mediciones correspondientes al tipo de estación. |
| units | object | Sí | Unidades correspondientes a las mediciones. |
| quality | object | Sí | Resultado de validación de cada medición. |

El identificador del registro podrá obtenerse de la base de datos o generarse mediante un mecanismo estable cuando la fuente original no proporcione uno.

Las propiedades de mediciones deberán estar presentes incluso cuando sus valores sean null.

## 8. Contrato de la estación de suelo

### 8.1. Mediciones

| Propiedad | Tipo | Unidad interna propuesta | Descripción |
|---|---|---|---|
| soilTemperature | number o null | °C | Temperatura del suelo. |
| soilMoisture | number o null | % | Nivel de humedad del suelo. |
| ph | number o null | Sin unidad | Nivel de acidez o alcalinidad. |
| electricalConductivity | number o null | dS/m | Conductividad eléctrica. |
| nitrogen | number o null | mg/kg | Lectura de nitrógeno. |
| phosphorus | number o null | mg/kg | Lectura de fósforo. |
| potassium | number o null | mg/kg | Lectura de potasio. |

### 8.2. Consideraciones

Las unidades anteriores son propuestas para el desarrollo inicial y deberán confirmarse con el equipo de hardware.

La humedad del suelo deberá indicar qué representa el porcentaje proporcionado por el sensor: contenido volumétrico, nivel relativo u otro método de medición.

La conductividad eléctrica deberá considerar el método de medición y las unidades originales del dispositivo.

Las lecturas de nitrógeno, fósforo y potasio deberán interpretarse de acuerdo con las características y limitaciones del sensor utilizado.

No deberán considerarse automáticamente equivalentes a resultados de análisis de laboratorio.

### 8.3. Ejemplo de registro normalizado

```json
{
  "id": "soil-mock-001",
  "stationId": "soil-01",
  "stationType": "soil",
  "measuredAt": "2026-11-30T14:00:00Z",
  "receivedAt": "2026-11-30T14:00:05Z",
  "source": "mock",
  "measurements": {
    "soilTemperature": 23.5,
    "soilMoisture": 24.0,
    "ph": 6.4,
    "electricalConductivity": 1.8,
    "nitrogen": 45.0,
    "phosphorus": 38.0,
    "potassium": 120.0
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
}
```

El estado valid indica que el dato cumple las validaciones implementadas.

No significa que el valor se encuentre necesariamente dentro de un rango agronómico adecuado ni que el sensor esté calibrado.

## 9. Contrato de la estación meteorológica

### 9.1. Mediciones

| Propiedad | Tipo | Unidad interna propuesta | Descripción |
|---|---|---|---|
| airTemperature | number o null | °C | Temperatura ambiental. |
| airHumidity | number o null | % | Humedad relativa ambiental. |
| windSpeed | number o null | km/h | Velocidad del viento. |
| windDirection | number o null | ° | Dirección angular del viento. |
| rainfall | number o null | mm | Precipitación registrada. |
| luminosity | number o null | lx | Nivel de iluminación. |

### 9.2. Consideraciones

Las unidades anteriores deberán confirmarse con el equipo de hardware.

La velocidad del viento podrá convertirse desde otras unidades cuando se conozca la unidad original.

La dirección del viento se representará mediante grados, considerando la dirección de procedencia del viento.

La luminosidad se representará en lux únicamente cuando el dispositivo proporcione esta unidad o exista una conversión válida.

Los lux no deberán interpretarse automáticamente como radiación fotosintéticamente activa.

### 9.3. Dirección del viento

| Dirección | Grados |
|---|---:|
| Norte (N) | 0 |
| Noreste (NE) | 45 |
| Este (E) | 90 |
| Sureste (SE) | 135 |
| Sur (S) | 180 |
| Suroeste (SO) | 225 |
| Oeste (O) | 270 |
| Noroeste (NO) | 315 |

El contrato interno utilizará valores desde 0 inclusive hasta 360 exclusivo.

Un valor de 360 podrá normalizarse a 0.

El frontend podrá convertir el valor angular a una dirección cardinal para facilitar su interpretación.

Cuando el viento se encuentre en calma, deberá considerarse la posibilidad de que la dirección no sea representativa.

### 9.4. Precipitación

Será necesario confirmar si el sensor proporciona:

- Precipitación acumulada durante un periodo.
- Precipitación acumulada desde el inicio del día.
- Precipitación acumulada desde el inicio del dispositivo.
- Precipitación correspondiente a cada intervalo de medición.

El significado de la variable rainfall deberá documentarse antes de calcular acumulados diarios o semanales.

Para los datos simulados iniciales se utilizará precipitación correspondiente a un intervalo conocido, representado mediante rainfallPeriodSeconds.

No deberán sumarse directamente lecturas acumulativas, ya que esto produciría resultados incorrectos.

### 9.5. Ejemplo de registro normalizado

```json
{
  "id": "weather-mock-001",
  "stationId": "weather-01",
  "stationType": "weather",
  "measuredAt": "2026-11-30T14:00:00Z",
  "receivedAt": "2026-11-30T14:00:03Z",
  "source": "mock",
  "measurements": {
    "airTemperature": 28.0,
    "airHumidity": 62.0,
    "windSpeed": 12.0,
    "windDirection": 45.0,
    "rainfall": 0.0,
    "luminosity": 35000.0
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
}
```

## 10. Unidades de medición

Las unidades deberán establecerse de manera consistente para todo el sistema.

Cuando las unidades originales sean diferentes de las unidades internas, los repositorios podrán realizar conversiones documentadas.

Ejemplos de conversiones válidas:

| Conversión | Fórmula |
|---|---|
| m/s a km/h | valor × 3.6 |
| µS/cm a dS/m | valor / 1000 |
| mS/cm a dS/m | valor |
| °F a °C | (valor - 32) × 5 / 9 |
| Grados de 360 a 0 | Normalizar 360 como 0 |

No deberán realizarse conversiones cuando:

- Se desconozca la unidad original.
- El sensor proporcione un valor relativo sin calibración.
- Las variables representen magnitudes diferentes.
- No exista una conversión válida.

Las unidades desconocidas deberán representarse mediante null.

Una medición con unidad desconocida no deberá utilizarse en reglas que requieran una unidad específica.

## 11. Manejo de fechas y horas

### 11.1. Formato

Las fechas deberán utilizar ISO 8601 con información de zona horaria.

Ejemplo:

```text
2026-11-30T14:00:00Z
```

Los registros deberán normalizarse a UTC para realizar comparaciones y consultas.

La interfaz mostrará las fechas utilizando la zona horaria del proyecto:

```text
America/Mexico_City
```

### 11.2. Fecha de medición

La propiedad measuredAt representa el momento en que el sensor realizó la medición.

### 11.3. Fecha de recepción

La propiedad receivedAt representa el momento en que la medición fue recibida o almacenada, cuando la fuente permita conocerlo.

### 11.4. Fecha de consulta

La fecha en que el frontend o backend consulta una medición no deberá confundirse con measuredAt.

Consultar un registro nuevamente no significa que el sensor haya realizado una nueva medición.

### 11.5. Fecha desconocida

Si la fuente original no proporciona la fecha real de medición, deberá acordarse con el equipo de hardware el significado de las fechas disponibles.

No deberá sustituirse silenciosamente la fecha de medición por la fecha actual.

Los registros que no puedan asociarse con un instante confiable deberán excluirse de los análisis temporales que dependan de esa información.

## 12. Validación de mediciones

El sistema deberá distinguir entre:

1. Validez técnica del dato.
2. Actualidad de la medición.
3. Interpretación agronómica.

Una medición puede ser técnicamente válida y encontrarse fuera de las condiciones recomendadas para la planta.

### 12.1. Estados de calidad técnica

| Estado | Descripción |
|---|---|
| valid | El dato cumple las validaciones técnicas establecidas. |
| missing | La medición no está disponible. |
| invalid | La medición no cumple las validaciones técnicas. |

Los valores missing e invalid deberán representarse mediante null en measurements.

El valor original permanecerá sin modificaciones en la fuente de datos.

### 12.2. Validaciones generales

- Comprobar que los valores numéricos sean finitos.
- Identificar valores ausentes.
- Validar el formato de las fechas.
- Validar los identificadores.
- Comprobar la compatibilidad de las unidades.
- Validar las mediciones según las características del sensor.

### 12.3. Validaciones iniciales propuestas

| Variable | Validación técnica inicial |
|---|---|
| soilTemperature | Número finito y compatible con el rango del sensor. |
| soilMoisture | Entre 0 y 100, cuando corresponda a un porcentaje válido. |
| ph | Entre 0 y 14 para las mediciones esperadas en el prototipo. |
| electricalConductivity | Mayor o igual a 0. |
| nitrogen | Mayor o igual a 0, salvo códigos especiales documentados. |
| phosphorus | Mayor o igual a 0, salvo códigos especiales documentados. |
| potassium | Mayor o igual a 0, salvo códigos especiales documentados. |
| airTemperature | Número finito y compatible con el rango del sensor. |
| airHumidity | Entre 0 y 100. |
| windSpeed | Mayor o igual a 0. |
| windDirection | Mayor o igual a 0 y menor que 360. |
| rainfall | Mayor o igual a 0. |
| luminosity | Mayor o igual a 0. |

Estas validaciones no representan rangos agronómicos recomendados.

Los límites técnicos deberán ajustarse de acuerdo con la documentación de los dispositivos.

## 13. Actualidad de las mediciones

La actualidad se calculará utilizando la diferencia entre la fecha de consulta y measuredAt.

### 13.1. Estados de disponibilidad

| Estado | Descripción |
|---|---|
| available | Existe una medición suficientemente reciente. |
| stale | La última medición supera el tiempo máximo de antigüedad. |
| unavailable | No existe una medición disponible. |
| error | No fue posible consultar la fuente de información. |

Estos estados indican disponibilidad de información.

No constituyen una confirmación directa del estado físico o eléctrico de las estaciones.

### 13.2. Antigüedad máxima

El tiempo máximo permitido deberá configurarse de acuerdo con la frecuencia de registro de cada estación.

Variables de entorno propuestas:

```env
SOIL_MAX_AGE_SECONDS=600
WEATHER_MAX_AGE_SECONDS=600
MAX_STATION_TIME_SKEW_SECONDS=300
```

Los valores anteriores representan parámetros provisionales para el desarrollo.

MAX_STATION_TIME_SKEW_SECONDS establece la diferencia máxima permitida entre las fechas de medición de ambas estaciones cuando se evalúen reglas combinadas.

### 13.3. Ejemplo de estado de disponibilidad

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

## 14. Estados de interpretación agronómica

El motor inteligente podrá clasificar las mediciones mediante los siguientes estados.

| Estado interno | Etiqueta en la interfaz |
|---|---|
| normal | Normal |
| warning | Precaución |
| critical | Crítico |
| no_data | Sin datos |
| stale | Desactualizado |
| invalid | Inválido |
| no_reference | Sin referencia |

Estos estados serán generados por el motor inteligente y no deberán almacenarse como parte de las mediciones originales de los sensores.

El frontend no deberá generar clasificaciones agronómicas independientes.

Las clasificaciones normal, warning y critical requerirán rangos de referencia válidos y mediciones compatibles.

## 15. Mediciones incompletas

Una estación podrá proporcionar registros que no contengan todas las mediciones esperadas.

El sistema deberá conservar las mediciones válidas e identificar las que no estén disponibles.

Ejemplo:

```json
{
  "id": "soil-mock-002",
  "stationId": "soil-01",
  "stationType": "soil",
  "measuredAt": "2026-11-30T14:05:00Z",
  "receivedAt": null,
  "source": "mock",
  "measurements": {
    "soilTemperature": 24.0,
    "soilMoisture": 23.0,
    "ph": 6.5,
    "electricalConductivity": 1.7,
    "nitrogen": null,
    "phosphorus": null,
    "potassium": 118.0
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
    "nitrogen": "missing",
    "phosphorus": "invalid",
    "potassium": "valid"
  }
}
```

El motor inteligente podrá analizar las mediciones disponibles, pero no deberá generar recomendaciones específicas basadas en valores faltantes o inválidos.

No deberá sustituirse automáticamente una medición faltante con un valor anterior sin informar su fecha y procedencia.

## 16. Historial de mediciones

Los repositorios deberán permitir consultar registros correspondientes a un periodo determinado.

### 16.1. Ordenamiento

- La última medición se obtendrá mediante measuredAt en orden descendente.
- Las mediciones históricas destinadas a gráficas se devolverán en orden cronológico ascendente.
- Los registros duplicados deberán identificarse mediante su identificador estable.

### 16.2. Filtros temporales

Periodos previstos:

- Últimas 24 horas.
- Últimos 7 días.
- Últimos 30 días.
- Periodo personalizado, si existe tiempo suficiente.

Las consultas personalizadas deberán utilizar una fecha inicial inclusiva y una fecha final exclusiva.

### 16.3. Estadísticas

Las estadísticas deberán utilizar únicamente mediciones válidas.

Para las variables numéricas aplicables se podrán calcular:

- Valor mínimo.
- Valor máximo.
- Promedio.
- Cantidad de mediciones válidas.
- Cantidad de mediciones descartadas.

Si no existen mediciones válidas, las estadísticas deberán devolver null, excepto los contadores.

Ejemplo:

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

### 16.4. Consideraciones especiales

La dirección del viento no deberá promediarse mediante una media aritmética convencional, debido a su naturaleza circular.

Para el MVP podrá mostrarse la última dirección registrada sin calcular un promedio.

La precipitación deberá analizarse de acuerdo con el tipo de acumulación proporcionado por el sensor.

No deberán interpolarse mediciones faltantes ni presentarse valores estimados como mediciones reales.

## 17. Datos simulados

Los datos simulados se almacenarán inicialmente en:

```text
database/mock/soil.json
database/mock/weather.json
```

Cada archivo contendrá un arreglo de registros normalizados correspondientes a su estación.

Todos los registros simulados deberán utilizar:

```json
{
  "source": "mock"
}
```

### 17.1. Escenarios de prueba

Los datos simulados deberán permitir representar diferentes situaciones.

| ID | Escenario |
|---|---|
| MOCK-01 | Ambas estaciones proporcionan mediciones completas. |
| MOCK-02 | Humedad del suelo fuera del rango de prueba. |
| MOCK-03 | pH fuera del rango de prueba. |
| MOCK-04 | Humedad baja y temperatura ambiental elevada. |
| MOCK-05 | Humedad elevada y precipitación registrada. |
| MOCK-06 | Mediciones de nutrientes faltantes. |
| MOCK-07 | Mediciones técnicamente inválidas. |
| MOCK-08 | Información desactualizada. |
| MOCK-09 | Ausencia de registros de una estación. |
| MOCK-10 | Registros históricos para gráficas y estadísticas. |
| MOCK-11 | Mediciones de ambas estaciones temporalmente incompatibles. |
| MOCK-12 | Variables sin rangos de referencia configurados. |

Los rangos utilizados en escenarios simulados podrán ser ficticios, pero deberán identificarse como datos de prueba.

### 17.2. Fechas de prueba

Para las demostraciones interactivas, el proveedor simulado podrá generar fechas relativas al momento de ejecución.

Para las pruebas automatizadas deberán utilizarse fechas fijas y una fecha de evaluación controlada.

Esto permitirá realizar pruebas reproducibles de antigüedad y disponibilidad.

## 18. Integración con Supabase

Los repositorios deberán transformar los registros originales de Supabase al contrato interno.

### 18.1. Transformación

Ejemplo hipotético de un registro original:

```json
{
  "id": 101,
  "temperatura_suelo": 23.5,
  "humedad_suelo": 24.0,
  "ph": 6.4,
  "fecha_medicion": "2026-11-30T14:00:00Z"
}
```

Equivalencia conceptual:

| Campo original hipotético | Campo interno |
|---|---|
| id | id |
| temperatura_suelo | measurements.soilTemperature |
| humedad_suelo | measurements.soilMoisture |
| ph | measurements.ph |
| fecha_medicion | measuredAt |

Los nombres anteriores son ejemplos y no corresponden necesariamente a las tablas reales.

### 18.2. Responsabilidades del repositorio

- Consultar las tablas correspondientes.
- Seleccionar los registros solicitados.
- Transformar los nombres de propiedades.
- Convertir tipos de datos de manera controlada.
- Normalizar las unidades cuando corresponda.
- Validar las mediciones.
- Normalizar las fechas.
- Identificar valores faltantes.
- Identificar el origen de la información.
- Devolver los datos conforme al contrato interno.

### 18.3. Restricciones

- No modificar los registros originales.
- No eliminar mediciones.
- No generar lecturas ficticias en modo real.
- No ocultar errores de conexión.
- No utilizar credenciales privadas en el frontend.
- No realizar consultas históricas ilimitadas.
- No interpretar agronómicamente los datos dentro del repositorio.

## 19. Contrato entre repositorios y servicios

Los repositorios de suelo y meteorología deberán proporcionar operaciones equivalentes.

### 19.1. Obtener última medición

Operación propuesta:

```javascript
getLatest()
```

Resultado:

- Registro normalizado cuando existe información.
- null cuando no existen registros.
- Error controlado cuando falla la consulta.

### 19.2. Obtener historial

Operación propuesta:

```javascript
getHistory({ from, to, limit })
```

Parámetros:

| Parámetro | Tipo | Descripción |
|---|---|---|
| from | string | Fecha inicial inclusiva. |
| to | string | Fecha final exclusiva. |
| limit | number | Número máximo de registros. |

Resultado:

- Arreglo de registros normalizados.
- Arreglo vacío cuando no existen registros.
- Error controlado cuando falla la consulta.

Los servicios deberán manejar los resultados sin conocer los nombres originales de las tablas de Supabase.

## 20. Información proporcionada al motor inteligente

El motor inteligente recibirá mediciones normalizadas de ambas estaciones, información de disponibilidad y configuración interna.

Ejemplo conceptual:

```javascript
const analysis = analyzeMeasurements({
  soil: soilMeasurement,
  weather: weatherMeasurement,
  evaluatedAt: new Date(),
  plantConfig
});
```

Las mediciones soil y weather podrán ser null si una estación no proporciona información.

El motor inteligente será responsable de:

- Evaluar la actualidad de las mediciones.
- Identificar las variables disponibles.
- Comprobar la compatibilidad de unidades.
- Verificar la existencia de rangos de referencia.
- Evaluar reglas individuales.
- Evaluar reglas combinadas cuando las fechas sean compatibles.
- Generar alertas y recomendaciones.

La configuración de la planta y los rangos agronómicos se establecerán en el documento de reglas inteligentes.

## 21. Información proporcionada al chatbot

El chatbot utilizará información normalizada y resultados del motor inteligente.

El contexto podrá incluir:

- Mediciones actuales.
- Unidades de medición.
- Fechas de las mediciones.
- Estados de disponibilidad.
- Estadísticas históricas.
- Alertas.
- Recomendaciones.
- Origen de los datos.

No deberá incluir:

- Credenciales.
- Claves de API.
- Contraseñas.
- Información interna innecesaria de la base de datos.
- Datos personales no necesarios para responder la pregunta.

El chatbot no deberá interpretar valores faltantes como cero ni presentar mediciones simuladas como reales.

## 22. Manejo de errores de datos

| Situación | Comportamiento esperado |
|---|---|
| No existen registros | Informar ausencia de datos. |
| Una variable no está disponible | Representar mediante null y estado missing. |
| Una variable es inválida | Representar mediante null y estado invalid. |
| Una estación no transmite información reciente | Mostrar estado stale cuando corresponda. |
| Falla la conexión con Supabase | Informar el error sin sustituir los datos silenciosamente. |
| No se conoce la unidad | No aplicar reglas dependientes de esa unidad. |
| No existe referencia agronómica | Mostrar estado no_reference. |
| Las fechas de ambas estaciones son incompatibles | No aplicar reglas combinadas que requieran simultaneidad. |

La ausencia de registros no deberá tratarse como un error de conexión.

## 23. Responsabilidades del equipo

### Backend

- Implementar repositorios y proveedores de datos.
- Normalizar las mediciones.
- Validar los datos.
- Consultar Supabase.
- Gestionar los datos simulados.
- Respetar los formatos establecidos.

### Frontend

- Consumir las respuestas de la API.
- Mostrar valores y unidades.
- Representar mediciones faltantes.
- Mostrar fechas y estados de disponibilidad.
- Identificar los datos simulados.
- Evitar interpretaciones independientes de las mediciones.

### Coordinación e Inteligencia Artificial

- Definir los criterios de análisis.
- Implementar el motor inteligente.
- Construir el contexto del chatbot.
- Validar la consistencia entre los componentes.
- Revisar las modificaciones al contrato.

### Equipo de hardware

- Confirmar los modelos de sensores.
- Confirmar las unidades originales.
- Proporcionar la estructura de almacenamiento.
- Documentar la frecuencia de transmisión.
- Proporcionar ejemplos de registros reales.
- Confirmar las características y limitaciones de las mediciones.

## 24. Información pendiente de confirmar

| Información | Estado |
|---|---|
| Proyecto de Supabase utilizado por ambas estaciones | Pendiente |
| Nombre de tabla de suelo | Pendiente |
| Nombre de tabla meteorológica | Pendiente |
| Columnas y tipos de datos | Pendiente |
| Identificadores de estaciones | Pendiente |
| Modelos de sensores | Pendiente |
| Unidades originales | Pendiente |
| Método de medición de humedad del suelo | Pendiente |
| Método de medición de conductividad eléctrica | Pendiente |
| Características de las mediciones NPK | Pendiente |
| Formato y significado de la precipitación | Pendiente |
| Formato de dirección del viento | Pendiente |
| Unidad y método de medición de luminosidad | Pendiente |
| Frecuencia de registro | Pendiente |
| Origen de las fechas de medición | Pendiente |
| Tipo de planta monitoreada | Pendiente |

## 25. Control de cambios

Cualquier modificación al contrato deberá comunicarse a los integrantes del equipo antes de su implementación.

Los cambios deberán documentarse mediante GitHub Issues o Pull Requests.

Cuando un cambio afecte al frontend, backend, motor inteligente o chatbot, deberán actualizarse los ejemplos, pruebas y documentos correspondientes.

La integración con la estructura real de Supabase deberá realizarse preferentemente mediante adaptadores en los repositorios, conservando el contrato interno cuando sea técnicamente posible.
