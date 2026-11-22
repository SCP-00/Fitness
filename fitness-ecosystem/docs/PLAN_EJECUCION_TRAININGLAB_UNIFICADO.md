# TrainingLab Unificado · Plan activo de ejecución

**Vigente desde el 22 de noviembre de 2026.** Este archivo decide qué se hace, quién lo hace, qué archivos puede editar y qué evidencia cierra cada entrega del rediseño. El plan maestro conserva la visión y el alcance del producto. Las referencias del dueño fijan la distribución. La arquitectura y AGENTS.md siguen rigiendo datos, verificación y empaquetado. El relevo registra hechos de cada ronda.

## 1. Resultado buscado y lenguaje visual

La persona abre Inicio, entiende qué toca hoy, empieza o reanuda en ZEN, registra una serie sin perder el ritmo y luego encuentra qué cambió. Progreso ofrece un resumen legible con acceso a los registros que lo explican. Medidas guía la toma y deja corregir fecha o valor. Todo se guarda en el dispositivo.

Tomar de Symmetry la **comodidad de uso**: lectura rápida, números grandes alineados, filas claras, documentación de técnica cerca del ejercicio, referencia de la última serie junto a la entrada, descanso persistente, historial con capas de detalle y gráfico que enlaza a evidencia. Usar componentes y estilo propios. La distribución de escritorio aprobada viene de las [seis referencias del dueño](traininglab-frontend-concepts/README.md). La [auditoría de las 36 capturas](AUDITORIA_SYMMETRY_TRAININGLAB_2026-11-22.md) explica los patrones y límites. Identidad grafito y cobre, azul y turquesa para series distinguibles, verde para estados confirmados y ámbar para logros. Las capturas privadas de terceros se quedan en su carpeta local.

| Pantalla | Jerarquía que debe sobrevivir a la implementación |
|---|---|
| Inicio | Una acción dominante para iniciar/continuar; acceso visible a ZEN; equipo habitual frente a disponibilidad del día; abajo, récords, evolución y calendario. |
| Rutinas y equipo | Semana y selección coherentes con el detalle. Nombre del ejercicio y carga × repeticiones antes que metadatos. El equipo tiene imagen original o icono propio, estado, edición y confirmación. |
| Sesión | Una sola sesión para vista rápida y ZEN. Última serie y campos juntos, descanso accesible, técnica y sustitución a un gesto. |
| Progreso | Resumen de qué mejoró, qué se hizo, qué se entrenó y qué cambió en medidas. Cada afirmación conduce a su origen y enseña fecha, método y unidad. |
| Historial y Medidas | Historial conserva todos los registros y la selección al entrar y volver. Medidas coloca primero el registro, después la guía y la evolución. |

## 2. Bases, carriles y ritmo de trabajo

- **Sol · coordinación e integración.** Rama codex/traininglab-t05-paridad. Punto de producto anterior a este plan: d430a0a. Inicio ya fue aprobado en distribución; 4a5c0c5 incorpora la revisión posterior como prototipo documental. La regresión de peso 5e02a65 ya está en la base de producto.
- **OpenCode · frontend.** Carril de prototipo existente: opencode/t03-1-inicio-prototipo desde 4a5c0c5, worktree worktrees/t03-1-inicio-prototipo. Carril de producto: opencode/t03-ui-producto, worktree worktrees/t03-ui-producto, desde el commit de coordinación que incorpora este plan. El prototipo y el shell de producto pueden avanzar en paralelo.
- **Freebuff (Codebuff) · datos y verificación.** Rama freebuff/t03-datos-verificacion, worktree worktrees/t03-datos-verificacion, desde el mismo commit de coordinación. Su análisis previo está en 06522dd. La fórmula que se simula es la [propuesta de Sol](T03-1B_PROPUESTA_SOL_INDICE.md), bf56324. Le corresponden el arnés y el informe de datos, además de la QA independiente cuando Sol le dé un SHA integrado.

**Modo de ejecución.** Tomar todas las tarjetas habilitadas del carril. Publicar commits locales por resultado verificable y seguir con la siguiente tarea habilitada en el mismo turno. Una dependencia detiene únicamente su tarjeta. Se permiten subagentes para lecturas o archivos claramente separados; cada uno informa SHA y worktree y nunca comparte la escritura de un archivo. Si un contrato compartido cambia, dejar una nota con su diff o reproducción y seguir con las demás tareas. Juntar al final SHA, enlaces, pruebas y límites. Evitar cambios de alcance, dependencias nuevas y tocar el trabajo del otro carril.

