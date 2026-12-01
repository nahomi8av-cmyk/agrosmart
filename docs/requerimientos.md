# Análisis de requerimientos — AgroSmart

## 1. Información general

| Elemento | Descripción |
|---|---|
| Nombre del proyecto | AgroSmart |
| Nombre formal | Sistema inteligente de monitoreo agroambiental |
| Tipo de proyecto | Plataforma web integrada con dispositivos IoT |
| Materia | Inteligencia Artificial |
| Equipo de desarrollo web | 3 integrantes |
| Tiempo de desarrollo | Aproximadamente 10 días |
| Base de datos | PostgreSQL mediante Supabase |
| Inteligencia Artificial | Sistema experto basado en reglas e IA generativa |

## 2. Descripción del proyecto

AgroSmart es una plataforma web inteligente que integra las mediciones obtenidas mediante una estación de monitoreo del suelo y una estación meteorológica.

El sistema permite visualizar las condiciones actuales de una planta, consultar mediciones históricas, detectar condiciones potencialmente desfavorables y generar recomendaciones mediante reglas de conocimiento.

Además, incorpora un asistente conversacional basado en inteligencia artificial generativa y un módulo complementario para el envío de resúmenes por correo electrónico.

## 3. Problemática

La interpretación de las condiciones del suelo y del ambiente requiere analizar múltiples variables, cuyos valores pueden resultar difíciles de comprender para personas sin conocimientos especializados.

Aunque los sensores permiten obtener información del entorno, la presentación de datos numéricos por sí sola no siempre facilita la toma de decisiones.

AgroSmart busca automatizar la recopilación, visualización e interpretación de estas mediciones, proporcionando información comprensible, alertas y recomendaciones.

## 4. Objetivos

### 4.1. Objetivo general

Desarrollar una plataforma web inteligente que integre las mediciones de estaciones de monitoreo del suelo y del ambiente, automatizando su análisis y proporcionando información, alertas y recomendaciones que apoyen la toma de decisiones relacionadas con el cuidado de una planta.

### 4.2. Objetivos específicos

- Integrar las mediciones de ambas estaciones mediante Supabase.
- Visualizar las condiciones actuales del suelo y del ambiente.
- Consultar mediciones históricas mediante gráficas y estadísticas.
- Detectar condiciones desfavorables mediante reglas de conocimiento.
- Generar alertas y recomendaciones automáticamente.
- Implementar un chatbot mediante inteligencia artificial generativa.
- Proporcionar una interfaz intuitiva y responsiva.
- Identificar mediciones faltantes, inválidas o desactualizadas.
- Generar y enviar resúmenes por correo electrónico.

## 5. Alcance del prototipo

El sistema estará orientado inicialmente al monitoreo de una sola planta en una maceta.

La plataforma automatizará la consulta, procesamiento, análisis y presentación de las mediciones recopiladas por las estaciones físicas.

No realizará intervenciones físicas automáticas, como activar sistemas de riego o aplicar fertilizantes.

Los rangos de referencia de la planta se definirán internamente en el backend. No se desarrollará una interfaz para administrar diferentes cultivos.

## 6. Variables monitoreadas

### 6.1. Estación de suelo

| Variable | Descripción |
|---|---|
| Temperatura del suelo | Temperatura registrada en el suelo. |
| Humedad del suelo | Contenido o nivel de humedad registrado. |
| pH | Nivel de acidez o alcalinidad del suelo. |
| Conductividad eléctrica | Medición relacionada con la presencia de sales e iones. |
| Nitrógeno (N) | Lectura proporcionada por el sensor de nitrógeno. |
| Fósforo (P) | Lectura proporcionada por el sensor de fósforo. |
| Potasio (K) | Lectura proporcionada por el sensor de potasio. |

### 6.2. Estación meteorológica

| Variable | Descripción |
|---|---|
| Temperatura ambiental | Temperatura del aire. |
| Humedad relativa | Humedad presente en el ambiente. |
| Velocidad del viento | Velocidad registrada por el sensor. |
| Dirección del viento | Dirección de procedencia del viento. |
| Precipitación | Cantidad de lluvia registrada. |
| Luminosidad | Nivel de iluminación registrado. |

Las unidades, formatos y características de cada medición se establecerán en el contrato de datos una vez confirmadas con el equipo de hardware.

## 7. Módulos del sistema

