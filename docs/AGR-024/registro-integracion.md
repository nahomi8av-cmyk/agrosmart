# AGR-024 — Integración con las estaciones físicas y pruebas del sistema

## 1. Objetivo

Verificar la integración de los componentes de AgroSmart, incluyendo las estaciones de monitoreo, los proyectos de Supabase, el backend, la API REST, el motor inteligente, AgroBot, la interfaz web y los servicios de generación y envío de reportes.

## 2. Fecha de verificación

7 de diciembre de 2026.

## 3. Entorno de pruebas

- Sistema operativo: Windows.
- Entorno de ejecución: Node.js v24.11.1.
- Backend: Express.
- Bases de datos: Supabase y PostgreSQL.
- Proveedor generativo: Google Gemini.
- Servicio de correo: SMTP de Gmail.
- Interfaz: HTML, CSS, JavaScript y Chart.js.
- Fuentes de datos verificadas: mock y supabase.
- Rama de integración: feature/AGR-024-system-integration.

## 4. Integración con las estaciones

### 4.1. Estación de suelo

Se verificó la consulta de registros reales almacenados en Supabase y su transformación al contrato interno de AgroSmart.

Variables monitoreadas:

- Temperatura del suelo.
- Humedad del suelo.
- pH.
- Conductividad eléctrica.
- Nitrógeno.
- Fósforo.
- Potasio.

Durante la prueba integral, la estación presentó mediciones desactualizadas. El último registro disponible correspondió al 2 de diciembre de 2026 a las 18:56:54 UTC.

El sistema conservó las mediciones disponibles, identificó su antigüedad y evitó utilizarlas como evidencia suficiente de las condiciones actuales de la planta.

La consulta exitosa de registros almacenados no confirma una nueva transmisión física de la estación.

### 4.2. Estación meteorológica

Se verificó la consulta de registros reales de la estación meteorológica y la transformación de las seis variables principales:

- Temperatura ambiental.
- Humedad ambiental.
- Velocidad del viento.
- Dirección del viento.
- Precipitación.
- Luminosidad.

También se verificó la representación de los acumulados adicionales de precipitación cuando se encuentran disponibles.

Durante la prueba integral, la estación meteorológica presentó información vigente. El último registro consultado correspondió al 7 de diciembre de 2026 a las 07:25:07 UTC.

Las mediciones invalidadas por posibles ceros ambiguos no se presentaron como valores cero confirmados.

## 5. Verificación de la API REST

Se ejecutaron consultas de integración sobre los principales endpoints de lectura utilizando Supabase como fuente de datos.

| Endpoint | Resultado | Fuente |
|---|---|---|
| GET /api/v1/health | Aprobado | supabase |
| GET /api/v1/dashboard | Aprobado | supabase |
| GET /api/v1/soil/latest | Aprobado | supabase |
| GET /api/v1/weather/latest | Aprobado | supabase |
| GET /api/v1/soil/history | Aprobado | supabase |
| GET /api/v1/weather/history | Aprobado | supabase |
| GET /api/v1/analysis | Aprobado | supabase |
| GET /api/v1/alerts | Aprobado | supabase |
| GET /api/v1/reports/daily | Aprobado | supabase |

Resultado: nueve endpoints de lectura consultados satisfactoriamente, sin errores.

Los endpoints de chatbot y envío de correo se verificaron adicionalmente mediante sus respectivas interfaces y pruebas de integración.

## 6. Integración del motor inteligente

Durante la prueba con datos reales se obtuvieron los siguientes resultados:

| Indicador | Resultado |
|---|---|
| Fuente de datos | supabase |
| Disponibilidad del suelo | stale |
| Disponibilidad meteorológica | available |
| Estado general | insufficient_data |
| Estado de los datos | partial |
| Referencias agronómicas | unavailable |
| Variables evaluadas | 13 |
| Alertas generadas | 3 |
| Recomendaciones generadas | 3 |

El motor inteligente identificó las limitaciones de disponibilidad, calidad y referencias agronómicas.

Las reglas individuales y combinadas fueron verificadas mediante escenarios controlados y pruebas automatizadas desarrolladas durante las actividades correspondientes.

No se aplicaron referencias sintéticas de demostración a las mediciones reales.

## 7. Verificación de la interfaz

Durante el desarrollo y la integración progresiva se verificaron las siguientes secciones:

| Sección | Resultado |
|---|---|
| Dashboard general | Aprobado |
| Monitoreo del suelo | Aprobado |
| Monitoreo meteorológico | Aprobado |
| Historial y estadísticas | Aprobado |
| Gráficas mediante Chart.js | Aprobado |
| Alertas y recomendaciones | Aprobado |
| AgroBot | Aprobado |
| Panel conversacional flotante | Aprobado |
| Reportes diarios | Aprobado |
| Envío manual de correo | Aprobado |

Se comprobó la representación de mediciones faltantes, inválidas y desactualizadas, así como los estados de carga, errores de conexión, resultados vacíos y consultas históricas truncadas.

Las verificaciones de diseño responsivo se realizaron durante el desarrollo de las interfaces.

## 8. Integración de AgroBot

Se verificó la comunicación mediante POST /api/v1/chat y la utilización de Gemini para responder preguntas relacionadas con las mediciones de AgroSmart.