**Registro de cada entrega.** ID de tarjeta, SHA base y final, archivos, comando y salida, capturas o tabla de datos, estado y siguiente acción. Git local, sin publicar ni tocar main. El trabajo de UI productiva se integra y empaqueta desde un SHA común. No instalar sobre perfiles personales para verificar. Las ramas independientes conservan sus cambios hasta que Sol seleccione el SHA de integración.

## 3. Cola de OpenCode · interfaz

### U1 [lista] · Progreso v2 navegable

**Base y archivos.** Worktree de prototipo sobre 4a5c0c5. Propiedad: fitness-ecosystem/docs/prototypes/traininglab-t03-1/ y su entrada de relevo. Conservar Inicio aprobado, ZEN, equipo y fecha de ejemplo estática. Sustituir la ruta del Progreso de demostración por una pantalla con datos sintéticos.

**Construir:**
1. Cabecera con periodo, conclusión corta y estados sin datos. En PC, rendimiento y mapa/grupos en paralelo; debajo, actividad, medidas y marcas. En móvil, conclusión y rendimiento antes de la figura. Evitar repetir la misma explicación en cada tarjeta.
2. Rendimiento con banca 60 → 62,5 kg × 8 y al menos un caso estable o sin par. Dos sesiones fuente con fechas y series coherentes. El rango visible cambia puntos y etiquetas; al volver del detalle se conserva el periodo y selección.
3. Exposición con frente/espalda del recurso interno identificado y lista equivalente para teclado. Una zona con cobertura y una sin registros. Enlazar zona → ejercicio → sesión. La leyenda identifica la unidad y el periodo. Si la identificación del recurso exacto no está lista, mostrar la lista operativa y avanzar. El prototipo muscular independiente sirve para cotejo en su entorno; moverlo a producto exige su aprobación específica.
4. Actividad distingue día entrenado, descanso previsto y sin registro; cintura enlaza a Medidas y enseña referencia, unidad y método. Mantener un caso con una sola lectura y uno con métodos incompatibles. La puntuación global de ejemplo se omite hasta validar el contrato.

**Aceptación.** Inicio → Progreso → banca → cada una de sus dos sesiones → volver. Inspeccionar con teclado y tacto dos zonas; llegar a cintura; cambiar periodo; revisar estado sin datos. Ejecutar node verificar.mjs y adjuntar 1440 × 900, 1280 × 720 y 390 × 844, además de 1868 × 939 para comparar con los comentarios del dueño. Cero recorte del CTA, desplazamiento horizontal o errores de consola en los recorridos.

### U2 [lista en paralelo con U1] · Shell e Inicio de producto

**Base y archivos.** Worktree de producto. Propiedad inicial: traininglab/apps/desktop/src/app/{App.tsx,nav.ts,router.ts}, src/screens/TodayScreen.tsx, src/index.css, src/mockup.css, recursos originales del shell y src/lib/i18n.ts para claves de UI y pruebas de navegación/recorrido necesarias. Si una ruta nueva necesita una pantalla aún pendiente, usar un destino estable ya existente o dejar el acceso fuera de la entrega hasta tener su pantalla.

**Construir.** Traducir distribución, jerarquía y navegación plegable del prototipo a componentes React existentes. Mantener hashes antiguos, acceso a Rutinas, Semana, Historial, Ejercicios y Ajustes. Usar acciones reales del store para Inicio y ZEN. Opciones de equipo deben distinguir perfil habitual y disponibilidad temporal; con contrato abierto, enlazar al inventario existente y seguir con Inicio y ZEN. Las cifras y rachas provienen del estado real o muestran vacío.

**Aceptación.** Entrar por hash antiguo, plegar/desplegar con teclado sin perder ruta, iniciar en ZEN, registrar una serie y reanudar desde Inicio sin duplicarla. Probar PC y móvil; incluir móvil sin overflow y targets accesibles. Este cambio conserva el historial y los enlaces actuales.

### U3 [empieza al cerrar U1; puede avanzar sobre contratos disponibles] · Progreso de producto