| ID | Módulo | Descripción | Prioridad |
|---|---|---|---|
| M01 | Dashboard general | Resumen de las condiciones monitoreadas. | Crítica |
| M02 | Monitoreo del suelo | Visualización de las siete variables del suelo. | Crítica |
| M03 | Monitoreo meteorológico | Visualización de las seis variables ambientales. | Crítica |
| M04 | Historial y estadísticas | Gráficas, filtros y análisis histórico. | Alta |
| M05 | Motor inteligente | Evaluación de mediciones mediante reglas de conocimiento. | Crítica |
| M06 | Alertas y recomendaciones | Detección y comunicación de condiciones desfavorables. | Crítica |
| M07 | Chatbot inteligente | Asistente conversacional basado en datos y Gemini. | Crítica |
| M08 | Reportes y notificaciones | Generación y envío de resúmenes por correo electrónico. | Media |

## 8. Requerimientos funcionales

### 8.1. Integración de datos

| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-01 | Consultar las mediciones de la estación de suelo almacenadas en Supabase. | Crítica |
| RF-02 | Consultar las mediciones de la estación meteorológica. | Crítica |
| RF-03 | Obtener la medición más reciente de cada estación. | Crítica |
| RF-04 | Actualizar automáticamente las mediciones mostradas. | Crítica |
| RF-05 | Identificar datos faltantes, inválidos o desactualizados. | Crítica |

### 8.2. Dashboard y monitoreo

| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-06 | Mostrar un resumen general de ambas estaciones. | Crítica |
| RF-07 | Mostrar las siete variables del suelo con sus unidades. | Crítica |
| RF-08 | Mostrar las seis variables meteorológicas con sus unidades. | Crítica |
| RF-09 | Mostrar la fecha y hora de la última medición de cada estación. | Crítica |
| RF-10 | Mostrar el estado de disponibilidad de los datos de cada estación. | Crítica |
| RF-11 | Clasificar visualmente las variables según su condición cuando existan rangos de referencia válidos. | Crítica |

### 8.3. Historial y estadísticas

| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-12 | Consultar mediciones históricas de ambas estaciones. | Alta |
| RF-13 | Representar las mediciones mediante gráficas. | Alta |
| RF-14 | Filtrar las mediciones por periodo. | Alta |
| RF-15 | Calcular valores mínimos, máximos y promedios para las variables que lo permitan. | Alta |

### 8.4. Motor de inteligencia artificial

| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-16 | Evaluar las mediciones mediante rangos de referencia. | Crítica |
| RF-17 | Analizar combinaciones de variables mediante reglas de conocimiento. | Crítica |
| RF-18 | Detectar condiciones potencialmente desfavorables. | Crítica |
| RF-19 | Generar recomendaciones de acuerdo con las condiciones detectadas. | Crítica |
| RF-20 | Explicar los motivos por los que se genera una recomendación. | Crítica |
| RF-21 | Evitar emitir recomendaciones concluyentes cuando no exista información suficiente. | Crítica |

### 8.5. Alertas y recomendaciones

| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-22 | Generar alertas automáticamente a partir de las mediciones disponibles. | Crítica |
| RF-23 | Clasificar las alertas según su importancia. | Crítica |
| RF-24 | Mostrar las variables y mediciones que originaron una alerta. | Crítica |
| RF-25 | Presentar recomendaciones asociadas a las alertas. | Crítica |

### 8.6. Chatbot inteligente

| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-26 | Permitir al usuario realizar preguntas mediante texto. | Crítica |
| RF-27 | Interpretar preguntas relacionadas con las condiciones de la planta mediante una API de IA generativa. | Crítica |
| RF-28 | Consultar las mediciones reales de las estaciones para proporcionar contexto a las respuestas. | Crítica |
| RF-29 | Comunicar las recomendaciones generadas por el motor inteligente. | Crítica |
| RF-30 | Informar al usuario cuando no se disponga de los datos solicitados. | Crítica |
| RF-31 | Mostrar el historial de conversación durante la sesión actual. | Alta |

### 8.7. Reportes y notificaciones

| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-32 | Generar un resumen de las mediciones del suelo y del ambiente. | Alta |
| RF-33 | Incorporar las alertas y recomendaciones al resumen. | Alta |
| RF-34 | Permitir el envío manual del resumen por correo electrónico. | Media |
| RF-35 | Programar el envío automático de un resumen diario. | Media |
| RF-36 | Permitir configurar internamente el destinatario y horario de envío. | Media |
| RF-37 | Manejar los errores producidos durante el envío de correos. | Media |
| RF-38 | Generar y enviar un resumen semanal de las mediciones. | Baja |
| RF-39 | Enviar una notificación cuando se detecte una condición crítica, evitando mensajes repetidos. | Baja |

## 9. Requerimientos no funcionales

| ID | Categoría | Requerimiento |
|---|---|---|
| RNF-01 | Usabilidad | La interfaz deberá ser intuitiva y fácil de utilizar. |
| RNF-02 | Responsividad | La plataforma deberá adaptarse a computadoras, tabletas y celulares. |
| RNF-03 | Rendimiento | Las consultas deberán evitar cargar registros históricos innecesarios. |
| RNF-04 | Seguridad | Las credenciales privadas deberán protegerse mediante variables de entorno. |
| RNF-05 | Seguridad | El acceso a los datos deberá limitarse a las operaciones autorizadas. |
| RNF-06 | Mantenibilidad | El código deberá organizarse en módulos independientes con responsabilidades definidas. |
| RNF-07 | Confiabilidad | El sistema deberá manejar errores de conexión y ausencia de mediciones. |
| RNF-08 | Compatibilidad | La plataforma deberá funcionar en navegadores web modernos. |
| RNF-09 | Transparencia | Las recomendaciones deberán indicar las mediciones que las originaron. |
| RNF-10 | Colaboración | El código deberá gestionarse mediante GitHub y Pull Requests. |
| RNF-11 | Integridad | El chatbot no deberá inventar mediciones ni presentar estimaciones como datos reales. |
| RNF-12 | Disponibilidad | Las funcionalidades principales deberán seguir operando ante fallos de la API generativa. |
| RNF-13 | Portabilidad | El proyecto deberá contar con instrucciones claras de instalación y ejecución. |
| RNF-14 | Seguridad | Las claves de Supabase, Gemini y correo electrónico deberán permanecer exclusivamente en el backend cuando sean privadas. |
| RNF-15 | Confiabilidad | Los envíos de correo deberán contar con controles para evitar solicitudes repetidas o abusivas. |

## 10. Reglas de negocio

| ID | Regla |
|---|---|
| RN-01 | Las mediciones reales serán obtenidas de las estaciones físicas a través de Supabase. |
| RN-02 | La plataforma web no modificará las mediciones originales de los sensores. |
| RN-03 | Cada medición deberá tener una fecha y hora asociadas. |
| RN-04 | Las variables deberán mostrarse con sus unidades correspondientes. |
| RN-05 | Los rangos de referencia dependerán del tipo de planta y del método de medición. |
| RN-06 | Una medición faltante no deberá interpretarse como un valor de cero. |
| RN-07 | Los datos desactualizados deberán identificarse visualmente. |
| RN-08 | Las alertas y recomendaciones serán generadas mediante el motor de análisis inteligente. |
| RN-09 | El chatbot deberá utilizar las mediciones disponibles y los resultados del motor inteligente. |
| RN-10 | Las recomendaciones serán informativas y no activarán dispositivos físicos automáticamente. |
| RN-11 | Cuando no exista un rango de referencia validado, la variable deberá mostrarse sin una clasificación agronómica concluyente. |
| RN-12 | Los datos simulados deberán distinguirse claramente de las mediciones reales. |
| RN-13 | La plataforma monitoreará inicialmente una sola planta. |
| RN-14 | Los rangos de referencia se configurarán internamente en el backend. |
| RN-15 | La IA generativa no deberá modificar las mediciones ni las clasificaciones determinadas por el motor inteligente. |
| RN-16 | Los reportes deberán utilizar los mismos datos y criterios de análisis que el resto del sistema. |
| RN-17 | Los correos se enviarán únicamente al destinatario autorizado y configurado. |
| RN-18 | Los envíos automáticos estarán condicionados a la disponibilidad del servicio de programación y del backend. |
| RN-19 | Las recomendaciones deberán considerar la disponibilidad, validez y actualidad de las mediciones. |
| RN-20 | El sistema no deberá cambiar silenciosamente a datos simulados cuando falle la conexión con Supabase. |

## 11. Modos de funcionamiento

