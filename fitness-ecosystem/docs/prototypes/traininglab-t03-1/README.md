# T03.1 · Prototipo navegable de Inicio y Progreso v2 (TrainingLab Unificado)

Prototipo **documental**, autocontenido y sin dependencias nuevas. Base de esta ronda (U1) `4a5c0c5d340c5b76ab57a87b76d546cc73eeaaee`, rama `opencode/t03-1-inicio-prototipo`, worktree `worktrees/t03-1-inicio-prototipo` (bases anteriores `f607bcd0138729360328c8b92296588a5c3c912a` y `24139baf52dd1a5d00d239cfe192a0a8536395ab`). Sigue la composición de [`01-inicio.png`](../../traininglab-frontend-concepts/01-inicio.png) y el orden de navegación de la [sección 4 del plan maestro](../../PLAN_MAESTRO_TRAININGLAB.md#4-rediseño-de-traininglab-unificado).

## Alcance

- **Inicio** con saludo, fecha y racha; entrenamiento del día dominante y equipamiento arriba; récords, **Mi evolución** y calendario abajo.
- Dos estados del mismo Inicio: **Iniciar entrenamiento** y **Continuar**. El interruptor de la barra superior alterna entre ellos; el botón principal también inicia la sesión de demostración.
- **Navegación**: no hay flechas. El control «Ocultar navegación» / «Mostrar navegación» (`aria-expanded`) pliega el rail en escritorio y la barra inferior en móvil.
- **ZEN desde Inicio**: «Abrir en ZEN» funciona en ambos estados. Con sesión nueva se abre el primer ejercicio sin series; con sesión en curso se abre el ejercicio pendiente con las dos series previas. Registrar una serie de ejemplo y volver a Inicio conserva el estado; al reabrir ZEN siguen el ejercicio y las series.
- **Equipamiento**: cuatro SVG locales (`recursos/mancuernas.svg`, `banca.svg`, `barra.svg`, `bandas.svg`) con texto alternativo. «Disponibilidad de hoy» es un ajuste diario reversible, distinto del perfil: desactivar un equipo avisa en las filas que lo necesitan y se restablece con un clic. «Editar equipo» abre un formulario de ejemplo con Guardar y Cancelar; nada se persiste.
- **Rutinas**: semana, biblioteca y detalle. Día y rutina van juntos: elegir un día cambia el detalle y elegir una rutina marca su día. Cada línea muestra carga × repeticiones y descanso.
- **Medidas**: pestañas, anatomía 2D con puntos seleccionables que abren su guía, registro/guía y gráfica comparable de cintura. La gráfica declara periodo, eje en centímetros, fechas y escala; incluye tabla textual con valores inicial, final y delta, objetivo condicional y aviso si el método cambió. La guía de cintura sigue F3/Navy (ombligo en hombres, punto más estrecho del torso en mujeres). La fecha es texto estático `22/11/2026`: la edición validada se retoma en T03.3.
- **Progreso v2 (U1)**: sustituye la antigua vista «Mi evolución» en `#/progreso`, conservando el bloque de marcas con carga × repeticiones y el estado «Aún faltan registros comparables».
  - **Cabecera**: periodo seleccionable (30 días / 7 días / 1–7 nov sin registros) y una conclusión corta; el rango se repite como etiqueta en cada bloque, no una explicación por tarjeta.
  - **Escritorio**: rendimiento y exposición en paralelo; debajo, actividad, medidas y marcas. **Móvil** (≤900 px): conclusión y rendimiento antes de la figura; la lista equivalente de zonas va después.
  - **Rendimiento**: press de banca `60 → 62,5 kg × 8` con dos sesiones fuente (`27 oct` y `17 nov 2026`, tres series cada una), dominadas estables y peso muerto con una sola marca sin par. El punto del gráfico, su fila, la actividad y el detalle enlazan con la sesión de origen; el punto responde a `Enter`/`Espacio`.
  - **Exposición**: contorno local `recursos/body-map.png` (copia de [`../../assets/body-map.png`](../assets/body-map.png), con leyendas Frente/Espalda), dos marcadores —pecho con series, gemelos sin registros— y una **lista equivalente de botones** alcanzable por Tab. La leyenda declara unidad (series de trabajo) y periodo. El recorrido zona → ejercicio → sesión está comprobado. No se ha movido ni integrado `docs/prototypes/muscle-map-2d.html`.
  - **Actividad y medidas**: distingue día entrenado, descanso previsto y sin registro; «Ver cintura en Medidas» abre la guía F3/Navy con unidad (cm), referencia y método. Se mantienen un caso con una sola lectura (peso) y otro con métodos incompatibles (hombros). No hay puntuación global ni índice inventado.
  - **Recorrido**: Inicio → Progreso → banca → cada una de sus dos sesiones → volver al resumen, conservando el periodo y la selección de zona.
- Datos **sintéticos** (Wendy, noviembre de 2026). No se lee ni escribe datos de la aplicación; los botones ajenos a este alcance avisan de que son demostración.

## Cómo abrirlo

Abrir `index.html` directamente en el navegador, o servir esta carpeta:

```powershell
cd fitness-ecosystem/docs/prototypes/traininglab-t03-1
npx serve .
```

Rutas por hash: `#/inicio`, `#/zen`, `#/rutinas`, `#/equipamiento`, `#/medidas`, `#/progreso`. `#/historial` y `#/ajustes` muestran un panel de «fuera del alcance de T03.1» para comprobar que la navegación no queda colgada.

## Verificación reproducida

```powershell
cd fitness-ecosystem/docs/prototypes/traininglab-t03-1
node --check app.js
node --check verificar.mjs
node verificar.mjs
cd ../../../../../..
git diff --check
```

`verificar.mjs` usa el Chromium de Playwright ya instalado en el repositorio. En los cuatro viewports comprobó: sin flechas y `aria-expanded` del control de navegación; escala 16/14/20 px; CTA dentro de la primera pantalla; foco de 2 px por Tab; ZEN nuevo y reanudado con conservación de serie; imágenes locales cargadas con `alt`; disponibilidad diaria y avisos; edición de equipo con guardar/cancelar; coherencia día/rutina y prescripciones con descanso; punto 2D y su guía; gráfica con periodo, escala, fechas, tabla, delta, objetivo y método. Para U1 añade: cambio de periodo por teclado con puntos y etiquetas nuevos; Tab a los cuatro controles de zona (marcador y lista, cubierta y vacía); `tap` real en móvil sobre ambas zonas; `Enter` en el punto del gráfico; estado sin datos sin figura ni sesiones; cuatro enlaces a sesiones de origen; recorrido por las dos sesiones y vuelta con el periodo conservado; cintura abre su guía en Medidas; orden móvil (conclusión y rendimiento antes de la figura); cero desplazamiento horizontal y cero errores de consola.

Salida real de la última ejecución:

```text
1440x900: navegación, ZEN, equipo, Rutinas, Medidas, Progreso v2, foco y overflow OK
1280x720: navegación, ZEN, equipo, Rutinas, Medidas, Progreso v2, foco y overflow OK
390x844: navegación, ZEN, equipo, Rutinas, Medidas, Progreso v2, foco y overflow OK
1868x939: navegación, ZEN, equipo, Rutinas, Medidas, Progreso v2, foco y overflow OK
Capturas y resultados en ...\traininglab-t03-1\capturas
```

| Viewport | Acción principal (y) | Foco por Tab | Desplazamiento horizontal | Consola |
| --- | --- | --- | --- | --- |
| 1440 × 900 | sí (y = 601 px) | `outline: 2px solid` en `#primaryCta` | 0 | sin errores |
| 1280 × 720 | sí (y = 607 px) | ídem | 0 | sin errores |
| 390 × 844 | sí (y = 677 px) | ídem | 0 | sin errores |
| 1868 × 939 | sí (y = 601 px) | ídem | 0 | sin errores |

El detalle medido está en [`capturas/verificacion.json`](capturas/verificacion.json). Capturas generadas por el script (no tomadas a mano):

- `capturas/inicio-iniciar-{1440x900,1280x720,390x844,1868x939}.png` · `capturas/inicio-continuar-{1440x900,1280x720,390x844,1868x939}.png`
- `capturas/inicio-nav-oculta-{1440x900,390x844}.png` · `capturas/inicio-equipo-no-disponible-{1440x900,390x844}.png`
- `capturas/zen-nuevo-1440x900.png` · `capturas/zen-reanudado-{1440x900,390x844}.png`
- `capturas/rutinas-{1440x900,390x844}.png` · `capturas/equipamiento-1440x900.png`
- `capturas/medidas-{1440x900,390x844}.png`
- `capturas/progreso-{1440x900,390x844}.png` · `capturas/progreso-sin-datos-1440x900.png` · `capturas/progreso-sesion-1440x900.png`

Las antiguas capturas `evolucion-*.png` se retiraron: la ruta ya no muestra «Mi evolución» y el verificador genera `progreso-*.png` en su lugar.

## Límites y entrega

Este prototipo **no** modifica `traininglab/apps/desktop`, no conecta datos reales, no guarda medidas ni sustituye los flujos actuales. El selector de disponibilidad diaria no se conecta a producto hasta que se revise su contrato. El mapa muscular independiente sigue con su aprobación específica y no se ha trasladado aquí: el contorno es el recurso interno del prototipo y los marcadores son de demostración. La capa de exposición **no** es el mapa de fuerza con referencia externa pendiente en producto; ese contrato sigue cerrado a aprobación del dueño. No hay instalador nuevo: la [regla de cierre](../../../../AGENTS.md) se aplica cuando el rediseño se integre en la aplicación, no a este artefacto documental. Siguiente paso seguro: revisión visual del dueño (PNG y JSON anteriores) y de Sol, y solo después integrar desde el commit aprobado.