Durante las pruebas con datos reales, AgroBot identificó correctamente una humedad del suelo de 29.8 %, indicando que la medición se encontraba desactualizada y que no existían referencias agronómicas validadas para interpretarla.

También se verificaron durante el desarrollo:

- Consultas de mediciones.
- Consultas de estadísticas históricas.
- Historial conversacional.
- Preguntas de seguimiento.
- Respuesta alternativa del sistema experto.
- Identificación de datos simulados.
- Control de solicitudes.
- Renderización segura de respuestas.

El frontend no realiza consultas directas a Gemini.

## 9. Reportes y notificaciones

Se verificó la generación de reportes correspondientes a las últimas 24 horas, incorporando mediciones, estadísticas, alertas, recomendaciones y limitaciones de información.

Se realizaron pruebas satisfactorias de:

- Generación de reportes con datos simulados.
- Generación de reportes con datos reales.
- Envío manual desde la interfaz.
- Recepción del correo electrónico.
- Control de frecuencia entre envíos.
- Funcionamiento con el servicio de correo deshabilitado.
- Ejecución automática mediante una tarea programada.

Para verificar la tarea programada se utilizó temporalmente una frecuencia de un minuto, confirmando la recepción del correo.

La configuración definitiva prevista establece un envío diario a las 08:00 horas, utilizando la zona horaria America/Mexico_City.

El envío automático requiere que el backend permanezca ejecutándose.

## 10. Revisión de seguridad

Se realizaron las siguientes comprobaciones:

| Verificación | Resultado |
|---|---|
| Archivo .env excluido mediante .gitignore | Aprobado |
| Archivo .env no rastreado por Git | Aprobado |
| Ausencia de commits de .env en el historial consultado | Aprobado |
| Búsqueda de nombres de variables sensibles en el frontend | Sin coincidencias |

Las conexiones con Supabase, Gemini y Gmail se gestionan desde el backend.

Estas verificaciones constituyen una revisión preliminar de seguridad y no una auditoría exhaustiva de secretos o infraestructura.

## 11. Control de recursos

El sistema incorpora mecanismos para limitar el consumo innecesario de recursos externos:

- Actualización periódica del monitoreo cada 60 segundos.
- Utilización de un endpoint consolidado para el dashboard.
- Reutilización de registros históricos al cambiar de variable.
- Límites de registros por consulta.
- Control de solicitudes simultáneas.
- Control de frecuencia del chatbot.
- Control de frecuencia de envío de correos.
- Ausencia de solicitudes automáticas a Gemini.
- Respuesta alternativa ante indisponibilidad del proveedor generativo.

Las pruebas de integración se realizaron de manera controlada para respetar las limitaciones de los servicios gratuitos.

## 12. Regresión final

Comando ejecutado:

`npm test`

Resultados:

| Indicador | Resultado |
|---|---:|
| Pruebas ejecutadas | 4669 |
| Pruebas aprobadas | 4669 |
| Pruebas fallidas | 0 |
| Pruebas canceladas | 0 |
| Pruebas omitidas | 0 |
| Pruebas pendientes | 0 |
| Porcentaje de aprobación | 100 % |
| Duración | 19955.946 ms |

La regresión final concluyó satisfactoriamente.

## 13. Limitaciones identificadas

- La estación de suelo presentó mediciones desactualizadas.
- No se confirmó una nueva transmisión física de la estación de suelo durante la prueba final.
- No se dispone de referencias agronómicas validadas y compatibles con la planta monitoreada.
- La compatibilidad espacial entre las estaciones no se encuentra confirmada.
- Algunas mediciones meteorológicas presentan posibles ceros ambiguos.
- Las consultas históricas pueden encontrarse truncadas por los límites establecidos.
- El envío automático de reportes requiere que el servidor permanezca ejecutándose.
- Las respuestas generativas dependen de la disponibilidad y cuota del proveedor.
- Algunas respuestas de Gemini pueden presentar fechas explícitamente identificadas en UTC.

Estas limitaciones no impiden la operación del prototipo y se comunican mediante los mecanismos de disponibilidad, calidad y análisis inteligente.

## 14. Incidencias

Durante las verificaciones finales reportadas no se identificaron errores críticos que impidieran el funcionamiento de AgroSmart.

No fue necesario modificar el código fuente durante esta etapa.

## 15. Evidencias

Se obtuvieron capturas y resultados correspondientes a:

- Consultas de los endpoints de lectura.
- Dashboard con datos simulados y reales.
- Monitoreo de ambas estaciones.
- Historial, gráficas y estadísticas.
- Alertas y recomendaciones.
- AgroBot y su panel flotante.
- Respuesta alternativa.
- Generación de reportes.
- Envío manual y automático de correo.
- Comprobaciones preliminares de seguridad.
- Resultados de las pruebas automatizadas.

Las evidencias deberán conservarse sin incluir credenciales privadas.

## 16. Conclusión

La integración de los componentes principales de AgroSmart se completó satisfactoriamente.

El sistema permite consultar mediciones simuladas y reales, representar información agroambiental, generar análisis mediante un sistema experto, proporcionar respuestas conversacionales y distribuir reportes por correo electrónico.

La aplicación identifica las limitaciones de las mediciones y evita generar conclusiones agronómicas sin información o referencias suficientes.

La regresión final de 4669 pruebas aprobadas y las verificaciones manuales respaldan la preparación del prototipo para su entrega académica, considerando las limitaciones documentadas.