**Archivos.** ProgressScreen.tsx, features/stats y módulos de presentación propios. Reservar derive.ts y cualquier nueva función de cálculo compartida para revisión de Sol; usar sus exports existentes en esta primera integración. Usar el BodyMap integrado si la vista necesita mapa; las máscaras y el prototipo muscular permanecen bajo sus contratos actuales.

**Construir.** Composición de U1 con rendimiento personal, actividad, medidas y trazabilidad usando registro y derivaciones reales. Los puntos de gráfica muestran fecha, unidad, ambos valores y enlace de origen. Las lecturas no comparables aparecen como tales. La exposición identifica grupos y aportes, sin porcentajes sin denominador. Empezar con un caso verificable de rendimiento aunque el índice todavía esté en evaluación. Confirmar el contrato de comparabilidad con Sol antes de incorporar una nueva derivación; si falta, listar sesiones y series reales con su variante y unidad.

**Aceptación.** Datos sembrados con dos sesiones compatibles, una variante incompatible y un periodo vacío. Confirmar que solo se comparan las compatibles, que el historial muestra sus series y que fecha/unidad se conservan en kg/lb. Medidas de peso/cintura y archivo siguen accesibles. El índice global, las normas de fuerza y el modelo muscular independiente se incorporan solo por sus tarjetas.

### U4 [avanza con bloques independientes de U2/U3] · Rutinas, Equipo, Historial y Medidas

1. **Rutinas y Equipo.** RoutinesScreen y ajustes de equipo existentes. Bocetar y luego conectar selección coherente día/rutina/ejercicios, chips de equipo, edición y cancelación. Al editar el inventario efectivo, comprobar qué ejercicios deja disponibles el plan. Para exclusión diaria usar el contrato que revise Sol.
2. **Sesión e Historial.** SessionScreen, ZenSession, HistoryScreen y SessionSummaryScreen. Mejorar columnas de última serie/carga/reps, descanso suspendible y acceso a técnica. Al cerrar, enlazar a la sesión exacta. Reutilizar la derivación del resumen para listar las series. La edición retroactiva de fecha/duración se integra con su contrato de datos validado.
3. **Medidas.** WeightCard, WaistCard, guías revisadas y pantalla específica cuando la ruta esté habilitada. Alta, corrección, persistencia y gráfica con comparación explícita. Mantener accesos existentes hasta verificar la transición. Colocar solo marcadores y protocolos confirmados. Hombros, pliegues pendientes y las normas externas tienen tarjetas propias.

Entregar cada bloque en un commit pequeño y pasar al siguiente disponible. Dejar funcional el acceso a la versión existente cuando haya una dependencia pendiente.

## 4. Cola de Freebuff · validación y datos

### D1 [lista] · Simular el índice de Sol y buscar fallos

**Archivos.** Nuevos docs/T03_SIMULACION_INDICE.md y scripts/evaluate-training-evolution.mjs (rutas bajo fitness-ecosystem). El script es de evaluación y usa datos sintéticos. Sin cambios en motores, store o UI. Implementar la propuesta 60/25/15 como candidata y contrastarla con pares comparables del informe previo. Corregir en la especificación de prueba el anclaje de fechas cuando sea necesario; conservar dos ventanas contiguas de 28 días cerrados.

**Casos obligatorios.** Banca +2,5 kg a 8 reps, dos reps extra a misma carga, series idénticas 3→5 por debajo y encima de la meta, dos sesiones en un día, semana de pausa, vuelta tras 28 y 56 días, meta modificada, entrenamiento tardío movido con mismo ID, desduplicación, día local cerca de medianoche, peso corporal/lastre/asistencia, cobertura parcial y ausencia de objetivo. Incluir coberturas cambiantes, casos extremos, sensibilidad de pesos y topes y las diferencias entre volumen, esfuerzo, rendimiento e índice. Tabla con entrada, componente esperado, resultado real, razón y fallo. Ejecutar node scripts/evaluate-training-evolution.mjs y registrar fallos e hipótesis. Cualquier ajuste de fórmula es propuesta que Sol revisa.

### D2 [lista en paralelo con D1] · Fechas, equipo y procedencia

**Archivos.** Nuevo docs/T03_CONTRATOS_DATOS.md y relevo. Lectura del store, tipos, pruebas de peso/historial, gear-profiles y contratos de backup. Por tema, anotar qué existe, qué debe extenderse, transición desde datos viejos, archivos afectados, fixture y criterio de salida. Tres entregables:

- **Fecha de sesión.** Identificar día realizado frente a fecha de creación, setIds, closedSessionHistory, sesiones que cruzan medianoche y exportación. Diseñar alta tardía y modificación de fecha con ID estable, sin duplicar series y con coherencia de las ventanas.
- **Disponibilidad.** Rastrear inventory y gearProfiles, day-level planner, sustituciones y vetos. Proponer una exclusión temporal por día local que nunca borre equipo habitual ni series. Especificar cómo se restaura, qué pasa al cambiar de perfil y qué lee el planificador.
- **Evidencia de Progreso.** Mapear funciones existentes de derive, récords, ejercicio e historial a la UI U3. Separar carga externa, peso corporal, reps, tiempo y cobertura. Enlazar origen por ID verificable. Registrar hombros como incompatibilidad aparte: shoulders histórico es perímetro y biacromial anchura, con guía sin dibujo hasta validar el protocolo. Exponer dudas como casos concretos y seguir con las demás.

### D3 [listo sobre la base; repetir tras recibir SHA de integración] · QA independiente

**Archivos.** Nuevo docs/T03_QA_REDISENO.md y, cuando el SHA integrado exista, una prueba focal de regresión asignada por Sol en un archivo sin dueño concurrente. Sobre la base, pasar primero las suites focales y preparar la matriz de resultados. Revisar luego el SHA que entregue Sol sin editar frontend. Cubrir Inicio/ZEN, peso y cintura, navegaciones antiguas, progreso con datos parciales y restauración; usar fixture limpia y fecha local fija. Anotar resultado esperado, pasos, salida y captura de cada fallo. Un fallo en D1, D2 o D3 vuelve a su responsable con evidencia y no detiene las otras tarjetas.

## 5. Verificación y cierre de producto

1. **Por commit.** Desde fitness-ecosystem: pnpm --filter traininglab-desktop typecheck, pnpm lint y pnpm audit:css si cambió UI/CSS. Desde bodylab/apps/web: pnpm exec playwright test -c playwright.traininglab.config.ts seguido de los specs pertinentes (session.spec.ts, demo-journey.spec.ts, weight.spec.ts, waist.spec.ts, waist-protocol.spec.ts). Añadir capturas para cambios visuales. El prototipo documental usa verificar.mjs.
2. **En candidato integrado.** Sol elige un SHA único y Freebuff repite la QA. Ejecutar pnpm check, pnpm --filter web test:e2e:traininglab y build de TrainingLab. Comparar contra el baseline con fixture y contexto de navegador limpios. Verificar 1440 × 900, 1280 × 720 y 390 × 844, teclado, zoom 200 %, consola, tema/contraste y movimiento reducido. Distinguir Chromium de WebView2 y de un teléfono físico.
3. **Entrega Windows.** pnpm tauri build en ambas apps desde el mismo commit. Verificar los textos nuevos en dist/assets y registrar hora, tamaño y SHA-256 de los dos NSIS. Copiar ambos al Escritorio real según AGENTS.md y conservar visible el instalador más reciente de TrainingLab conforme al acuerdo del proyecto, archivando los desplazados. Registrar por separado cualquier falta de firma o de instalación manual.
4. **Límites de alcance.** Son decisiones separadas la aprobación de integración del mapa muscular independiente, la activación del índice como número de producto, nuevas fórmulas o referencias externas, esquemas de datos, publicación, 3D y uso de recursos de terceros. Los datos y la app siguen locales. Cada uno de estos puntos tiene alternativa útil en esta ronda: mapa integrado disponible, resultados comparables explicados, contrato de datos documentado y recursos propios.

## 6. Semáforo y punto de reanudación

Abiertas desde el inicio: U1, U2, D1, D2 y baseline de D3. U3 sigue a U1 y puede avanzar con derivaciones existentes. U4 se divide por pantalla y arranca con los bloques independientes disponibles. El próximo hito es un candidato de Progreso que responda al menos una pregunta con evidencia y un shell que mantenga el recorrido de registro. La simulación del índice puede llegar después. Al cerrar tarjeta, el agente marca en el relevo “hecha” o “bloqueada” con el requisito exacto y pasa a la siguiente disponible.
