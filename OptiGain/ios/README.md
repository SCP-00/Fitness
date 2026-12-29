# OptiGain para iPhone · piloto nativo

Cliente SwiftUI para llevar al gimnasio una sesión preparada en el PC. Requiere iOS 17 o superior. El motor sigue ejecutándose en el PC. El piloto incluye lectura opcional de Salud. Quedan pendientes la firma para dispositivos y la vista 3D.

## Probar con simulador

Desde esta carpeta en un entorno con Xcode y XcodeGen ejecuta `xcodegen generate` y abre el esquema OptiGain. Selecciona un simulador iPhone y ejecuta la app. El [flujo de macOS](https://github.com/SCP-00/Fitness/actions/workflows/ios.yml) comprueba la interoperabilidad del contenedor y genera una compilación para simulador si supera las pruebas. El ZIP resultante no se instala en un teléfono físico.

Para probar los controles sin importar archivos, pulsa **Probar una sesión de ejemplo**. Las series de ejemplo solo se conservan en memoria y no pueden exportarse.

Para crear un ejemplo desde esta carpeta usa Node 24 y `node transfer.mjs create /tmp`. Guarda sample.ogplan en Archivos del simulador. La clave de prueba es «Prueba pública 🏋️». El ejemplo usa la fecha UTC. No lo incorpores al historial real.

## Entrenar

1. En Agenda del PC elige una sesión pendiente de fuerza y abre Entrenar sin conexión. Selecciona OptiGain para iPhone. Guarda el .ogplan cifrado en Archivos.
2. En el teléfono abre el plan con su contraseña. Registra la carga, las repeticiones y, si quieres, las repeticiones en reserva y qué te limitó. Los calentamientos tienen un botón separado.
3. Para continuar tras el cierre conserva y vuelve a abrir **el mismo archivo**. Generar otro plan crea otro identificador. El borrador cifrado permanece en el dispositivo incluso después de compartir el resultado.
4. Elige Preparar registro cifrado y guarda el .rbs. En el PC selecciona Recibir sesión y revisa las series antes de confirmar. Evita registrar el mismo día en los dos dispositivos.

No hay sincronización automática. La app no registra datos en días distintos del programado. El temporizador muestra el tiempo restante al volver a la app. No emite avisos en segundo plano.

## Salud y descanso

En Inicio abre **Salud y descanso** y pulsa **Consultar Salud** para solicitar acceso de lectura a pasos y sueño. Puedes omitirlo. Los pasos se consultan desde la medianoche local. La ventana de sueño va desde el mediodía anterior hasta el mediodía de hoy, limitada a la hora actual. Incluye las siestas que caigan dentro de esa ventana. Si hay varias fuentes, el piloto muestra el nombre de la que tiene más registros de sueño. No suma los registros de distintos proveedores. Descuenta tramos de vigilia de la misma fuente y excluye el tiempo en cama sin fases de sueño.

La consulta es temporal. El archivo de sesión no incluye estos datos. Una lectura sin muestras se indica como **Sin datos**. El simulador comprueba el flujo de entrenamiento y hay pruebas de intervalos sintéticos en main.swift. Quedan por probar los permisos, la procedencia del reloj y los resultados con un iPhone físico firmado.
