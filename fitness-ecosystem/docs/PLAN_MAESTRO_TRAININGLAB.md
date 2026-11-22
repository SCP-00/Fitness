# TrainingLab Unificado · Plan maestro de producto y tablero para agentes

> **Estado de este documento.** Revisión del 2026-11-21 sobre `main`, commit `8b2f103`. Sustituye al tablero del 20 de noviembre; la evidencia de aquella revisión se conserva en el **Anexo** al final.
>
> **Cifras recomprobadas contra el repositorio hoy** (no copiadas): `node scripts/build-exercise-media-manifest.mjs --check` → `manifest is up to date: 115 entries`; **36 GIF** en `traininglab/apps/desktop/public/exercises/gifs/`; los **37 IDs** de la cola de la sección 5 no aparecen en `asset-manifest.json` (comprobado uno a uno). 115 + 37 = 152, coherente con el catálogo declarado.
>
> **Este archivo guarda tareas, dependencias y decisiones. La evidencia numérica de cada ronda va en `AGENT_HANDOFF.md`.**

**Objetivo.** Una persona que instala TrainingLab en Windows puede preparar su semana, registrar una sesión con el teclado, tomar medidas corporales guiadas y entender qué ha cambiado desde el mes pasado. Todo funciona en una sola aplicación gratuita, local y sin cuenta. TrainingLab sustituirá por completo a BodyLab cuando pueda recuperar sus datos y reproducir sus funciones. El teléfono conserva una experiencia cómoda para registrar en el gimnasio.

**La primera entrega que probaría con el dueño** es un recorrido completo con datos de ejemplo de ocho semanas. El usuario registra su cintura, abre su rutina, ve qué hizo la última vez, acepta o corrige la carga sugerida, registra una serie y encuentra ambos cambios en Progreso. Ese recorrido permite juzgar la unificación mucho antes de terminar todas las pantallas.

Las cifras del catálogo proceden del código y el manifiesto de la revisión indicada arriba. Las metas de calidad que siguen son criterios propuestos para las entregas futuras.

## 1. Qué debe ganar la persona que entrena

| Momento | Comportamiento de la aplicación | Cómo se demuestra |
|---|---|---|
| Primera apertura | Ofrece **Entrenar ahora**, **Crear mi rutina** e **Importar historial**. Las medidas y el coach se pueden configurar después. | Una instalación limpia permite registrar la primera serie sin cuenta, conexión ni cuestionario corporal obligatorio. |
| Antes de entrenar | Hoy muestra la sesión, duración prevista, equipo y ajustes por disponibilidad. Cada ejercicio permite consultar su última ejecución y el motivo de la sugerencia. | Cambiar de gimnasio o acortar la sesión produce un plan viable. El historial conserva los valores originales. |
| Durante la sesión | La tabla de series conserva el foco, la última carga, las repeticiones y el descanso. La técnica, los sustitutos y el historial aparecen al lado en PC. | Con la prescripción precargada se registra una serie con una confirmación. Editar, deshacer y continuar funciona íntegramente con teclado. |
| Al medirse | Una guía muestra dónde colocar la cinta o calibre, la postura, la unidad y la última medición comparable. Se puede registrar solo la medida elegida. | Introducir `75,5`, corregir una entrada y recuperar ambas fechas produce el resultado esperado en pantalla, exportación y restauración. |
| Al revisar el mes | Progreso alinea medidas corporales, rendimiento por ejercicio y exposición semanal sobre el mismo periodo. Cada cifra abre sus registros de origen. | La persona puede contestar «¿mejoró mi remo?», «¿cómo cambió mi cintura?» y «¿cuántas semanas entrené?» sin interpretar colores ambiguos. |
| Al cambiar de PC | Una copia local recupera perfil, sesiones, medidas, rutinas, ajustes y procedencia de los datos. | Una instalación limpia restaura la copia y reproduce el historial y los cálculos. |