### 11.1. Modo simulado

Permitirá desarrollar y probar las funcionalidades mediante archivos JSON con mediciones de prueba.

Los datos simulados deberán respetar el contrato de datos definido para la aplicación.

Este modo permitirá trabajar sin depender de la disponibilidad de los prototipos físicos.

### 11.2. Modo real

Permitirá consultar las mediciones registradas por las estaciones físicas en Supabase.

En caso de errores de conexión, ausencia de registros o mediciones desactualizadas, el sistema deberá informar al usuario.

Ambos modos deberán utilizar los mismos servicios, reglas de análisis y formatos de respuesta.

## 12. Estados de las mediciones

| Estado | Descripción |
|---|---|
| Normal | La medición se encuentra dentro del rango de referencia establecido. |
| Precaución | La medición presenta una condición que requiere atención preventiva. |
| Crítico | La medición se encuentra fuera de los límites críticos validados. |
| Sin datos | No existe una medición disponible. |
| Desactualizado | La medición supera el tiempo máximo de antigüedad permitido. |
| Inválido | La medición no cumple las condiciones de validación. |
| Sin referencia | No existe un rango de referencia validado para interpretar la medición. |

Los límites y condiciones específicas se establecerán en la documentación del motor inteligente.

## 13. Navegación de la plataforma

| Sección | Contenido |
|---|---|
| Dashboard | Resumen general de las condiciones monitoreadas. |
| Suelo | Mediciones y gráficas correspondientes al suelo. |
| Meteorología | Mediciones y gráficas ambientales. |
| Historial | Consulta de registros históricos y estadísticas. |
| Alertas | Alertas activas y recomendaciones. |
| Reportes | Resúmenes y envío de correos electrónicos. |
| Chatbot | Asistente conversacional accesible desde la plataforma. |

El chatbot podrá implementarse mediante un botón flotante disponible en las diferentes secciones.

## 14. Criterios generales de aceptación

El prototipo deberá permitir:

- Consultar y visualizar las mediciones de ambas estaciones.
- Mostrar las unidades y fechas de las mediciones.
- Actualizar automáticamente la información.
- Identificar la ausencia o antigüedad de los datos.
- Consultar información histórica mediante gráficas.
- Generar alertas mediante reglas de conocimiento.
- Mostrar recomendaciones justificadas.
- Responder preguntas utilizando las mediciones disponibles.
- Mantener protegidas las credenciales privadas.
- Funcionar inicialmente con datos simulados.
- Integrarse posteriormente con las estaciones físicas.
- Manejar errores sin interrumpir innecesariamente la aplicación.

Como funcionalidad complementaria, se buscará demostrar la generación y el envío de un resumen por correo electrónico.

## 15. Funcionalidades fuera del alcance

Las siguientes funcionalidades no forman parte del prototipo inicial:

- Registro e inicio de sesión de usuarios.
- Administración de múltiples usuarios.
- Monitoreo de múltiples plantas o terrenos.
- Interfaz de configuración de cultivos.
- Activación automática de sistemas de riego.
- Aplicación automática de fertilizantes.
- Predicciones mediante Machine Learning.
- Aplicación móvil nativa.
- Integración con pronósticos meteorológicos externos.
- Notificaciones mediante WhatsApp.
- Exportación de reportes a PDF o Excel.

## 16. Priorización del desarrollo

| Prioridad | Descripción |
|---|---|
| Crítica | Funcionalidad indispensable para el funcionamiento principal del prototipo. |
| Alta | Funcionalidad importante que complementa el funcionamiento principal. |
| Media | Funcionalidad adicional que se desarrollará después de completar las actividades críticas. |
| Baja | Funcionalidad opcional, condicionada al tiempo disponible. |

El equipo deberá priorizar las funcionalidades críticas y altas antes de comenzar las actividades de prioridad media o baja.

## 17. Dependencias y restricciones

- El modo real depende de la disponibilidad de las estaciones físicas y Supabase.
- Los rangos agronómicos dependen del tipo de planta, las unidades y las características de los sensores.
- El chatbot generativo depende de la disponibilidad y límites de la API de Gemini.
- El envío de correos depende de la configuración del proveedor de correo electrónico.
- Los reportes programados requieren un backend activo o un servicio de ejecución programada.
- El desarrollo deberá ajustarse al tiempo disponible del equipo.
