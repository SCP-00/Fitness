# OptiGain · Relojes, sueño y nutrición

Revisión del 29 de diciembre de 2026. Los flujos de importación que se describen abajo se identificaron en el código de escritorio. El resto son propuestas de integración. Esta revisión no incluyó pruebas con un reloj físico, solicitudes a proveedores ni acceso a historiales personales.

## Qué se puede hacer con Windows y un iPhone

**Apple Watch → Salud del iPhone → archivo ZIP o XML → OptiGain.** Este flujo manual sirve para el Series 4 sin instalar otra aplicación en el reloj. La [tabla de compatibilidad de Apple](https://support.apple.com/es-la/118490) indica que la serie tiene un límite de versión de watchOS. Para la primera sincronización automática priorizaríamos una aplicación de iPhone que lea Salud, sin exigir una nueva app de watchOS.

1. Comprueba en Salud que aparezcan tus datos del reloj. En el iPhone, entra en Salud, toca la foto de perfil y selecciona [Exportar todos los datos de salud](https://support.apple.com/es-es/guide/iphone/iph5ede58c3d/ios).
2. Guarda el ZIP en un lugar privado. En Windows abre **Diario de recuperación → Importar de Apple Salud** y selecciona el ZIP o el archivo export.xml o exportar.xml extraído.
3. Elige una fuente por indicador. Los pasos solapados se prorratean por tiempo y el sueño descuenta la vigilia explícita de la misma fuente.
4. Comprueba la vista previa antes de confirmar. El [lector de Salud](../OptiGain/ui/desktop/health.ts) conserva los valores existentes, usa hora de Colombia por defecto o la zona local del dispositivo y agrupa el sueño de mediodía a mediodía. Lee sueño, pasos, energía ingerida, proteína, peso, pulso en reposo, HRV y entrenamientos como actividad sin series detalladas.
5. Para BitePal, entra en **Nutrición → Traer datos de BitePal → Elegir CSV**. El [lector de nutrición](../OptiGain/ui/desktop/nutrition.ts) requiere `Fecha` y `Calorias_Consumidas`. Admite `Pasos` y `Proteina_g` si el archivo los incluye. Si ya importaste los datos del reloj, revisa los días solapados. Este formato corresponde al lector existente y podría cambiar en otra versión de BitePal.

**Consejo práctico.** Si la misma comida ya figura en Salud y BitePal, elige una sola fuente para energía y proteína. Para evitar que un total parcial quede guardado como definitivo, importa días completos. Si viajas, compara las fechas con las del dispositivo de origen.

## A quién pedir acceso

El permiso para leer datos de una persona lo concede esa persona en su dispositivo o cuenta. Los programas de socios y los formularios de publicación sirven para autorizar la aplicación. Ningún correo de soporte sustituye ese consentimiento.

| Integración | Canal oficial | Qué solicitar o comprobar |
| --- | --- | --- |
| BitePal | [hi@bitepal.app](mailto:hi@bitepal.app) · [soporte](https://bitepal.app/help/contact) | Pedir canal técnico, esquema de exportación y disponibilidad de API. No se confirmó una API pública ni que escriba nutrientes en Salud o Health Connect. |
| Apple HealthKit | [Configurar en Xcode](https://developer.apple.com/documentation/Xcode/configuring-healthkit-access) · [Apple Developer Support](https://developer.apple.com/support/) | Activar la capacidad en iPhone, explicar el propósito y pedir acceso por dato. Soporte atiende incidencias. |
| Health Connect | [Publicación en Google Play](https://developer.android.com/health-and-fitness/health-connect/publish?hl=es-419) | Completar la declaración de apps de salud en Play Console y justificar los permisos usados. |
| Samsung | [Procedimiento y solicitud de socio](https://developer.samsung.com/health/data/process.html) · [consultas](https://developer.samsung.com/health/partnerships/contact-us) | Usar primero Health Connect. Para distribuir el SDK directo, presentar el paquete Android y huella SHA-256 de firma. Escribir datos requiere un código de acceso. |
| Garmin | [Garmin Connect Developer Program](https://developer.garmin.com/gc-developer-program/) · [Preguntas frecuentes](https://developer.garmin.com/gc-developer-program/enterprise/program-faq/) | Para varios usuarios, solicitar Starter si se necesita una API directa. Confirmar capacidad, condiciones y entrega de datos antes de diseñar el servidor. |
| Polar Flow | [b2bhelpdesk@polar.com](mailto:b2bhelpdesk@polar.com) · [AccessLink v4](https://www.polar.com/polar-api-v4/) | Soporte de API. El registro de cliente se inicia en el [portal de AccessLink](https://admin.polaraccesslink.com) y los usuarios autorizan por OAuth 2.0. |
| Fitbit y Pixel Watch | [Google Health API](https://developers.google.com/health/about?hl=es) · [verificación](https://developers.google.com/health/app-verification?hl=en) | En una integración en la nube, configurar OAuth de Google y revisar los alcances restringidos. Google indica que la antigua API web de Fitbit dejó de funcionar el 2 de noviembre de 2026. |

## Implementación recomendada

### 1. Android con Health Connect

Comprobar [disponibilidad en el teléfono](https://developer.android.com/health-and-fitness/health-connect/availability). Se necesita Android 9 o superior y Google Play Services. Desde Android 14 forma parte del sistema. En versiones anteriores compatibles se instala desde Google Play. El trabajo inicial debe centrarse en sincronizar al abrir la aplicación o pulsar **Actualizar datos**.

| Función seleccionada | Permisos de lectura de Health Connect | Tipos de HealthKit en iPhone |
| --- | --- | --- |
| Pasos | `READ_STEPS` | `stepCount` |
| Sueño | `READ_SLEEP` | `sleepAnalysis` |
| Energía ingerida y proteína | `READ_NUTRITION` | `dietaryEnergyConsumed`, `dietaryProtein` |
| Entrenamientos externos | `READ_EXERCISE` | `workoutType()` |
| Frecuencia cardíaca en reposo | `READ_RESTING_HEART_RATE` | `restingHeartRate` |
| Pulso durante una sesión | `READ_HEART_RATE` | `heartRate` |

Añadir el prefijo `android.permission.health.` en el manifiesto. Pedir cada permiso solo cuando la función esté implementada y la persona la elija. El [esquema diario publicado](../OptiGain/ui/desktop/daily.ts) solo admite los tres primeros grupos de la tabla. Ampliar y versionar el esquema antes de importar pulso o entrenamientos externos. Consultar [tipos y permisos](https://developer.android.com/health-and-fitness/health-connect/data-types).

- Usar [aggregate() para los pasos](https://developer.android.com/health-and-fitness/health-connect/read-data). Una lectura vacía debe mostrar «Sin datos disponibles». Un cero registrado debe seguir siendo cero cuando el tipo de dato lo admite.
- Para datos de otras apps, el acceso predeterminado abarca hasta 30 días antes de la primera autorización. Comprobar si existe la función y solicitar [lectura de historial](https://developer.android.com/codelabs/health-connect) solo para importar más antigüedad. Posponer el acceso en segundo plano.
- [Galaxy Watch](https://developer.samsung.com/health/health-connect-faq.html) pasa por Samsung Health en el teléfono. [Garmin Connect](https://support.garmin.com/en-GB/?faq=JToBEy0jfe6pIygark2Ui5) comparte datos en un solo sentido hacia Health Connect en Android 14 o superior después de sincronizar el dispositivo. Ninguna ruta garantiza pulso en directo.
- Para una API directa de Garmin, Starter ofrece entrega por envío del proveedor, usuarios limitados y sin historial anterior. Esto añade infraestructura al proyecto local. La [API personal](https://developer.garmin.com/gc-developer-program/personal/personal-faq) está pensada para datos propios.

### 2. iPhone con HealthKit

El [piloto de iPhone](../OptiGain/ios/README.md) incluye lectura opcional de pasos y sueño. En **Salud y descanso** pulsa **Consultar Salud** para pedir acceso. Los datos quedan en el dispositivo y se excluyen del archivo de sesión. La firma y la prueba con hardware real siguen pendientes. [Apple protege la decisión de lectura](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data). Una consulta vacía no permite distinguir entre datos ausentes y acceso denegado. Ofrecer ayuda para revisar permisos y mantener el registro manual.

Antes de distribuir, revisar [App Review 5.1.3](https://developer.apple.com/app-store/review/guidelines/es/). Evitar publicidad, seguimiento de terceros y almacenamiento de información personal de salud en iCloud desde la app. Las transferencias al PC deberían limitarse a los campos elegidos, con confirmación previa y un archivo cifrado compatible.

### 3. Criterios de aceptación de la sincronización

- Mostrar origen, hora de actualización, intervalo cubierto y motivo de cada omisión. Distinguir un fallo de conexión, una lectura vacía y una lectura válida.
- Conservar los valores manuales ante conflictos y permitir revisar correcciones de la fuente. Repetir la misma importación debe añadir cero duplicados.
- Guardar un cursor por tipo y origen, actualizado únicamente después de guardar todos los cambios. Probar correcciones y eliminaciones con [Health Connect Changes](https://developer.android.com/health-and-fitness/health-connect/sync-data) y [HKAnchoredObjectQuery](https://developer.apple.com/documentation/HealthKit/HKAnchoredObjectQuery).
- Al desconectar, detener lecturas y ofrecer borrar únicamente los datos importados de esa fuente. Nunca borrar una sesión manual por la retirada de un permiso.
- Probar dos dispositivos, sueño que cruza medianoche, cambio de zona horaria, permiso parcial y datos tardíos. No confundir energía consumida en comidas con energía gastada en ejercicio. Un entrenamiento del reloj sin desglose de series no aporta repeticiones, cargas ni esfuerzo percibido.
- Enseñar al usuario qué observaciones apoyan una recomendación. Ante datos incompletos, evitar alterar las cargas por una sola señal del reloj.

## Borrador para BitePal

**Asunto** — Integración opcional de datos de nutrición con OptiGain

Hola, equipo de BitePal.

Desarrollamos OptiGain, una aplicación gratuita de entrenamiento de fuerza con código abierto y almacenamiento local. Queremos que cada persona pueda consultar sus propios totales diarios de energía ingerida y proteína junto a sus entrenamientos.

¿Disponen de una API de lectura con autorización individual o de un programa de integraciones? ¿Qué campos y unidades incluyen sus exportaciones CSV? ¿Escriben energía ingerida y proteína en Apple Salud o Health Connect? Agradeceríamos la documentación y las condiciones para una aplicación de código abierto, o el contacto del equipo encargado.

Gracias por su ayuda.

Este borrador no se ha enviado. Para las consultas iniciales, basta describir el caso de uso y pedir un ejemplo sintético sin datos personales.

## Actualización de un archivo elegido

En navegadores compatibles con la selección de archivos mediante identificador, el formulario de Salud ofrece **Vigilar un archivo de Salud**. Solo observa el archivo elegido mientras el diálogo permanece abierto. Comprueba su nombre, tamaño y fecha de modificación cada 30 segundos con la ventana visible y al recuperar el foco. Si el archivo cambia, regenera la vista previa. Al cerrar el diálogo se detiene la vigilancia. Si el proveedor sustituye el archivo con otro identificador, puede ser necesario seleccionarlo de nuevo.

El usuario sigue generando o recibiendo el ZIP o XML por separado y confirma cada incorporación al diario. Esto no lee sensores del reloj ni establece una conexión permanente con HealthKit o Health Connect. Si el selector avanzado no está disponible, usa la importación manual. La prueba con un identificador simulado se ejecuta tras compilar con `node scripts/watch-health.test.mjs`.

## Pulso en directo

En Entrenar, pulsa **Conectar pulsómetro** y elige un dispositivo que anuncie el servicio Bluetooth Heart Rate. Lee las notificaciones de Heart Rate Measurement, interpreta el formato de 8 o 16 bits y descarta la medición cuando el sensor informa de contacto insuficiente. Tras diez segundos sin datos, deja de presentar la última cifra como actual. Al salir de la vista o desconectar se elimina la suscripción. El pulso en entrenamiento no se guarda como pulso en reposo ni modifica la dosis.

La disponibilidad depende de [Web Bluetooth](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API) y de la transmisión del sensor. Un reloj que escribe en Salud no necesariamente transmite este servicio. Si la función no aparece, usa la importación de archivos. No se ha verificado con hardware físico ni en WebView2. Las pruebas locales usan paquetes de ejemplo y un sensor simulado.

## Revisar las porciones y fechas

Si BitePal aparece en el XML de Salud, el selector permite elegirlo como fuente de calorías o proteína. OptiGain cuenta una sola vez los registros con atributos idénticos y muestra la cantidad excluida. Activa **Contar también porciones idénticas** únicamente si esas entradas representan porciones distintas. El cambio abarca el indicador y la fuente seleccionados. Al cambiar de fuente o zona horaria se reinicia la elección. Un registro con otra fecha de creación se conserva por separado.

Las fechas se agrupan en hora colombiana por defecto. La opción local utiliza la zona del equipo que importa el archivo, incluidos los cambios de horario. El sueño se reparte al mediodía. Una siesta que pertenezca a un día todavía futuro queda fuera hasta la próxima importación. Revisa los datos antes de confirmar porque la aplicación conserva los valores diarios ya guardados.
