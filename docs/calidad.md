# Cómo comprobar OptiGain

Revisión del 29 de diciembre de 2026. Código de escritorio [90c9ecc](https://github.com/SCP-00/Fitness/tree/90c9ecc/OptiGain). Las comprobaciones usan modelos del proyecto, registros sintéticos y un vídeo público. No necesitan un perfil personal.

## Qué aprende el entrenador

En **Entrenar**, la estimación de repeticiones acompaña al objetivo del plan. En **¿Por qué esta referencia?** se comparan los errores de dos formas de predecir tu primera serie efectiva.

- Se toman sesiones anteriores del mismo lugar, ejercicio y carga en las últimas 12 semanas. Se conserva como máximo una observación por fecha. Quedan fuera el día actual, calentamientos, descargas y series con un limitante registrado distinto del músculo objetivo.
- Con tres fechas útiles se muestra la mediana de hasta ocho días, su rango y el tamaño de la muestra. El rango es el mínimo y máximo observados, sin garantías para mañana.
- Para cada una de hasta ocho fechas de prueba, se simula qué habrían anticipado la mediana y el último registro usando solo datos previos. Se mide el error absoluto en repeticiones. Se elige el último registro si hay cuatro pruebas o más, gana al menos dos de cada tres y reduce el error medio al menos 0,5 repeticiones.
- Si el agarre limitó la serie de gemelos, el resultado sigue en el historial y en la comparación con el objetivo a igual carga. Se excluye de esa estimación de capacidad. La estimación por sí sola no sube el peso.

El [motor de descanso](../OptiGain/engine/src/lib.rs) considera hasta siete días de las últimas cuatro semanas. Compara pares consecutivos de series con la misma carga y repeticiones en reserva registradas. Cuenta tanto las caídas como los días en que se mantuvieron repeticiones y reserva. Para extender una pausa necesita al menos tres días estables y un 75 % de estabilidad a ±15 segundos de la pausa propuesta. El aumento máximo es de un minuto por pausa y debe caber en el tiempo disponible. Estos umbrales son decisiones de producto pendientes de validación longitudinal.

[Estimador](../OptiGain/ui/desktop/forecast.ts) · [Pruebas](../OptiGain/scripts/forecast.test.mjs) · [Prueba visual](../OptiGain/scripts/forecast-layout.mjs). Con nueve días ficticios, el último limitado por agarre, la pantalla mostró la referencia de 11 repeticiones calculada con los ocho días útiles. Se comprobó el formulario en modo normal y concentración a ocho anchos entre 320 y 1366 píxeles.

## Movimiento y contacto

Hay 54 ejercicios y cuatro variantes de estudio. Las cifras de cada fila corresponden a pruebas distintas sobre los mismos movimientos y no deben sumarse.

| Prueba | Cobertura y resultado |
|---|---|
| Rig y anclajes | 18.396 poses en 348 combinaciones de movimiento, figura y esfuerzo. Pasaron los límites de los anclajes cubiertos. |
| Autocolisión por regiones | 11.484 poses, 33 por combinación. Sin cruces detectados de arista contra cara en los pares seleccionados por [skin-pairs](../OptiGain/scripts/skin-pairs.mjs). |
| Barrido de superficie | 11.136 intervalos, 32 por combinación. Sin cruces detectados entre manos, dedos o antebrazos y zonas de torso, pelvis o piernas. |
| Barrido de esferas internas | 17.568 intervalos y 16.338.240 comprobaciones de pares, sin avisos. |
| Equipo y colchoneta | 54 movimientos con accesorios, nueve poses por figura y esfuerzo, 2.916 en total. Máximos medidos de 0,69 mm en colchoneta y 0,104 mm en rodillo, dentro de las tolerancias de 8 y 0,2 mm respectivamente. |

La altura firmada respecto a la superficie permite detectar un pie o una cabeza que hayan atravesado por completo una colchoneta delgada. También se mide la distancia al apoyo en cuadrupedia y puentes. Los correctivos de codos, rodillas y grupos musculares dependen de la pose. Estas deformaciones visuales no miden activación ni presiones de tejido.

El [barrido continuo](../validation/continuous.mjs) interpola linealmente los vértices entre dos poses. Busca cambios de signo del volumen orientado en los tramos monótonos del polinomio cúbico y comprueba si el punto cae dentro del triángulo. Se prueba en ambas direcciones. No cubre todos los contactos entre aristas, tangencias, fronteras, caras coplanares, dedos de una misma mano ni el equipamiento en movimiento continuo. Las trayectorias reales del rig pueden apartarse de esa interpolación. **Queda pendiente la revisión biomecánica independiente de cada ejercicio.**

## Proyectos Blender y vídeo

Las dos figuras se reabrieron en Blender 4.3.2 con 21 clips por figura y texturas integradas. Para diez clips por figura se evaluó la malla en nueve instantes tras reabrir. Una prueba de orden de carga cubre el fallo de correctivos al abrir primero el crunch. El validador glTF indicó cero errores y cuatro advertencias por GLB relacionadas con las tangentes generadas y la jerarquía de la malla con esqueleto. Conviene comprobar materiales y transformaciones al cambiar de visor.

En la [prueba pública de sentadillas](https://github.com/SCP-00/Fitness/actions/runs/52472323493) se siguieron 65 de 65 fotogramas a 5 imágenes por segundo. Se detectaron dos ciclos completos y se descartó un fragmento. La diferencia mediana de la rodilla izquierda proyectada fue de unos 2,5° frente a la referencia de TensorFlow. Es una comparación 2D con otro estimador en un solo vídeo. No establece precisión clínica ni permite calificar la técnica de una persona.

## Repetir las comprobaciones

Desde la raíz del repositorio con Node 24, las dependencias instaladas y una terminal Bash, ejecuta lo siguiente. La auditoría completa de malla puede tardar varios minutos. Las dos pruebas de superficie devuelven un código de error si detectan un cruce. La prueba discreta también rechaza movimientos ausentes o repetidos.

```sh
set -e
cd OptiGain
node scripts/restore-rigs.mjs
npm run build
node scripts/rig.test.mjs
node scripts/tissue.test.mjs
STRICT_BODY=1 node scripts/audit-body.mjs
for level in 0 1 2; do
  EFFORT=$level SAMPLES=9 FACES=1 node scripts/contact.test.mjs
done
node --experimental-strip-types --test scripts/forecast.test.mjs
node scripts/forecast-layout.mjs
cd ..
node validation/check-surface.mjs
node validation/check-continuous.mjs --all
```

Para una pasada corta, sustituye `--all` por identificadores, por ejemplo `row goblet crunch`. El [README](../README.md) incluye las órdenes para exportar a Blender. La [compilación de Windows](../.github/workflows/windows.yml) ejecuta una selección de pruebas y comprueba la instalación y la reversión en un entorno aislado. El paquete sigue siendo un piloto sin firma.

## Comparar las dos figuras sin WebGL

La ficha visual es un HTML autónomo generado a partir de capturas reales del visor sin conexión. Permite pasar de inicio a punto de giro, cambiar de movimiento y exportar observaciones por fase a JSON. El texto solo permanece en memoria hasta que cierres o recargues. No incluye vídeo, historial ni telemetría.

Con el visor generado en la raíz del repositorio y `CHROME_PATH` apuntando al ejecutable de Chrome o Chromium, ejecuta lo siguiente desde esa raíz.

```sh
node validation/capture.mjs OptiGain-Estudio.html capturas m
node validation/capture.mjs OptiGain-Estudio.html capturas f
node validation/gallery.mjs capturas revision.html "$(git rev-parse --short HEAD)"
node validation/check-gallery.mjs revision.html
```

Usa una carpeta de capturas distinta por versión. La comprobación de la ficha decodifica las imágenes, rechaza duplicados inesperados y ensaya la navegación y exportación local de dos notas ficticias.

En esta versión hay 232 capturas y 222 imágenes distintas. Las sentadillas con y sin pausa comparten el inicio. El press de pecho y la prensa de piernas reutilizan las mismas posturas para cada pareja de máquinas de gimnasio y parque. La ficha señala estos casos. Falta modelar las diferencias geométricas de cada máquina.
