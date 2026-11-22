# T03.1b · Propuesta Sol para el índice global de evolución

Estado: borrador para evaluar con casos reales. Los pesos y topes son decisiones de diseño de TrainingLab. El índice describe evolución del entrenamiento registrado.

## Dos ventanas y tres componentes

Para cada fecha local t cerrada: últimos 28 días naturales, terminando en t, frente a los 28 inmediatamente anteriores. Cada punto histórico recalcula esta fórmula para su fecha. El rango visible solo cambia el tramo mostrado. Mantener la versión de fórmula y el historial de metas para explicar cambios retrospectivos. Resolver el día por la fecha local de la sesión realizada, usando la función canónica de la aplicación; validar el comportamiento en zonas horarias.

I = 0,60 P + 0,25 C + 0,15 V. Cada componente está entre 0 y 100. Calcular sin redondear hasta mostrar puntos enteros. P aporta hasta 60 puntos, C hasta 25, V hasta 15. El desglose sigue visible cuando las señales divergen. Sin C, V o P suficientes, mostrar componentes disponibles y estado parcial; mantener los pesos fijos y evitar presentar un total incompleto como comparable.

### P · Rendimiento comparable

Para V1, comparar el mismo ejercicio y variante, equipo conocido o contexto compatible, rango de movimiento cuando conste y mismo modo de carga. Excluir calentamientos y deduplicar por id estable. De cada día usable tomar el mejor resultado para un ancla fija: carga con las mismas repeticiones o repeticiones con la misma carga. Elegir ancla por cobertura en las dos ventanas (primero maximizar el menor número de días, después el total, desempate estable sin mirar la magnitud o el signo del cambio; preferir reps fijas si hay empate entre métodos). Exigir 2 días por ventana en ese ejercicio para puntuar y 2 ejercicios para el agregado. Usar la mediana de los resultados diarios. Una sola marca se puede mostrar aparte como logro.

Con repeticiones fijas, delta = carga reciente / carga base - 1. Con carga fija y series de 1–12 repeticiones, delta = (1 + reps recientes/30) / (1 + reps base/30) - 1 como escala suavizada de rendimiento. La ficha sigue mostrando las repeticiones observadas. Limitar ambos deltas a [-0,10; +0,10] por ejercicio; promediar de forma uniforme entre los ejercicios que pasan el mínimo. P = 50 + 50 × media(delta limitado)/0,10. Conservar los deltas originales para mostrar qué cambió. Si varía la cobertura, mostrar a qué ejercicios corresponde la comparación.

Para peso corporal, comparar repeticiones con la misma variante y sin cambios conocidos del modo. Con lastre comparar a lastre fijo o a reps fijas con carga efectiva solo si la variante, la masa corporal contemporánea y el mecanismo lo permiten; si faltan datos, mostrar repeticiones o lastre por separado. Asistencia cuantificada cuando exista, nunca deducirla de un peso vacío. Planchas y marcas de tiempo pueden dar un componente descriptivo inicial con unidades propias, mientras se calibra su aporte a P. Un salto atípico marca revisión de comparabilidad, no identifica por sí mismo un cambio de equipo.

Cerca del fallo y cerca del récord son campos separados. El RIR/RPE declarado, o las marcas disponibles, describen esfuerzo; kilos × repeticiones es trabajo externo y no determina el fallo. Mantener esfuerzo y proximidad al PR como contexto en V1. Para propuestas futuras, calibrar el peso del esfuerzo con sesiones emparejadas. No premiar buscar el fallo.

### C · Continuidad del registro

Partir la ventana en cuatro bloques consecutivos de siete días. En cada bloque j, D_j = días locales distintos con al menos una sesión o registro de entrenamiento que cumpla el criterio de sesión válida, Q_j = días objetivo elegibles según el plan o meta de esa fecha. C = 100 × suma(min(D_j, Q_j)) / suma(Q_j). Bloques sin objetivo no aportan al denominador; si todos son cero, C queda sin base. En V1 usar metas semanales emitidas por fecha y explicitar bloque/plan; detallar cómo ajustar metas prorrateadas en semanas de pausa antes de implementar. Dos sesiones el mismo día cuentan como un día para C. El objetivo queda saturado por bloque, de modo que entrenar de más una semana no rellena las otras.