**Referencia competitiva.** Tomar de Hevy la continuidad entre rutina, registro e historial por ejercicio, y de Fitbod la adaptación al equipo, al tiempo y al rendimiento reciente. El compromiso de TrainingLab será ofrecer historial completo, progresión explicable y antropometría trazable en el mismo escritorio. El criterio de éxito será completar estas tareas con usuarios y datos reales. [Funciones gratuitas y Pro de Hevy](https://help.hevyapp.com/hc/en-us/articles/33106320824727-Everything-You-Need-to-Know-About-the-Hevy-App-2026-Features-Guide) · [Cómo construye la sesión Fitbod](https://help.fitbod.me/hc/en-us/articles/360004429814-How-Fitbod-Creates-Your-Workout)

## 2. Tablero maestro y orden de ejecución

Cada fila comienza pendiente. La casilla se marca al adjuntar el resultado indicado. Los responsables son **roles** que pueden desempeñar agentes pequeños distintos en sesiones sucesivas.

| Hecho | ID | Responsable | Depende de | Entrega verificable |
|---|---|---|---|---|
| [ ] | T00 | Coordinación y QA | — | Inventario «función actual → destino → datos → prueba». Cubrir las ocho páginas de BodyLab, ambas apps de escritorio, web/LAN, importadores, copias, CLI y MCP. Registrar una línea base de accesibilidad, tiempos y tamaño del instalador. |
| [ ] | T01 | Datos | T00 | Contrato de copia unificada, exportador completo de transición para BodyLab, importación con vista previa y prueba de restauración. |
| [ ] | T02 | Antropometría | T00 | Catálogo de medidas y cálculos con unidad, protocolo, fuente, población aplicable, limitaciones y ejemplos de referencia reproducibles. |
| [ ] | T03 | Frontend | T00 | Sistema visual y navegación de §4. Prototipo navegable de Inicio, Mis Rutinas, Equipamiento, Sesión, Progreso, Medidas, Historial y Ajustes con datos vacíos, normales y densos. |
| [ ] | T04 | Registro y progresión | T01–T03 | Primer recorrido vertical completo descrito arriba. Incluye explicación de carga, corrección de series, descanso, cierre y recuperación tras reiniciar. |
| [ ] | T05 | Antropometría y frontend | T04 | [Matriz de paridad](PARIDAD_BODYLAB_TRAININGLAB.md) y comparación de instantáneas archivadas integradas en la rama local de T05. Siguen pendientes funciones de medición, composición, referencias, evolución y exportación. Cada fila de T00 enlaza su prueba. |
| [ ] | T06 | Biblioteca visual | T00 | Auditoría de cobertura, personaje base y piloto de tres ejercicios. Tras aprobar el piloto, lotes revisados hasta resolver los 37 huecos identificados. |
| [ ] | T07 | Modelos locales | T04 | Coach y resúmenes opcionales, evaluación con casos fijos, cancelación y funcionamiento completo con el servidor del modelo apagado. |
| [ ] | T08 | QA de producto | T05–T07 | Ensayo de migración, pruebas con usuarios, accesibilidad, rendimiento en PC, prueba en iPhone y verificación de instaladores. |
| [ ] | T09 | Distribución | T08 | TrainingLab pasa a ser la descarga principal. Se actualizan instalador, accesos directos, LAN, Pages, README y actualización. Queda publicada una vía para recuperar instalaciones antiguas. |
| [ ] | X01 | Investigación visual | T06 | Evaluación opcional del 3D conforme a la sección 7. Independiente de la publicación de TrainingLab. |

### Reparto vigente (decisión del dueño, 2026-11-22)

| Rol | Responsable | Tarea |
|---|---|---|
| Orquestación | **GPT‑6.2 Sol** | Define alcance y criterios de cada entrega, fija el SHA inicial, revisa decisiones y coordina la integración. |
| Agente principal | **OpenCode** | Implementa y verifica las entregas de interfaz en su worktree. Devuelve SHA, resultados y capturas. |
| Apoyo de datos y revisión | **Freebuff (Codebuff)** | Prepara inventarios y contratos acotados en un worktree propio. En esta ronda audita el estado de Medidas. |

Los nombres del anexo identifican responsables de rondas anteriores. Sol asigna un responsable y un conjunto de archivos por entrega. La evidencia queda registrada en el relevo.

**Trabajo paralelo.** Tras T00 pueden avanzar datos, diseño, antropometría y biblioteca. OpenCode implementa por entregas acotadas y Sol verifica el alcance y la integración. T03 arranca con el shell y los dos recorridos de §4 sobre los contratos de datos existentes.

## 3. Unificación de datos, antropometría y progresión

### Migrar sin perder lo que ya entrenó el usuario

Hay una condición concreta para retirar BodyLab. Su archivo `.bodylab` actual exporta perfil, medidas, instantáneas y metadatos. Su base de datos también contiene series y esfuerzos máximos. El enlace v2 aporta historial de entrenamiento y resultados derivados, y el backup de TrainingLab tiene su propio contrato. **La migración debe probar qué recupera de cada origen.** Las dos aplicaciones tienen identificadores Tauri diferentes. [Exportador actual de BodyLab](bodylab/apps/web/src/pages/ExportImport.tsx) · [Base de datos de BodyLab](bodylab/apps/web/src/lib/db.ts) · [Copia de TrainingLab](traininglab/apps/desktop/src/lib/backup.ts)

1. **Conservar la identidad instalada de TrainingLab**, `com.traininglab.desktop`. Publicar una última versión de transición de BodyLab con «Exportar todo para TrainingLab». Inventariar IndexedDB y preferencias locales antes de diseñar el paquete. El usuario elige el archivo en la nueva app. Este procedimiento también sirve para perfiles de navegador que viven en orígenes distintos.
2. **Versionar la copia unificada** e incluir perfil, medidas e instantáneas completas, series, sesiones, máximos, rutinas, equipo, preferencias, estado del modelo local y los demás datos persistentes detectados en T00. Mantener lectores para `.bodylab`, enlace v1/v2, backup TrainingLab y los importadores JSON/CSV y Symmetry que ya admite cada producto. La vista previa enumera qué aporta el archivo y qué queda fuera de ese formato.
3. **Importar con recibo.** Validar primero, mostrar cantidades y conflictos por entidad, generar copia previa y aplicar la operación de forma atómica. Conservar UUID y procedencia. Un mismo ID y contenido se omite al reimportar. Un mismo ID con contenido diferente conserva la versión local y presenta la otra para resolución explícita. Registros parecidos con IDs distintos aparecen para revisión cuando puedan proceder de la misma sesión importada.
4. **Probar la vuelta completa.** Sembrar ambas apps con datos solapados y exclusivos, migrar, reimportar, reiniciar y restaurar en una instalación limpia. Comparar por ID y campo, además de totales. Simular archivo incompleto, cuota agotada y cierre durante la importación. Mantener disponible el instalador de transición y el historial de origen.
5. **Privacidad de la unificación.** Revisar qué información llega actualmente a la copia automática, al espejo del agente, al coach y al modo LAN compartido. Las medidas corporales nuevas permanecen privadas en el dispositivo por defecto. Ampliar el contenido compartido requiere una selección explícita y visible.

### Qué cálculos llegan a la pantalla

| Dato | Uso en TrainingLab | Regla de implementación |
|---|---|---|
| Peso, perímetros y medidas bilaterales | Último valor, cambio desde la fecha elegida, gráfica e historial con protocolo | Conservar unidad y precisión originales. Comparar el mismo sitio anatómico, lado y método. Situar las mediciones reales en sus fechas. |
| Estatura, cintura y composición estimada | Mostrar indicadores existentes del núcleo que sean aplicables al perfil | Documentar fórmula, entradas, método, fuente y límites. Distinguir valor medido y estimación. Convertir metros y centímetros una sola vez en la frontera de datos. |
| Rendimiento por ejercicio | Última serie comparable, récord y tendencia de 1RM estimado cuando corresponda | Reutilizar la lógica existente. Respetar peso por mancuerna, peso total, asistencia, lastre y peso corporal. Una máquina o variante diferente conserva su identidad. |
| Repeticiones, esfuerzo, equipo y tiempo | Sugerir la siguiente carga o repetición con un motivo breve y editable | Usar el motor de progresión como fuente de decisión. Identificar las transferencias entre ejercicios como estimaciones de entrenador y contrastarlas con el primer registro real. |
| Exposición por grupo muscular | Mostrar series y frecuencia en el periodo elegido | Mantener separadas exposición, objetivos antropométricos y condición física. La evolución de un perímetro por sí sola no permite atribuir un cambio a músculo, grasa o fuerza. |

**Ejemplo de aceptación.** Si la cintura pasa de 84 a 82 cm y el usuario completa más repeticiones de remo con la misma carga, Progreso muestra ambos cambios con sus fechas. La próxima sugerencia de remo cita las series y el esfuerzo que la justifican. Si falta la segunda medición, la tarjeta corporal ofrece «Volver a medir» y la progresión del remo sigue disponible.

**Referencia externa de fuerza.** Conservar abierta la investigación por ejercicio. Para integrar una norma, documentar población, protocolo, unidades, relación defendible con la región corporal y variables admitidas, especialmente estatura. Si la fuente carece de una variable requerida, presentar el límite al dueño. La integración del prototipo muscular conserva su aprobación independiente. [Protocolo antropométrico](ANTHROPOMETRY_MEASUREMENT_PROTOCOL.md) · [Evidencia y límites de las sugerencias actuales](SFR_TRANSFER_EVIDENCE_2026-11-13.md)

## 4. Rediseño de TrainingLab Unificado

**Dirección vigente del dueño, 2026-11-22.** Las [seis referencias visuales](traininglab-frontend-concepts/README.md) definen la distribución de escritorio. Conservar el orden, la relación entre columnas, la densidad útil y las acciones principales de cada referencia. Aplicar la identidad de **TrainingLab** con componentes propios. La meta es que completar una serie, corregir una medida o entender la próxima sesión resulte fácil y agradable.

### Ventana, navegación y color

- **Ventana.** Usar una barra superior compacta con un botón visible para mostrar u ocultar la navegación lateral. Retirar las flechas propias de volver y avanzar de esa barra. Mantener los controles nativos de Windows en el ejecutable.
- **Barra lateral.** Marca TrainingLab arriba. Orden: **Inicio**, **Mis Rutinas**, **Mi Equipamiento**, **Progreso y Estadísticas**, **Medidas**, **Historial de Entrenamientos** y **Ajustes**. La fila activa tiene fondo destacado, icono, texto y una marca lateral. Abajo, avatar y nombre del perfil local. Mostrar continuidad de entrenamiento si hay datos. Nivel y XP quedan como concepto de una posible fase posterior y requieren una regla explícita antes de habilitarse.
- **Paleta.** Grafito para fondo y superficies, cobre para acciones principales, foco y selección. Ampliación propuesta: azul o turquesa para series gráficas diferenciadas, verde moderado para disponibilidad o tarea completada, ámbar para récords y avisos, rojo para errores. Acompañar los estados con texto o iconos. Los cambios corporales se presentan con signo, fecha y unidad, sin juicio por la dirección del cambio.
- **Adaptación.** A 1440 × 900 reproducir la distribución de paneles de referencia. A 1280 × 720 plegar el panel de contexto cuando proceda. A 390 × 844 priorizar la acción, apilar paneles y conservar acceso directo a registro, técnica e historial. Mantener objetivos táctiles de 44 px, foco visible, zoom al 200 % y alternativas para alto contraste y movimiento reducido.

### Pantallas y recorridos

| Pantalla | Distribución | Comportamiento y datos |
|---|---|---|
| **Inicio** | Saludo, fecha y racha arriba. Primera fila con entrenamiento de hoy como panel dominante y equipamiento en cuadrícula 2 × 2 a la derecha. Segunda fila con récords, evolución y calendario. | «Iniciar entrenamiento» o «Continuar» domina. Ofrecer «Abrir en ZEN» desde la misma tarjeta y reutilizar la sesión al cambiar de vista. Mostrar acceso rápido a disponibilidad e imágenes por tipo de equipo. La tarjeta del día muestra rutina, duración estimada, ejercicios y equipo. Descanso y ajustes del día son secundarios. El calendario sale de sesiones registradas y los récords enlazan al historial. |
| **Mis Rutinas** | Título y «Nueva rutina», barra semanal, lista guardada a la izquierda y detalle a la derecha. Acción «Iniciar rutina» al pie del detalle. | Seleccionar un día o rutina muestra sus ejercicios, demostración, series, repeticiones, carga, descanso y equipo. Editar, reordenar y empezar con los flujos existentes. Semana conserva sus acciones dentro de esta experiencia y los enlaces actuales quedan accesibles. |
| **Sesión activa** | Cabecera con rutina, progreso, cronómetro, pausa y finalizar. Área principal con demostración y tabla de series. A la derecha, cola de ejercicios y temporizador circular de descanso. | Diferenciar serie actual, completada y pendiente. «Completar serie / iniciar descanso» es la acción primaria. Ajustar carga o repeticiones, editar una serie y continuar desde teclado. En móvil, campo y botón preceden a la demostración y la cola es desplegable. |
| **Mi Equipamiento** | «Añadir equipo», filtros Todos, Fuerza, Cardio y Accesorios. Inventario en dos columnas con tarjeta por elemento. Columna derecha de resumen y planificación. | Mostrar especificaciones y disponibilidad por perfil de equipo. Vincular el inventario con la planificación. Mostrar capacidad o peso solo si el cálculo está definido para ese equipo. Lista de deseos queda para una entrega posterior. |
| **Progreso y Estadísticas** | Selector de periodo y cuatro KPIs arriba. Cuadrícula 2 × 2: evolución de fuerza, exposición por grupo muscular, evolución corporal y recomendaciones de progresión. | Usar sesiones completadas, volumen registrado, tiempo y racha con definiciones y estados vacíos. Distinguir 1RM estimada, récord registrado, exposición y fuerza de referencia. Las recomendaciones de carga, repeticiones o volumen requieren una base visible y confirmación antes de aplicar. |
| **Historial de Entrenamientos** | Periodo y búsqueda arriba, sesiones cronológicas a la izquierda y detalle a la derecha. | Mostrar fecha, duración, volumen, ejercicios y récords reales. Seleccionar una sesión abre sus series y el resumen por grupos cuando los datos lo permitan. En móvil, pasar de lista a detalle y volver conservando la selección. |
| **Medidas** | «Registrar medida», pestañas Perímetros, Pliegues Cutáneos, Anchuras Óseas y Composición. Tres columnas en escritorio: anatomía, registro y guía, evolución. | Peso y cintura tienen acceso rápido. Mostrar última lectura, fecha, unidad y variación comparable. Guardar o corregir en un formulario con fecha editable, teclado decimal y confirmación. Desplegar «Cómo se mide» junto al dato. |
| **Ajustes** | Secciones claras para perfil, accesibilidad, datos privados, importación, exportación y coach. | Conservar respaldo, restauración y enlaces existentes. Ejercicios queda accesible desde Rutinas y Sesión. Entrar al coach desde las recomendaciones o los ajustes del día según la tarea. |

### Medidas: contenido de cada pestaña

- **Perímetros.** Anatomía con puntos seleccionables, registro reciente y guía de cinta. A la derecha, evolución de lecturas comparables y resumen corporal. Empezar con cintura, cadera y perímetro del brazo relajado. La guía del brazo relajado sirve a los IDs históricos de bíceps y tríceps. Brazo flexionado y pliegue tricipital tienen guías distintas.
- **Pliegues Cutáneos.** Vista anatómica, registro en mm, guía de plicómetro y tendencia. Publicar sumas y estimaciones solo para el conjunto de sitios y método documentados. Subescapular, pantorrilla y la suma de seis de la referencia requieren validar catálogo, método y comparabilidad antes de habilitarlos. Revisar los protocolos suprailiaco y pectoral antes de incorporar sus cuadros. Omitir clasificaciones como «Óptimo» sin criterios respaldados.
- **Anchuras Óseas.** Reparos marcados en el modelo, registro en cm y guía del instrumento. La evolución usa medidas comparables. Simetría y proporción requieren datos y criterios definidos. La masa ósea procede de una fuente compatible identificada, nunca de inferirla solamente de anchuras.
- **Composición.** Peso, grasa, masa magra y otros indicadores disponibles con fuente, método y fecha. Distinguir lecturas registradas y estimaciones. Las series con unidades diferentes tienen ejes identificados o gráficas separadas.
- **Recursos.** Usar las fichas bilingües con marcadores editables, la comparación de tensión de cinta y la secuencia de uso del plicómetro del paquete de Antropometría. Revisar cada recorte contra el protocolo antes de conectarlo. La anatomía de Medidas orienta el registro; el mapa de exposición, la fuerza de referencia y el experimento 3D conservan objetivos y criterios independientes.

### Progreso: revisión de Symmetry y del mapa 2D

La [auditoría de las 36 capturas](AUDITORIA_SYMMETRY_TRAININGLAB_2026-11-22.md) orienta el próximo prototipo de Progreso. Cada resumen enlaza con ejercicios y registros de origen. El adjunto del dueño fija como referencia el modelo 2D interno con frente, espalda y zonas inspeccionables. Exposición, fuerza frente a referencia y objetivos antropométricos conservan su significado. La interfaz y los datos son locales.

### Revisión del dueño: Inicio aprobado y ocho ajustes

La distribución de T03.1 queda aprobada desde el candidato f607bcd. La [tarjeta operativa de la ronda](T03-1_REVISION_FRONTEND.md) define los cambios detallados, los responsables y su comprobación. Incluye legibilidad, navegación lateral plegable, acceso a ZEN, equipo, evolución de entrenamiento y los dos ajustes de Medidas. La puntuación de evolución y el prototipo muscular independiente conservan revisiones separadas.

### Entregas para OpenCode y aceptación

1. **T03.1 · Sistema visual e Inicio.** Crear un prototipo navegable con sidebar, colores, superficies, tarjetas y estados compartidos. Reproducir primero la composición de Inicio y los accesos a Rutinas, Equipamiento y Medidas. Validar el orden de lectura y la acción principal en PC y móvil.
2. **T03.2 · Rutinas → Sesión → Historial.** Probar selección, edición, inicio y reanudación. Registrar una serie con teclado en PC y tacto en móvil, corregirla, finalizar y encontrarla en Historial. Confirmar descanso y previsualización de técnica.
3. **T03.3 · Medidas → Progreso.** Registrar peso o cintura, abrir la guía, guardar con coma decimal, corregir fecha o valor y localizar la lectura tras recargar. Asegurar que el selector de periodo y las unidades se entienden. Conectar solo cálculos y protocolos existentes o validados.
4. **T03.4 · Equipamiento, Ajustes y paridad.** Editar equipo real y ver su efecto en los ejercicios disponibles. Confirmar acceso restante, filtros, copias, importación, restauración y navegación anterior. Extender la interfaz a estados vacíos y registros densos.

Probar con datos de ejemplo y con el flujo real, sin que los ejemplos del mockup se conviertan en datos de producción. Capturar 1440 × 900 y 390 × 844, comprobar 1280 × 720 y verificar que una persona nueva puede registrar, encontrar técnica y corregir sin ayuda. La [guía de UX y accesibilidad](DESIGN_DECISIONS_2026-11-07.md) conserva los requisitos transversales. El [relevo](AGENT_HANDOFF.md) registra el paquete de Antropometría y los archivos de referencia.

## 5. Biblioteca de ejercicios con GPT Image

**Inventario comprobado.** TrainingLab contiene **152 ejercicios**. El manifiesto cubre **115 con GIF o imagen**, incluidos **36 con GIF**. Quedan **37 sin esos medios**. Algunas fichas ya ofrecen un dibujo como alternativa. Recalcular el cruce por `exerciseId` al empezar cada lote y conservar las demostraciones existentes que correspondan a la variante. [Resolución de medios en la app](traininglab/apps/desktop/src/features/exercises/media.ts) · [Generador del manifiesto](scripts/build-exercise-media-manifest.mjs)

**Una referencia visual compartida.** Crear una hoja maestra de un adulto ficticio con vistas frontal, lateral, posterior y tres cuartos. Fijar proporciones, ropa que deje visibles las articulaciones, calzado, iluminación, fondo, escala y convenciones para representar equipo. Entregar la imagen maestra en cada petición y editar el fotograma inicial aprobado para obtener el final. Registrar versión de la hoja, modelo de GPT Image utilizado, prompt, referencias y coste del intento. La consistencia se comprueba visualmente entre pares y lotes. [Guía oficial de generación y edición de imágenes](https://developers.openai.com/api/docs/guides/image-generation)

| Lote | Ejercicios pendientes por ID |
|---|---|
| [ ] **Piloto · 3** | `bird-dog`, `band-row`, `bulgarian-split-squat` |
| [ ] **Empujes · 9** | `push-up-plus`, `pike-push-up`, `diamond-push-up`, `band-chest-press`, `deficit-push-up`, `pseudo-planche-push-up`, `archer-push-up`, `dumbbell-squeeze-press`, `band-overhead-press` |
| [ ] **Tracción, piernas y cadera · 11** | `lying-hip-abduction`, `tibialis-raise`, `sumo-squat`, `banded-hip-abduction`, `clamshells`, `fire-hydrants`, `table-row`, `band-curl`, `prone-y-raise`, `nordic-curl`, `band-lat-pulldown` |
| [ ] **Tronco · 3** | `copenhagen-plank`, `hollow-body-hold`, `hollow-rock` |
| [ ] **Cardio y circuitos · 11** | `mtb-steady-ride`, `mtb-hill-intervals`, `stair-intervals`, `jump-rope-intervals`, `burpee-circuit`, `metcon-circuit`, `shadow-boxing-intervals`, `tabata-bodyweight`, `jump-rope-steady`, `bike-sprint-intervals`, `stair-climb-steady` |

**Receta por ejercicio para el agente editorial**

1. Leer la entrada de catálogo, los rasgos de equipo, la técnica específica y la demostración dibujada, si existe. Redactar una ficha de cinco líneas con variante, apoyos, equipo, fase visible y error que la imagen debe evitar. Para bandas y soportes, especificar el punto de anclaje.
2. Escoger la representación adecuada. Movimiento dinámico → inicio y final. Isométrico → una posición sostenida bien explicada. Circuito → secuencia identificada. Cardio por intervalos → imagen de la actividad más pauta temporal obtenida del catálogo. Un fotograma puede enseñar la postura en bicicleta, pero la alternancia de esfuerzos se comunica con tiempo y texto.
3. Usar este prompt base: *«Usa la hoja maestra adjunta. Representa [exerciseId y variante], fase [fase], vista [ángulo]. Mantén visibles [articulaciones, apoyo y recorrido]. Equipo [descripción y anclaje]. Conserva personaje, vestuario, cámara y escala de la referencia. Encuadre de cuerpo y equipo completos. Fondo neutro, sin texto ni logotipos»*.
4. Revisar la pareja en paralelo, tanto completa como en la miniatura real de la aplicación. Un revisor con conocimiento técnico verifica anatomía, equilibrio, agarre, equipo, anclaje y correspondencia con la variante. Añadir descripción ES/EN y la indicación «Demostración ilustrada». Si hay un error, la ficha conserva su alternativa previa hasta resolverlo.
5. Comprimir los recursos aprobados, regenerar el manifiesto con el script existente y comprobarlo con `node scripts/build-exercise-media-manifest.mjs --check`. Probar las rutas en biblioteca, sesión, instalador y LAN. Guardar las hojas maestras y descartes fuera del paquete distribuido.
6. **Control de gasto elegido por el dueño.** Ejecutar primero los tres pilotos. Informar coste total, coste por ejercicio aprobado, reintentos, tamaño y defectos. Calcular el siguiente presupuesto con el coste **por aprobado**, incluidos los descartes. Solicitar el techo de cada lote antes de generarlo y detener la cola al alcanzarlo. Nunca activar GPT Image desde la aplicación del usuario.

## 6. Cómo dirigir modelos pequeños sin sacrificar calidad

### Agentes que construyen el producto

El coordinador conserva contratos, decisiones y orden de integración. Cada agente pequeño recibe **una tarjeta, un ejemplo correcto y un criterio de parada**. Asignaciones adecuadas incluyen migrar un componente, verificar una fórmula ya documentada, preparar tres fichas visuales, añadir una fixture o comprobar una ruta del manifiesto. Reservar para el coordinador los cambios de esquema, los conflictos entre apps, las afirmaciones científicas nuevas y la decisión de publicar.

```markdown
### [ ] Txx.n — Resultado observable
- Responsable / revisor:
- Estado: pendiente | en curso | revisión | bloqueada | hecha
- Depende de:
- Leer primero:
- Archivos que puede modificar:
- Entrada de ejemplo → salida esperada:
- Criterio de aceptación y comando:
- Presupuesto de tiempo, tokens o imágenes:
- Resultado, commit y evidencia:
- Bloqueo o punto exacto de reanudación:
```

**Instrucción reutilizable para el agente:** «Abre la tarjeta y los archivos indicados. Reproduce el caso inicial. Entrega el cambio mínimo que satisface la salida esperada. Ejecuta el comando de aceptación y registra su salida real. Si necesitas cambiar un contrato compartido, una fórmula o el directorio asignado, devuelve el caso concreto al coordinador. Tras dos intentos con el mismo fallo, adjunta la reproducción para que otro agente pueda continuar».

Trabajar en ramas o worktrees por tarjeta. Un solo responsable edita cada archivo compartido durante una ronda. El coordinador revisa el diff, reproduce la aceptación y actualiza el tablero. Un agente distinto revisa migraciones y contenido técnico. Así un modelo económico puede avanzar con poco contexto y el siguiente puede retomar desde evidencia concreta.

### Modelos que funcionan dentro de TrainingLab

| Trabajo | Motor asignado | Comportamiento |
|---|---|---|
| Guardar una serie, calcular métricas, actualizar récords y validar una sesión | TypeScript determinista existente | Respuesta inmediata y reproducible, incluso con todos los modelos apagados. |
| Ajustar preferencias a partir de resultados registrados | Modelo local de decisión existente | Actualizaciones acotadas, explicación y restablecimiento desde Ajustes. |
| Explicar una semana o resumir una sesión | Modelo pequeño local opcional | Recibe métricas ya calculadas y referencias a registros. La salida es texto derivado que se puede descartar y regenerar. |
| Proponer una sesión | Coach local existente | Mantener exploración de solo lectura y petición final restringida a `propose_session`. La aplicación valida equipo, tiempo, recuperación y vetos antes de aplicar. |
| Generar demostraciones | GPT Image en la producción editorial | Los recursos aprobados viajan en el producto y se pueden consultar offline. |

**Cola de segundo plano.** Una inferencia local simultánea por defecto. Dar prioridad a la interacción directa, posponer resúmenes mientras se registra y permitir cancelar. Identificar cada trabajo por tipo, versión del modelo y revisión de sus datos. Si el usuario edita una serie, descartar el resumen obsoleto. Aplicar timeout, un reintento para fallos transitorios y alternativa determinista. Guardar diagnóstico local de duración y error sin volcar medidas ni prompts personales.

**Elección de modelo.** Empezar el benchmark con el Qwen de clase 4B ya ensayado en el proyecto. Medir en el portátil disponible, con **16 GB de RAM y RTX 3050 Laptop de 6 GB**, y repetir con CPU. Registrar versión, cuantización, memoria máxima, tiempo hasta respuesta y tasa de propuestas válidas. Usar casos fijos con historial vacío, equipo limitado, poco tiempo, veto de movimiento, petición en español, servidor desconectado y salida malformada. Una sola escritura inválida o un bloqueo del registro impide habilitar esa versión. La función opcional permanece apagada en instalaciones nuevas.

## 7. Decisión sobre el modelo 3D

**Recomiendo publicar la primera versión unificada con mapa 2D e ilustraciones técnicas revisadas.** El visor anterior se retiró tras añadir unos 11 MB y complejidad de renderizado sin resolver una pregunta útil para el usuario. En cambio, sí existe una pregunta que merece un experimento aislado: **¿rotar una demostración ayuda a identificar un apoyo o una trayectoria difícil de entender con dos imágenes?** [Historial y motivos de retirada del 3D](REMOVED_3D_MODEL.md)

Para **X01**, comparar el par ilustrado de `bulgarian-split-squat` con una demostración 3D rotatoria del mismo ejercicio. Usar un humanoide genérico realista con esqueleto, animación y licencia de redistribución documentada. Exportar desde Blender a GLB con texturas empaquetadas y escala métrica. Validar malla, apoyos y animación. Cargar modelo y visor bajo demanda en un prototipo independiente, con imagen estática inmediata, controles de teclado, pausa y alternativa si WebGL falla.

Probar ambas versiones con cinco practicantes, alternando el orden. Registrar si identifican el apoyo, la posición inicial y la trayectoria, y cuánto tardan. Elevar la integración al dueño únicamente si el 3D mejora la respuesta de al menos tres participantes, mantiene accesibilidad y entrega un coste medido de descarga, memoria y renderizado aceptable en el portátil objetivo. El experimento enseña una técnica con un humano genérico. Un avatar personalizado a partir de perímetros requeriría otra hipótesis, evidencia y decisión.

## 8. Pruebas de salida y retirada de BodyLab

- [ ] **Paridad y datos.** Cada capacidad inventariada en T00 tiene destino funcional, fixture y prueba. Migrar desde ambas apps, reimportar el mismo archivo, resolver un conflicto y restaurar en limpio. Verificar edad derivada de fecha de nacimiento, unidades, coma decimal, registros antiguos y campos desconocidos.
- [ ] **Calidad técnica.** Desde `fitness-ecosystem`, ejecutar `pnpm test`, `pnpm check`, `pnpm lint`, `pnpm audit:css`, `pnpm --filter traininglab-desktop build` y `pnpm --filter web test:e2e:traininglab`. Ejecutar además la auditoría de contraste y la comprobación del manifiesto. Registrar resultados frescos y cualquier prueba omitida.
- [ ] **Calidad visual y accesibilidad.** Capturas generadas a 390 × 844 y 1440 × 900, verificación adicional a 1280 × 720, zoom al 200 %, teclado, lector de pantalla, alto contraste y movimiento reducido. Hacer un recorrido en WebView2 y otro en Safari de iPhone físico por LAN. Registrar dispositivo, versión y hallazgos.
- [ ] **Uso real.** Cinco practicantes completan sin guía cuatro tareas: crear o recuperar su rutina, registrar y corregir una serie, tomar una medida y explicar su cambio mensual. Meta propuesta: al menos cuatro de cinco terminan cada tarea sin ayuda y cero pérdidas de registros. Conservar también los intentos fallidos y volver a probar el cambio que los resuelve.
- [ ] **Rendimiento.** Medir arranque en frío, apertura de biblioteca, respuesta al registrar y desplazamiento con vidrio activo en el mismo equipo y fixture que T00. Meta para la respuesta visual al registro: percentil 95 inferior a 100 ms. La confirmación de guardado aparece cuando se completa la escritura. Repetir con el modelo local ocupado y con 10 000 series de historial.
- [ ] **Entrega de escritorio.** Durante la transición, construir los dos instaladores Tauri desde el mismo commit, comprobar contenido de `dist/assets`, instalar, abrir y completar el recorrido de migración. Copiar ambos al escritorio real y registrar versión, hora, tamaño y hash.
- [ ] **Retirada.** Tras superar T08, publicar TrainingLab como aplicación principal, conservar el descargable de transición y documentar recuperación y reversión. Actualizar en el mismo cambio CI, lanzadores, accesos directos, documentación y la regla de cierre para que las rondas siguientes verifiquen el instalador unificado.

**Primera tarjeta para entregar a un agente pequeño:** `T00.1 — Sembrar un perfil de prueba en cada app y construir la matriz de conservación`. Su resultado debe mostrar, para cada tipo de registro, dónde vive, en qué exportación aparece, cómo se comprobará después de importar y qué dato se perdería con el mecanismo actual. Es una tarea pequeña que descubre el principal riesgo de toda la unificación.

## Anexo · estado heredado del tablero del 20 de noviembre

El tablero anterior tenía trabajo empezado. **Las casillas de la sección 2 empiezan en blanco a propósito** (así lo pide el plan), pero quien retome esto debe saber qué existe, para no rehacerlo ni duplicarlo:

- **T00.1 · matriz de conservación (hecha).** Revisada en `bodylab/apps/web/src/lib/db.ts`, `bodylab/apps/web/src/pages/ExportImport.tsx`, `bodylab/apps/web/src/lib/traininglab-export.ts`, `traininglab/apps/desktop/src/lib/db.ts` y `traininglab/apps/desktop/src/lib/backup.ts`. Falta el ensayo con perfiles sintéticos y la línea base de contraste, tiempos e instaladores.
- **T01 (parcial).** El archivo de transición de BodyLab se puede revisar e importar como archivo privado; la copia manual de TrainingLab incluye ese archivo y las medidas de cintura. Faltan la incorporación a las funciones activas y el recibo de restauración unificada. **Avance 2026-11-21 (carril de datos):** los lectores históricos ya existen y comparten el mismo archivo canónico y el mismo recibo: `bodylab/packages/contracts/bodylab-legacy.ts` convierte el JSON antiguo (`{format:"bodylab", data}`) y el envoltorio `bodylab-backup`, `bodylab-zip.ts` lee el `.bodylab` real (ZIP stored y DEFLATE, sin dependencias nuevas) y `readLinkPayload`/`normalizeLinkPayload` aceptan el enlace v1 (sin el mapa `conditioning`, que queda `null`). Gate `tests/training/test_legacy_import.test.ts` (12 casos). Lo que un formato no trae se declara en `omitted`; no se inventan filas. Pendiente la conexión al selector de archivo (tarjeta T01.2, carril frontend).
- **T02/T04 (parcial).** Progreso registra cintura por fecha y sitio anatómico, conserva historial al corregir y compara el mismo punto dentro del periodo. Las medidas de cintura importadas exigen elegir su punto anatómico; las series compatibles se incorporan tras vista previa y conservan procedencia. Existe copia automática privada independiente con recuperación explícita. Faltan otras medidas, conflictos, el recorrido completo de ocho semanas y la prueba del ejecutable instalado.
- **T03 (parcial).** La navegación puede plegarse y usa superficies translúcidas con alternativas opacas de accesibilidad. Quedan la disposición final de ZEN (ver la maqueta de la sección 4) y la revisión en dispositivos.
- **T06 (parcial).** [Piloto editorial](exercise-media-pilot/README.md) con los tres candidatos y la hoja base; pendiente de revisión técnica y de techo de gasto para la siguiente tanda.
- **T02 (avance 2026-11-21, carril de datos).** El catálogo de protocolos dejó de vivir en la app web: ahora está en `bodylab/core/measurements/src/protocols.ts` (31 medidas con punto anatómico, orientación, postura, errores y cita F1/F3/F5) y `bodylab/apps/web/src/lib/measurement-protocols.ts` solo re-exporta, de modo que TrainingLab puede mostrar la misma guía sin copiarla. Se añadió `bodylab/core/measurements/src/facts.ts`: unidad canónica y límites por medida (medido / estimado / no sostenible) tomados literalmente del §6 del protocolo —incluido que el %grasa por pliegues **no** es una afirmación individual (F2) y que un volumen predicho puede errar hasta un 40 % (F6)—. Gate: `tests/training/test_measurement_protocols.test.ts` (10 casos) falla si una medida canónica nueva queda sin protocolo, si un dibujo se sale de la figura, si falta un idioma o si una cifra derivada se etiqueta como medida. **Falta de T02:** ejemplos de referencia reproducibles por cálculo y población aplicable medida a medida (ninguna fuente del repositorio la sostiene todavía; no se inventa).

### Matriz de conservación (T00.1)

| Origen | Entidad y almacenamiento actual | Cobertura de formatos actuales | Comprobación tras restaurar |
| --- | --- | --- | --- |
| BodyLab | Perfil en `profile`, edad heredada migrable | .bodylab y perfil parcial en enlace | Comparar fecha de nacimiento, estatura, sexo, preferencias y campos opcionales por nombre y tipo. |
| BodyLab | Medidas históricas en `measurements` | .bodylab, JSON/CSV según formato y enlace v2 | Comparar UUID, fecha, valor, unidad, lado y metadatos de origen. |
| BodyLab | Instantáneas en `snapshots` | .bodylab; el enlace aporta resultados derivados | Abrir una comparación histórica y comparar todos los campos de la instantánea original. |
| BodyLab | Series en `exerciseSets` | Enlace v2 con historial; .bodylab omite el almacén | Comparar UUID, variante, carga, repeticiones, fechas y metadatos de cada serie. |
| BodyLab | Esfuerzos máximos en `maxEfforts` | .bodylab omite el almacén; un PR derivado en el enlace no equivale al registro original | Comparar identificador de ejercicio y todos los campos del esfuerzo original. |
| BodyLab | Metadatos y ajustes en IndexedDB, tema/onboarding y borrador guiado en localStorage | Metadatos de exportación en .bodylab; borrador y ajustes de interfaz requieren tratamiento explícito | Recuperar idioma, referencia y preferencias equivalentes. Decidir cómo reanudar el borrador y mostrarlo en la vista previa. |
| TrainingLab | Series y sesiones en sus almacenes IndexedDB | Backup v1; CSV/Symmetry como formatos de log | Comparar los campos originales y los vínculos entre series y sesiones. Reimportar sin duplicar. |
| TrainingLab | Ajustes, rutinas, equipo y modelo de decisión en `meta` | Backup v1 incluye ajustes y estado del modelo | Abrir la rutina y el perfil de equipo activos y comparar preferencias y modelo. |
| TrainingLab | Registros de salud en `meta` | `health` en backup v1 | Comparar valores, fechas y unidades, preservando registros antiguos. |
| TrainingLab | Payload BodyLab, readiness y ledger MCP en `meta` | Payload y ledger ausentes del backup v1; readiness puede aparecer en espejo opcional de copia automática | Recuperar el contexto del enlace y del día. Verificar que una importación no ejecute acciones del ledger. |
| TrainingLab | Marcador de onboarding; historial compartido opcional en SQLite LAN | El backup local representa el dispositivo | Restaurar el perfil local; verificar por separado los datos del servidor LAN. |

| Capacidad actual | Destino en TrainingLab | Prueba de paridad |
| --- | --- | --- |
| BodyLab Inicio | Hoy y Progreso | Perfil vacío, parcial y completo con valores trazables. |
| BodyLab Medir | Progreso → Medir | Guardar una medida, corregirla y reanudar una sesión guiada. |
| BodyLab Historial | Progreso → Medidas | Filtrar y comparar medidas de dos fechas o lados. |
| BodyLab Cuerpo | Progreso 2D y Ejercicios | Consultar región, fuente de color y técnica. |
| BodyLab Progreso | Progreso | Historial, tendencias, instantáneas y comparación A/B. |
| BodyLab Referencias | Progreso → Referencias | Elegir referencia y mostrar fórmula, población y entradas aplicables. |
| BodyLab Datos | Ajustes → Datos | Matriz de formatos, previsualización, restauración y exportación. |
| BodyLab Configuración | Ajustes | Preferencias, idioma, unidades y controles de datos. |
| Tauri, web, LAN y Pages | Entradas del producto y transición | Rutas válidas desde su base real, persistencia por origen y transición accesible. |
| Copias, CLI y MCP | Contratos existentes más adaptadores cuando proceda | Ejecutar fixtures de ida y vuelta y contrastar exposición de datos con permisos efectivos. |

Ensayo pendiente: sembrar dos perfiles de prueba con elementos exclusivos, dos registros iguales, un ID en conflicto y una sesión posiblemente solapada con IDs distintos, con UUID fijos y fechas explícitas. Comparar por registro, campo y vínculo además de contar filas. Los conjuntos personales del repositorio quedan fuera de las fixtures.

### [x] T01.2 — Elegir también `.bodylab` y enlace v1 desde Ajustes
- Responsable / revisor: **Codex / Astra 6.2** (frontend) · datos ya entregados por Buffy.
- Estado: implementada y verificada en Chromium
- Depende de: T01 (lectores, hechos).
- Leer primero: `bodylab/packages/contracts/bodylab-legacy.ts`, `bodylab/packages/contracts/bodylab-zip.ts`, `traininglab/apps/desktop/src/lib/bodylab-migration.ts` (re-exports) y `traininglab/apps/desktop/src/lib/adapter.ts` (`readLinkPayload`).
- Archivos que puede modificar: `traininglab/apps/desktop/src/features/today/BodyLabMigration.tsx` y `traininglab/apps/desktop/src/app/store.tsx`.
- Entrada de ejemplo → salida esperada: el usuario elige `bodylab-backup-2026-03-01.bodylab` → vista previa con las colecciones y `omitted` («este archivo no trae series ni esfuerzos máximos»); al guardar, el mismo recibo de siempre. Elegir un `bodylab-traininglab-AAAA-MM-DD.json` v1 → carga y planifica con `conditioning: null`.
- Gancho mínimo: en `read(file)`, si el nombre acaba en `.bodylab`, `const read = await readBodyLabZip(new Uint8Array(await file.arrayBuffer()))`; si no, `const parsed = JSON.parse(await file.text())` y `parseBodyLabArchive(parsed) ?? archiveFromLegacyBodyLab(parsed)?.archive`. En ambos casos el resultado es un `BodyLabArchive | null` y sigue el `reconcileBodyLabArchive` actual. En `handleFile` de la tienda, sustituir `isV2Payload(parsed)` por `normalizeLinkPayload(parsed)` y conservar `isV2Payload` donde se revalida el plan ya guardado. Añadir `.bodylab` al `accept` del input.
- Criterio de aceptación y comando: `pnpm --filter traininglab-desktop typecheck` 0 y `pnpm --filter web test:e2e:traininglab` verde, más una prueba de que un archivo v1 llega al plan.
- Presupuesto de tiempo, tokens o imágenes: una tarjeta pequeña, sin dependencias nuevas.
- Resultado, commit y evidencia: `1ed98a0`. Prueba E2E `legacy-migration.spec.ts` con ZIP DEFLATE, JSON, reimportación y enlace v1 tras recarga.
- Bloqueo o punto exacto de reanudación: los lectores están cubiertos por `tests/training/test_legacy_import.test.ts`; no hace falta tocar contratos.

### Línea base técnica ya medida (2026-11-13 y 2026-11-21)

No sustituye a la línea base de T00 —esa exige el ejecutable instalado— pero evita repetir mediciones:

- Preview en loopback: TTFB 4–9 ms, `load` 110–183 ms, 22 peticiones, JS transferido ~109 kB con brotli, tras arreglar el listen dual-stack y la compresión.
- `pnpm test` 107 archivos / 1.471 tests; `web test` 129; `web test:e2e` 17/17; `test:e2e:traininglab` 7/7; dos `tauri build --no-bundle` en 0 desde `8b2f103`.
- `scripts/audit-contrast.mjs`: 19 PASS / 0 FAIL. `build-exercise-media-manifest.mjs --check`: 115 entradas, sin cambios.
- Sigue ausente lo que piden T00 y T08: arranque en frío del `.exe` instalado, tamaño real del instalador, WebView2 y Safari de iPhone físico.

### Reparto operativo · 2026-11-21

| Carril | Responsable | Archivos y entrega | Dependencia |
| --- | --- | --- | --- |
| T04.1 · Datos de demostración | Buffy | `traininglab/apps/desktop/src/lib/demo.ts` y `tests/training/test_demo_data.test.ts`. Debe generar ocho semanas por defecto, con reloj fijo en la prueba, IDs estables y una sesión para hoy. Debe conservar el parámetro `weeks` y reportar el cambio de texto necesario en Ajustes para que lo aplique Codex. | Cerrada en `6c23777`. |
| T01.2 y T03 | Codex | Conectar lectores en Ajustes, conservar el enlace v1 tras recarga, integrar ZEN y verificar instaladores. | Lectores locales de Buffy ya disponibles. |
| QA visual y funcional | Antigravity con Gemini Flash | Revisar el diff de ZEN y las capturas de Chromium a 1440 × 900 y 390 × 844. Verificar peso/reps, teclado, CTA, descanso y cierre. Entregar hasta cinco hallazgos reproducibles en modo lectura. | Empieza con las capturas de la revisión candidata. |
| T04.2 · Recorrido vertical | Codex | Conectar la fixture de Buffy con el flujo de Ajustes, comprobar sesión y Progreso tras recarga. | Cerrada con la prueba de Buffy en `4a157ca` y los textos integrados en `74441d1`. |
| T07 · Modelo local | Buffy y Codex | T07.1–T07.5 integradas. Semana ofrece el resumen opcional con el coach local activado. | Queda evaluar el modelo real. |

Para cada encargo entregar el ID de tarea, SHA de partida, rutas permitidas, caso de aceptación y comando de verificación. El constructor devuelve el SHA local, pruebas y alcance. Codex revisa y coordina la integración. OpenCode queda disponible para una comprobación aislada cuando la revisión paralela tenga un caso reproducible.

**Orden de QA para Antigravity.** Desde `1ed98a0`, abre las capturas `.tmp-verify/traininglab-shell/zen-1ed98a0-1440x900.png` y `.tmp-verify/traininglab-shell/zen-1ed98a0-390x844.png`. La maqueta usada en esa ronda se conserva en el historial Git anterior al rediseño del 22 de noviembre. Comprueba edición de carga y repeticiones, Enter, orden de foco, botón fijo, descanso y cierre. Confirma específicamente cuánto tiempo el aviso de récord se superpone al botón móvil. Devuelve hasta cinco hallazgos con resolución, pasos y captura. Trabaja en lectura y usa solo datos sintéticos.

### T07.1 · Cancelación del coach local

Buffy parte de `74441d1`. Puede editar `traininglab/apps/desktop/src/lib/llm.ts`, `traininglab/apps/desktop/src/lib/coach-run.ts` y sus pruebas en `tests/training/`. Añadir un `AbortSignal` opcional que cancele la petición en curso y frene intentos y llamadas a herramientas posteriores. La cancelación se distingue de un timeout en el resultado. Probar señal ya abortada, abortar durante la exploración y cancelar antes de confirmar una propuesta tardía. El plan determinista sigue disponible. Entregar SHA local, resultados de las pruebas del coach y de typecheck, y contrato para Codex. Antigravity repite los cuatro casos de ZEN en paralelo y trabaja con datos sintéticos.

T07.1 queda integrada en `9beab06`, sobre los commits de Buffy `43a6070`, `0b8b070` y `050384a`. Ajustes permite cancelar la consulta activa. El navegador confirmó que se recupera el control y el plan de Hoy conserva sus ejercicios ante una respuesta final tardía simulada.

### T07.2 · Datos del resumen semanal sin modelo

Buffy parte de `9beab06`. Entregar una función pura en `traininglab/apps/desktop/src/lib/coach-weekly-summary.ts` y sus pruebas en `tests/training/test_coach_weekly_summary.test.ts`. Recibe series, sesiones y un intervalo inclusivo de días locales. Devuelve fechas, número de sesiones cerradas y número de series de trabajo, más referencias a los IDs de origen para que Codex pueda presentar los hechos. Reutiliza las reglas de historial y fecha existentes. Prueba periodo vacío, límites en días locales, calentamientos y sesiones sin cerrar. El resultado se obtiene con datos sintéticos, incluso con el modelo apagado. Entregar resultado de `pnpm exec vitest run tests/training/test_coach_weekly_summary.test.ts`, typecheck de TrainingLab y SHA local.

**QA de Antigravity.** Desde `9beab06`, verificar en modo lectura que el botón de cancelar funciona durante una consulta activa a 1440 × 900 y 390 × 844. Usar un endpoint simulado y datos sintéticos. Comprobar confirmación accesible, que se pueda volver a consultar y que el plan de Hoy permanezca disponible cuando el servidor esté apagado.

T07.2 integrada en `fbc0ba5` sobre `07f6efa`. La tarjeta «Actividad semanal» navega de lunes a domingo y usa el registro local. Las copias antiguas con una sesión cerrada sin IDs aportan la sesión y cero series vinculadas. El recorrido de ocho semanas verifica los recuentos al retroceder y volver a la semana actual.

### T07.3 · Evaluación reproducible del coach

Buffy parte de `fbc0ba5`. Reutilizar `runCoach`, las reglas de validación y los casos sintéticos existentes para preparar un comando de evaluación con salida JSON. Archivos de alcance: `scripts/benchmark-coach.mjs`, una fixture sintética si hace falta y una entrada en el plan de ejecución del coach. Cubrir historial vacío, equipo y tiempo limitados, veto de movimiento, petición en español y respuesta inválida. Registrar duración, propuestas válidas/rechazadas y motivo por caso. El modo simulado debe funcionar sin modelo. El modo real debe apuntar a un servidor loopback indicado explícitamente y reportar si está apagado. Una propuesta se evalúa sin escribir el log. Entregar comando reproductible, prueba del modo simulado y SHA local.

Antigravity puede revisar «Actividad semanal» en paralelo desde `fbc0ba5` a 1440 × 900 y 390 × 844. Usar los datos de ejemplo con reloj fijo en lunes 16/11/2026. Verificar semana actual, anterior, regreso, exclusión de sesiones abiertas y ausencia de peticiones al modelo. Entregar incidencias reproducibles en modo lectura.

T07.3 queda integrada con `4a4b1a4` y `43043fc`. El banco simulado pasa 6/6 y separa cuatro propuestas aceptadas, un rechazo y una respuesta sin propuesta. El modo real exige loopback y bloquea redirecciones. El sondeo local devuelve `endpoint-offline`, por lo que falta medir Qwen. La confirmación de una propuesta aceptada muestra los minutos con descansos incluidos. Antigravity confirmó que Actividad semanal excluye sesiones abiertas y que navegar por sus semanas produce cero peticiones al modelo.

### T07.4 · Cola de inferencia local

Buffy parte de `43043fc`. Trabajar en `traininglab/apps/desktop/src/lib/coach-inference-queue.ts` y `tests/training/test_coach_inference_queue.test.ts`. El módulo recibe trabajos interactivos y resúmenes con una revisión de datos y entrega una forma explícita de cancelar. Solo ejecuta un trabajo a la vez. El siguiente trabajo interactivo sale antes que un resumen pendiente. Si una revisión invalida un resumen activo, se aborta y se descarta su salida tardía. Probar con promesas controladas, sin reloj ni servidor. Entregar firmas para integrar en Codex, SHA local, typecheck y `pnpm exec vitest run tests/training/test_coach_inference_queue.test.ts`.

Antigravity parte del mismo commit. Comprueba «Validar y aplicar» y el resultado del coach con propuestas sintéticas. La duración debe concordar con el cálculo del validador, aparecer con coma decimal en español y quedar ausente para una propuesta rechazada. Probar a 1440 × 900 y 390 × 844, en modo lectura.

T07.4 integrada en `ab69914` a partir de `499877d`. El coach de Ajustes y Coach usa una sola cola en el proveedor. Cuando cambia el historial, se actualiza la revisión para futuros resúmenes. La revisión de integración corrigió el caso de un resumen que entra con revisión vencida y añadió una prueba para que su promesa siempre se resuelva como obsoleta. Antigravity confirmó la aceptación y el rechazo de la duración a 1440 × 900 y 390 × 844 en `43043fc`.

### T07.5 · Resumen semanal opcional de solo lectura

Buffy parte de `ab69914` o de su sucesor documental en un worktree aparte. Modifica solo `traininglab/apps/desktop/src/lib/coach-summary-run.ts` y `tests/training/test_coach_summary_run.test.ts`. La entrada contiene los recuentos de `coachWeeklySummary`, idioma y configuración local. Reutiliza el transporte existente con señal de cancelación, sin herramientas ni acceso a registros individuales. Devuelve texto breve o un resultado explícito que permita usar la tarjeta determinista si se cancela, vence el tiempo, el servidor está apagado o devuelve texto vacío. Probar con transporte inyectado. Ejecutar el archivo Vitest nuevo y el typecheck TrainingLab. Entregar el SHA local y las firmas para conectar a la cola.

OpenCode parte de `ab69914` en modo lectura. Ejecutar `pnpm exec vitest run tests/training/test_coach_inference_queue.test.ts` desde `fitness-ecosystem` y `pnpm exec playwright test -c playwright.traininglab.config.ts coach-cancel.spec.ts coach-minutes.spec.ts` desde `bodylab/apps/web`. Comprobar que la cancelación bloquea la propuesta tardía y que se puede volver a consultar. Usar un worktree aparte y el puerto local de la configuración indicada. Devolver SHA, comandos, resultados y pasos de cualquier incidencia.

OpenCode cerró ese QA en `ab69914` con 14/14 pruebas de cola, 2/2 E2E y una comprobación temporal adicional. La segunda consulta llegó al transporte y una propuesta válida tardía de la primera dejó intacto el plan de Hoy.

T07.5 integrada en `e2bbfe7` a partir del módulo de Freebuff `e189c45`. Semana solicita el resumen por clic si el coach está activado. La cola cancela trabajos de una vista anterior al cambiar de semana. Los recuentos siguen disponibles si la consulta se cancela o falla. La petición comparte recuentos y fechas con el servidor loopback, bloquea redirecciones y no ofrece herramientas. La evaluación con Qwen real sigue pendiente.