Días sin registro no suman. Pausas declaradas, descansos planificados y metas flexibles se distinguen de ausencia de registros. Mostrar racha de semanas con meta completada como contexto, sin multiplicador por días consecutivos. Una semana de recuperación no equivale a falta de compromiso. Cuando expiran los registros previos, baja la continuidad registrada. Si después falta evidencia para P, mostrar hueco en el índice y conservar lo que se sabe. Al volver, C y V se recuperan al reanudar; para P usar evidencia comparable dentro de las ventanas. Una base anterior opcional queda como comparación informativa claramente fechada y no se mezcla con el índice principal.

Editar/agregar sesión permite indicar cuándo se entrenó, con id estable al editar, marca de creación separada cuando el esquema lo permita, día local validado y rechazo de fechas futuras. Al mover fecha, recomputar los días/ventanas afectados y eliminar el aporte del día anterior. Esta capacidad requiere revisión del flujo y del modelo de datos actual antes de prometerla. Modo offline y sin cambios implícitos al editar otras notas.

### V · Volumen registrado

Para cada bloque j, S_j = suma de series de trabajo válidas de todas las sesiones dentro de cada día y luego del bloque, U_j = meta de series del plan para ese periodo. V = 100 × suma(min(S_j,U_j)) / suma(U_j). Cuando no haya plan de volumen explícito, el componente queda sin base y la UI muestra series como dato descriptivo. Una serie en doble sesión entra una sola vez. Calentamientos y eventos duplicados quedan fuera. Las metas se fijan en el plan, y cualquier cambio se aplica desde su fecha. Capar por bloque ofrece crédito limitado y evita carreras por acumular series.

### Tamaño corporal, nivel y reloj

La referencia antropométrica se muestra por ejercicio al lado del índice, fuera de I. Candidata para banca, sentadilla y peso muerto: https://pmc.ncbi.nlm.nih.gov/articles/PMC13338387/ . Usa modelos diferentes por ejercicio, con masa, estatura, edad y estratos de sexo según el modelo. Clasifica rendimiento observado en rangos, sin usar la experiencia autodeclarada como predictor. Evaluar población, protocolo, unidades, calibración externa, permisos y prueba reproducible antes de integrar. Las categorías de experiencia pueden ajustar metas o lenguaje cuando están declaradas; no multiplican P y una variación de peso corporal no sube o baja el índice de ejercicios con carga externa por definición.

Pasos y actividad de reloj pueden adornar la explicación con días de cobertura válida, datos ausentes y movimiento registrado. Piloto separado y optativo, con deduplicación de fuentes y hora local. Los pasos no rellenan sesiones de fuerza ni convierten un día de reloj ausente en cero.

## Ejemplos calculados

Con banca 60→62,5 kg ×8 y sentadilla 100 kg ×10→12, cada ejercicio observado al menos dos días en las dos ventanas, los deltas son +4,1667 % y +5 %. Media +4,5833 % y P = 72,9167. Con 10 de 12 días objetivo cubiertos dentro de sus bloques y V=90, I=78,0833. Si expiran registros y quedan 7 días de 12 y V=65 con igual P observable, I=68,0833. P=50 con C=100 y V=100 da 70: rendimiento estable y objetivos cumplidos. Más series por encima de la meta: 0 cambio de P y V. Sin datos comparables mostrar hueco, y si no hay plan seguir ofreciendo los datos registrados.

## Validación antes de integrar

Reproducir los casos anteriores más 3→5 series idénticas por debajo/por encima de meta, doble sesión, deduplicación, cambio de día y zona horaria, una semana de pausa, pérdida de cobertura, reinicio, cambio de rutina, kg/lb, peso corporal, lastre/asistencia y ausencia de RIR. Verificar que el total nunca supera 100, que el log no cambia con el cálculo, que un registro tardío modifica solo sus ventanas y los puntos afectados y que una carencia no se convierte en cero. Ajustar metas, mínimos y sensibilidad con historiales sintéticos y reales autorizados antes de mostrar el índice. Comparar resultados con una persona que mejora su banca, otra que entrena el mismo rendimiento con más series y otra que vuelve tras cuatro semanas.

Referencias adicionales: escala RIR de Zourdos et al. https://doi.org/10.1519/JSC.0000000000001049 ; actualización ACSM https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/ ; datos ausentes de acelerómetros https://pmc.ncbi.nlm.nih.gov/articles/PMC8178870/ .
