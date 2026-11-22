// TrainingLab T03.1 · prototype navigation and demo states. No app data is read or written.
const ROUTES = {
  inicio: { title: 'Inicio', view: 'view-inicio' },
  zen: { title: 'ZEN', view: 'view-zen' },
  rutinas: { title: 'Mis Rutinas', view: 'view-rutinas' },
  equipamiento: { title: 'Mi Equipamiento', view: 'view-equipamiento' },
  medidas: { title: 'Medidas', view: 'view-medidas' },
  progreso: { title: 'Progreso', view: 'view-evolucion' },
  historial: { title: 'Historial de Entrenamientos', view: 'view-pendiente' },
  ajustes: { title: 'Ajustes', view: 'view-pendiente' },
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const routeFromHash = () => {
  const key = location.hash.replace(/^#\/?/, '').split('?')[0];
  return Object.prototype.hasOwnProperty.call(ROUTES, key) ? key : 'inicio';
};

// Demo-only state. It lives in memory so returning from ZEN keeps exercise and sets.
const session = { started: false, completed: 0, exerciseIndex: 0, sets: [], zenSeeded: false };
const dailyGear = { dumbbell: true, bench: true, barbell: true, bands: true };
const gearLabels = { dumbbell: 'mancuernas', bench: 'banca', barbell: 'barra', bands: 'bandas' };

// Progreso v2: synthetic fixtures. Every displayed figure comes from one of these sessions.
const PROGRESS_PERIODS = {
  '30d': { id: '30d', label: 'Últimos 30 días', range: '24 oct → 22 nov 2026', from: '2026-10-24', to: '2026-11-22' },
  '7d': { id: '7d', label: 'Últimos 7 días', range: '16 → 22 nov 2026', from: '2026-11-16', to: '2026-11-22' },
  vacio: { id: 'vacio', label: '1–7 nov 2026', range: '1 → 7 nov 2026', from: '2026-11-01', to: '2026-11-07' },
};
const PROGRESS_SESSIONS = [
  {
    id: 's-1027',
    date: '2026-10-27',
    dateLabel: '27 oct 2026',
    exercise: 'banca',
    exerciseLabel: 'Press de banca con barra',
    sets: [
      { number: 1, kg: 60, reps: 8 },
      { number: 2, kg: 60, reps: 8 },
      { number: 3, kg: 60, reps: 8 },
    ],
  },
  {
    id: 's-1117',
    date: '2026-11-17',
    dateLabel: '17 nov 2026',
    exercise: 'banca',
    exerciseLabel: 'Press de banca con barra',
    sets: [
      { number: 1, kg: 62.5, reps: 8 },
      { number: 2, kg: 62.5, reps: 8 },
      { number: 3, kg: 60, reps: 8 },
    ],
  },
];
const ACTIVITY_WEEK = [
  { day: 'Lun 17', state: 'trained', note: 'Entrenado', session: 's-1117' },
  { day: 'Mar 18', state: 'rest', note: 'Descanso previsto' },
  { day: 'Mié 19', state: 'trained', note: 'Entrenado' },
  { day: 'Jue 20', state: 'missing', note: 'Sin registro' },
  { day: 'Vie 21', state: 'missing', note: 'Sin registro' },
  { day: 'Sáb 22', state: 'rest', note: 'Descanso previsto' },
];
const EMPTY_WEEK = ['Dom 1', 'Lun 2', 'Mar 3', 'Mié 4', 'Jue 5', 'Vie 6', 'Sáb 7'].map((day) => ({
  day,
  state: 'missing',
  note: 'Sin registro',
}));
const progressState = { period: '30d', level: 'resumen', exercise: 'banca', session: 's-1027', zone: 'pecho' };
const fmtKg = (kg) => String(kg).replace('.', ',');
const periodSessions = (period) => PROGRESS_SESSIONS.filter((session) => session.date >= period.from && session.date <= period.to);
const comparableSet = (session) => session.sets.filter((set) => set.reps === 8).reduce((best, set) => (!best || set.kg > best.kg ? set : best), null);

const ROUTINES = {
  superior: {
    name: 'Fuerza · Tren superior',
    meta: '50 min · 6 ejercicios',
    gear: 'Barra y mancuernas',
    exercises: [
      ['Press de banca con barra', '4 × 6 · 60 kg · descanso 90 s', 'Barra y discos'],
      ['Dominadas en casa', '3 × 8 · peso corporal · descanso 75 s', 'Barra'],
      ['Press de hombros con mancuernas', '3 × 12 · 14 kg · descanso 75 s', 'Mancuernas'],
      ['Remo con barra', '4 × 10 · 45 kg · descanso 90 s', 'Barra y discos'],
      ['Fondos en banca', '3 × 12 · peso corporal · descanso 60 s', 'Banca'],
      ['Curl con bandas', '3 × 12 · banda media · descanso 60 s', 'Bandas'],
    ],
  },
  pierna: {
    name: 'Pierna y glúteo en casa',
    meta: '45 min · 5 ejercicios',
    gear: 'Peso corporal',
    exercises: [
      ['Sentadilla con peso corporal', '4 × 12 · peso corporal · descanso 75 s', 'Sin equipo'],
      ['Zancadas', '3 × 10 por pierna · peso corporal · descanso 60 s', 'Sin equipo'],
      ['Puente de glúteo', '4 × 15 · peso corporal · descanso 60 s', 'Sin equipo'],
      ['Sentadilla búlgara', '3 × 8 por pierna · peso corporal · descanso 75 s', 'Silla'],
      ['Elevación de gemelos', '3 × 20 · peso corporal · descanso 45 s', 'Sin equipo'],
    ],
  },
  full: {
    name: 'Fuerza full body',
    meta: '55 min · 7 ejercicios',
    gear: 'Gimnasio',
    exercises: [
      ['Sentadilla con barra', '4 × 6 · 80 kg · descanso 120 s', 'Barra y discos'],
      ['Press de banca con mancuernas', '3 × 10 · 20 kg · descanso 90 s', 'Mancuernas'],
      ['Remo en máquina', '3 × 12 · 45 kg · descanso 75 s', 'Máquina'],
      ['Peso muerto rumano', '3 × 8 · 60 kg · descanso 90 s', 'Barra y discos'],
      ['Press de hombros', '3 × 10 · 14 kg · descanso 75 s', 'Mancuernas'],
      ['Dominadas asistidas', '3 × 8 · banda ligera · descanso 75 s', 'Bandas'],
      ['Plancha', '3 × 40 s · peso corporal · descanso 60 s', 'Sin equipo'],
    ],
  },
  hiit: {
    name: 'HIIT y cardio',
    meta: '25 min · 5 ejercicios',
    gear: 'Sin equipo',
    exercises: [
      ['Jump squat', '4 × 30 s · peso corporal · descanso 30 s', 'Sin equipo'],
      ['Mountain climber', '4 × 30 s · peso corporal · descanso 30 s', 'Sin equipo'],
      ['Burpee', '4 × 30 s · peso corporal · descanso 30 s', 'Sin equipo'],
      ['Sprint en el sitio', '4 × 30 s · peso corporal · descanso 30 s', 'Sin equipo'],
      ['Salto con banda', '3 × 12 · banda ligera · descanso 45 s', 'Bandas'],
    ],
  },
};

const DAYS = {
  17: 'Lunes 17 de noviembre',
  19: 'Jueves 19 de noviembre',
  20: 'Viernes 20 de noviembre',
  21: 'Sábado 21 de noviembre',
  22: 'Domingo 22 de noviembre',
};

function setNote(text) {
  ['#liveNote', '#gearNote'].forEach((selector) => {
    const note = $(selector);
    if (note) note.textContent = text;
  });
}

function renderInicio() {
  const started = session.started;
  $('#ctaLabel').textContent = started ? 'Continuar entrenamiento' : 'Iniciar entrenamiento';
  $('#sessionBadge').textContent = started ? 'Sesión en curso' : 'Plan del día';
  $('#sessionEyebrow').textContent = started ? 'Continúa donde lo dejaste' : 'Mi entrenamiento de hoy';
  $('#sessionMeta').textContent = started
    ? '50 min estimados · 2 de 6 ejercicios hechos · 18 min restantes'
    : '50 min estimados · 6 ejercicios · barra, mancuernas y bandas';
  $('#progressWrap').hidden = !started;
  $('#progressLabel').textContent = `${session.completed} de 6 ejercicios completados`;
  $('#progressFill').style.width = started ? '33%' : '0%';
  $$('#workoutExercises .exercise-row').forEach((row, index) => {
    row.classList.toggle('done', started && index < session.completed);
  });
  const toggle = $('#stateToggle');
  toggle.setAttribute('aria-checked', String(started));
  $('#stateToggleLabel').textContent = started ? 'Sesión en curso' : 'Sesión sin empezar';
  $('#stateToggleCompact').textContent = started ? 'En curso' : 'Sin empezar';
  toggle.setAttribute('aria-label', started ? 'Sesión en curso; pulsa para ver el plan sin empezar' : 'Sesión sin empezar; pulsa para ver la sesión en curso');
}

function renderZen() {
  const rows = $$('#workoutExercises .exercise-row');
  const row = rows[session.exerciseIndex] || rows[0];
  $('#zenExercise').textContent = row.querySelector('strong').textContent;
  $('#zenPrescription').textContent = row.querySelector('small').textContent;
  $('#zenState').textContent = session.started ? 'Sesión reanudada' : 'Sesión nueva';
  const list = $('#zenSets');
  if (session.sets.length === 0) {
    list.innerHTML = '<li class="hint">Sin series registradas todavía.</li>';
    return;
  }
  list.innerHTML = session.sets
    .map((set) => `<li class="exercise-row"><span class="exercise-index">${set.number}</span><span class="exercise-main"><strong>Serie ${set.number}</strong><small>${set.reps} repeticiones · ${set.load} · descanso ${set.rest}</small></span></li>`)
    .join('');
}

function openZen() {
  if (!session.zenSeeded) {
    session.exerciseIndex = session.started ? 2 : 0;
    session.sets = session.started
      ? [
          { number: 1, reps: 6, load: '60 kg', rest: '90 s' },
          { number: 2, reps: 6, load: '60 kg', rest: '90 s' },
        ]
      : [];
    session.zenSeeded = true;
  }
  renderZen();
  location.hash = '#/zen';
}

function renderGear() {
  $$('.gear-tile').forEach((tile) => {
    const key = tile.dataset.gear;
    const available = dailyGear[key];
    tile.setAttribute('aria-pressed', String(available));
    tile.querySelector('[data-status]').textContent = available ? 'Disponible' : 'No disponible hoy';
  });
  const count = Object.values(dailyGear).filter(Boolean).length;
  const badge = $('#gearCount');
  badge.textContent = `${count} de 4 disponibles hoy`;
  badge.classList.toggle('badge-green', count === 4);

  $$('#workoutExercises .exercise-row').forEach((row) => {
    const needed = (row.dataset.gear || '').split(/\s+/).filter(Boolean);
    const missing = needed.filter((key) => dailyGear[key] === false);
    const warning = row.querySelector('.gear-warning');
    warning.hidden = missing.length === 0;
    warning.textContent = missing.length ? `No disponible hoy: ${missing.map((key) => gearLabels[key]).join(', ')}` : '';
  });

  $$('.inventory-item[data-gear]').forEach((item) => {
    const key = item.dataset.gear;
    if (!Object.prototype.hasOwnProperty.call(dailyGear, key)) return;
    item.querySelector('[data-today]').textContent = `Hoy: ${dailyGear[key] ? 'Disponible' : 'No disponible'}`;
  });
}

function selectRoutine(key, day) {
  const routine = ROUTINES[key];
  if (!routine) return;
  $('#detalle-titulo').textContent = routine.name;
  $('#detalle-meta').textContent = `${DAYS[day]} · ${routine.meta}`;
  $('#detalle-ejercicios').innerHTML = routine.exercises
    .map(
      ([name, prescription, gear], index) =>
        `<li><span class="exercise-index">${String(index + 1).padStart(2, '0')}</span><span class="exercise-main"><strong>${name}</strong><small>${prescription}</small></span><span class="chip">${gear}</span></li>`,
    )
    .join('');
  $$('.selection-item').forEach((item) => {
    const selected = item.dataset.routine === key;
    item.classList.toggle('is-selected', selected);
    if (selected) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  });
  $$('.week-day').forEach((item) => {
    item.setAttribute('aria-pressed', String(item.dataset.day === String(day)));
  });
}

function renderDelta() {
  const goal = $('#goalSelect').value;
  const changed = $('#methodChanged').checked;
  const base = 'La cintura bajó 1,0 cm del 12 de octubre al 8 de noviembre.';
  let text = base;
  let note = 'Misma postura, punto de referencia y método: las dos lecturas son comparables.';
  if (goal) {
    const target = Number(goal);
    const above = (84.5 - target).toFixed(1).replace('.', ',');
    const goalLabel = target.toFixed(1).replace('.', ',');
    text += ` Sin objetivo declarado no se juzgaría el cambio; con el objetivo de ${goalLabel} cm, la última lectura sigue ${above} cm por encima y se acerca 1,0 cm al objetivo.`;
  } else {
    text += ' Sin objetivo declarado, el cambio se describe de forma neutra.';
  }
  if (changed) {
    text = 'El método cambió: las dos lecturas no son comparables. El delta de −1,0 cm queda como referencia, no como conclusión.';
    note = 'Repite la medición con el mismo punto, postura y método antes de comparar.';
  }
  $('#deltaReadout').textContent = text;
  $('#comparableNote').textContent = note;
}

// ---- Progreso v2 ----
function renderPerformance(sessions, period) {
  const points = sessions.map((session) => ({ session, set: comparableSet(session) })).filter((point) => point.set);
  $('#perfBadge').textContent = `${points.length} ${points.length === 1 ? 'sesión' : 'sesiones'}`;
  $('#perfLabel').textContent = `Press de banca · carga de la serie de 8 repeticiones (kg) · ${period.range}`;
  $('#perfEmpty').hidden = points.length > 0;
  // SVG no refleja la propiedad hidden: hace falta el atributo para que [hidden] aplique.
  $('#perfChart').toggleAttribute('hidden', points.length === 0);
  $('#perfRows').innerHTML = points
    .map(
      ({ session, set }) =>
        `<tr><th scope="row">${session.dateLabel}</th><td>${fmtKg(set.kg)} kg × ${set.reps}</td><td><a href="#/progreso" data-progress="session" data-exercise="banca" data-session="${session.id}">Ver sesión <span aria-hidden="true">→</span></a></td></tr>`,
    )
    .join('');

  const chart = $('#perfChart');
  const xOf = (index) => (points.length === 1 ? 160 : 70 + index * 180);
  const yOf = (kg) => 150 - (kg - 55) * 8;
  const marks = points
    .map(({ session, set }, index) => {
      const x = xOf(index);
      const y = yOf(set.kg);
      const shortDate = session.dateLabel.replace(' 2026', '');
      return `<g class="perf-point" data-progress="session" data-exercise="banca" data-session="${session.id}" tabindex="0" role="link" aria-label="${session.dateLabel}: ${fmtKg(set.kg)} kilogramos por 8 repeticiones; abre la sesión"><circle cx="${x}" cy="${y}" r="6" /><text class="point-value" x="${x}" y="${y - 13}" text-anchor="middle">${fmtKg(set.kg)}</text><text class="chart-tick" x="${x}" y="170" text-anchor="middle">${shortDate}</text></g>`;
    })
    .join('');
  const line = points.length > 1 ? `<path class="perf-line" d="M${xOf(0)} ${yOf(points[0].set.kg)} L${xOf(1)} ${yOf(points[1].set.kg)}" />` : '';
  chart.innerHTML = `<line class="chart-axis" x1="40" y1="20" x2="40" y2="165" /><line class="chart-axis" x1="40" y1="165" x2="300" y2="165" />${line}${marks}`;
  chart.setAttribute(
    'aria-label',
    `Press de banca: ${points.map(({ session, set }) => `${session.dateLabel}, ${fmtKg(set.kg)} kg por 8 repeticiones`).join('; ')}`,
  );

  $('#perfOther').textContent =
    points.length > 1
      ? 'Dominadas: 8 → 8 repeticiones con peso corporal, estable. Peso muerto: una sola marca de 95 kg, sin par.'
      : points.length === 1
        ? 'Sin par de banca en este rango. Dominadas y peso muerto tampoco tienen comparación aquí.'
        : 'Estado sin datos: ni puntos ni etiquetas de sesión.';
  return points;
}

function renderZone(period, benchSets) {
  const covered = progressState.zone === 'pecho' && benchSets > 0;
  $('#zoneName').textContent = progressState.zone === 'pecho' ? 'Pecho' : 'Gemelos';
  $('#zoneDetail').textContent = covered
    ? `${benchSets} ${benchSets === 1 ? 'serie de trabajo' : 'series de trabajo'} de press de banca · unidad: series de trabajo · ${period.range}`
    : `Sin registros de trabajo en ${period.range}. Zona neutra: no se muestra un cero ni una puntuación.`;
  $('#zoneLink').hidden = !covered;
  $$('.zone-option').forEach((option) => option.setAttribute('aria-pressed', String(option.dataset.zone === progressState.zone)));
  $$('.zone-dot').forEach((dot) => dot.classList.toggle('is-selected', dot.dataset.zone === progressState.zone));
}

function renderExposure(sessions, period) {
  const benchSets = sessions.reduce((total, session) => total + session.sets.length, 0);
  $('#expoLegend').textContent = `Unidad: series de trabajo · ${period.range} · contorno interno, marcadores de demostración`;
  $('#expoEmpty').hidden = benchSets > 0;
  $('#bodyMapStage').hidden = benchSets === 0;
  $('#zoneList').hidden = benchSets === 0;
  $('#zoneCountPecho').textContent = `${benchSets} ${benchSets === 1 ? 'serie' : 'series'}`;
  renderZone(period, benchSets);
}

function renderActivity(period) {
  const days = period.id === 'vacio' ? EMPTY_WEEK : ACTIVITY_WEEK;
  $('#activityRange').textContent = period.id === 'vacio' ? '1–7 nov' : '17–22 nov';
  $('#activityLabel').textContent =
    period.id === 'vacio' ? 'Semana del periodo · ningún día con sesión registrada' : 'Semana de ejemplo · entrenos, descanso previsto y días sin registro';
  $('#activityStrip').innerHTML = days
    .map(
      (day) =>
        `<li class="activity-day ${day.state}"><strong>${day.day}</strong><span>${day.note}</span>${day.session ? `<a href="#/progreso" data-progress="session" data-exercise="banca" data-session="${day.session}">Ver sesión</a>` : ''}</li>`,
    )
    .join('');
}

function renderExerciseDetail(points, period) {
  $('#titulo-ejercicio').textContent = 'Press de banca con barra';
  $('#ejercicioResumen').textContent = points.length
    ? `${fmtKg(points[0].set.kg)} → ${fmtKg(points[points.length - 1].set.kg)} kg × 8 · ${points.length} ${points.length === 1 ? 'sesión' : 'sesiones'} · ${period.range}`
    : `Sin sesiones de banca entre el ${period.range}.`;
  $('#ejercicioSesiones').innerHTML = points.length
    ? points
        .map(
          ({ session, set }) =>
            `<li><a class="session-link" href="#/progreso" data-progress="session" data-exercise="banca" data-session="${session.id}"${progressState.session === session.id ? ' aria-current="true"' : ''}><strong>${session.dateLabel}</strong><small>${fmtKg(set.kg)} kg × ${set.reps} · ${session.sets.length} series · ver origen</small></a></li>`,
        )
        .join('')
    : '<li class="hint">Sin sesiones en este periodo: no hay origen que abrir.</li>';
}

function renderSessionDetail() {
  const session = PROGRESS_SESSIONS.find((candidate) => candidate.id === progressState.session);
  $('#titulo-sesion').textContent = `Sesión del ${session ? session.dateLabel : 'periodo'}`;
  $('#sesionOrigen').textContent = session
    ? `Origen: ${session.id} · ${session.dateLabel} · ${session.exerciseLabel} · carga en kg y repeticiones`
    : 'Sin sesión seleccionada en este periodo.';
  $('#sesionRows').innerHTML = session
    ? session.sets
        .map(
          (set) =>
            `<tr><th scope="row">${set.number}</th><td>${session.exerciseLabel}</td><td>${fmtKg(set.kg)} kg</td><td>${set.reps}</td></tr>`,
        )
        .join('')
    : '';
}

function renderProgress() {
  const period = PROGRESS_PERIODS[progressState.period];
  const sessions = periodSessions(period);
  const points = sessions.map((session) => ({ session, set: comparableSet(session) })).filter((point) => point.set);
  $('#progressPeriod').value = progressState.period;
  $('#progressWindow').textContent = `Periodo: ${period.label} · ${period.range}`;
  $('#progressConclusion').textContent =
    points.length > 1
      ? `La banca subió de ${fmtKg(points[0].set.kg)} a ${fmtKg(points[points.length - 1].set.kg)} kg a 8 repeticiones; las dominadas se mantuvieron estables.`
      : points.length === 1
        ? `Una sola sesión de banca (${fmtKg(points[0].set.kg)} kg × 8) entre el 16 y el 22 de nov: sin comparación dentro del periodo.`
        : 'Sin registros entre el 1 y el 7 de nov: no hay cambios que mostrar.';
  $('#progressResumen').hidden = progressState.level !== 'resumen';
  $('#progressEjercicio').hidden = progressState.level !== 'ejercicio';
  $('#progressSesion').hidden = progressState.level !== 'sesion';
  renderPerformance(sessions, period);
  renderExposure(sessions, period);
  renderActivity(period);
  renderExerciseDetail(points, period);
  renderSessionDetail();
}

function focusProgressHeading(id) {
  const heading = $(`#${id}`);
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus();
  }
}

function applyProgressAction(action, data) {
  const previousLevel = progressState.level;
  if (action === 'summary') {
    progressState.level = 'resumen';
    progressState.session = null;
  } else if (action === 'exercise') {
    progressState.level = 'ejercicio';
    progressState.exercise = data.exercise || 'banca';
  } else if (action === 'session') {
    progressState.level = 'sesion';
    progressState.exercise = data.exercise || 'banca';
    progressState.session = data.session;
  } else if (action === 'zone') {
    progressState.zone = data.zone;
  } else {
    return;
  }
  renderProgress();
  if (previousLevel !== progressState.level) focusProgressHeading(progressState.level === 'ejercicio' ? 'titulo-ejercicio' : progressState.level === 'sesion' ? 'titulo-sesion' : 'titulo-evolucion');
}

function render() {
  const route = routeFromHash();
  const meta = ROUTES[route];

  $$('.view').forEach((view) => {
    view.hidden = view.id !== meta.view;
  });
  if (meta.view === 'view-pendiente') {
    $('#titulo-pendiente').textContent = meta.title;
    $('#pendiente-copy').textContent = `${meta.title}: fuera del alcance de T03.1`;
  }

  $$('[data-route]').forEach((link) => {
    if (link.getAttribute('data-route') === route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('#crumbs').textContent = `TrainingLab · ${meta.title}`;
  renderInicio();
  renderGear();
  if (route === 'zen') renderZen();
  if (route === 'progreso') {
    renderProgress();
    if (progressState.level === 'resumen') focusProgressHeading('titulo-evolucion');
  }
}

// ---- navigation and chrome ----
document.addEventListener('click', (event) => {
  const action = event.target.closest('[data-progress]');
  if (action) {
    event.preventDefault();
    applyProgressAction(action.dataset.progress, action.dataset);
    return;
  }
  const link = event.target.closest('a[href^="#/"]');
  if (!link) return;
  event.preventDefault();
  if (link.getAttribute('href') !== location.hash) location.hash = link.getAttribute('href');
});

window.addEventListener('hashchange', render);

$('#navToggle').addEventListener('click', () => {
  const button = $('#navToggle');
  const expanded = button.getAttribute('aria-expanded') !== 'true';
  button.setAttribute('aria-expanded', String(expanded));
  button.querySelector('.nav-toggle-full').textContent = expanded ? 'Ocultar navegación' : 'Mostrar navegación';
  button.querySelector('.nav-toggle-compact').textContent = expanded ? 'Ocultar menú' : 'Mostrar menú';
  $('#shell').classList.toggle('nav-hidden', !expanded);
});

// ---- Inicio and ZEN ----
$('#stateToggle').addEventListener('click', () => {
  session.started = !session.started;
  session.completed = session.started ? 2 : 0;
  session.sets = [];
  session.zenSeeded = false;
  setNote('');
  renderInicio();
});

$('#primaryCta').addEventListener('click', () => {
  if (session.started) {
    setNote('Demo: aquí se reanudaría la serie pendiente (T03.2).');
    return;
  }
  session.started = true;
  session.completed = 2;
  setNote('Demo: la sesión pasa al estado «Continuar».');
  renderInicio();
});

$('#zenCta').addEventListener('click', openZen);
$('#zenBack').addEventListener('click', () => {
  location.hash = '#/inicio';
});

$('#zenLogSet').addEventListener('click', () => {
  const number = session.sets.length + 1;
  session.sets.push({ number, reps: 6, load: '60 kg', rest: '90 s' });
  renderZen();
  $('#zenNote').textContent = `Serie ${number} de ejemplo registrada. Vuelve a Inicio: el estado y las series se conservan.`;
});

$$('[data-demo-button]').forEach((button) => {
  button.addEventListener('click', () => {
    setNote('Acción de demostración: sin persistencia en este prototipo.');
    window.setTimeout(() => setNote(''), 2600);
  });
});

// ---- equipamiento ----
$$('.gear-tile').forEach((tile) => {
  tile.addEventListener('click', () => {
    const key = tile.dataset.gear;
    dailyGear[key] = !dailyGear[key];
    renderGear();
    setNote(`${gearLabels[key]}: ${dailyGear[key] ? 'disponible' : 'no disponible'} hoy. El perfil de equipo no cambia.`);
  });
});

$('#resetTodayGear').addEventListener('click', () => {
  Object.keys(dailyGear).forEach((key) => {
    dailyGear[key] = true;
  });
  renderGear();
  setNote('Disponibilidad de hoy restablecida.');
});

$$('.filter-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const family = chip.dataset.filter;
    $$('.filter-chip').forEach((other) => other.setAttribute('aria-pressed', String(other === chip)));
    $$('.inventory-item').forEach((item) => {
      item.hidden = family !== 'todos' && item.dataset.family !== family;
    });
  });
});

$$('.edit-gear').forEach((button) => {
  button.addEventListener('click', () => {
    const form = button.closest('.inventory-item').querySelector('.gear-form');
    const opening = form.hidden;
    form.hidden = !opening;
    button.setAttribute('aria-expanded', String(opening));
    if (opening) {
      const values = Array.from(form.querySelectorAll('input, select')).map((field) => `${field.name}=${field.value}`);
      form.dataset.original = JSON.stringify(values);
    }
  });
});

$$('.gear-form').forEach((form) => {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const item = form.closest('.inventory-item');
    const range = form.elements.range?.value;
    const increment = form.elements.increment?.value;
    const bar = form.elements.bar?.value;
    const plates = form.elements.plates?.value;
    const weight = form.elements.weight?.value;
    const levels = form.elements.levels?.value;
    const availability = form.elements.availability?.value;
    if (range) item.querySelector('[data-description]').textContent = `Par de ${range.replace(/[–-]/, ' a ')} kg · incremento de ${increment} kg`;
    if (bar && plates) item.querySelector('[data-description]').textContent = `Barra de ${bar} kg + ${plates} kg en discos`;
    if (weight) item.querySelector('[data-description]').textContent = `${weight} kg · mango reforzado`;
    if (levels) item.querySelector('[data-description]').textContent = `${levels} niveles · ligera a extra fuerte`;
    if (availability) item.querySelector('[data-habitual]').textContent = availability;
    form.hidden = true;
    item.querySelector('.edit-gear').setAttribute('aria-expanded', 'false');
    setNote(`Ejemplo guardado para ${item.querySelector('h2').textContent}: sin persistencia real.`);
  });
  form.querySelector('[data-cancel]').addEventListener('click', () => {
    const original = JSON.parse(form.dataset.original || '[]');
    form.querySelectorAll('input, select').forEach((field) => {
      const saved = original.find((entry) => entry.startsWith(`${field.name}=`));
      if (saved) field.value = saved.slice(field.name.length + 1);
    });
    form.hidden = true;
    form.closest('.inventory-item').querySelector('.edit-gear').setAttribute('aria-expanded', 'false');
    setNote('Edición de ejemplo cancelada.');
  });
});

// ---- Rutinas ----
$$('.selection-item').forEach((item) => {
  item.addEventListener('click', () => {
    const key = item.dataset.routine;
    const day = $$('.week-day').find((candidate) => candidate.dataset.routine === key)?.dataset.day;
    selectRoutine(key, day);
  });
});

$$('.week-day').forEach((day) => {
  day.addEventListener('click', () => {
    if (day.dataset.routine) selectRoutine(day.dataset.routine, day.dataset.day);
    else {
      $$('.week-day').forEach((other) => other.setAttribute('aria-pressed', String(other === day)));
      setNote('Día de descanso: no hay rutina asignada en este ejemplo.');
    }
  });
});

// ---- Medidas ----
function selectBodyPoint(point) {
  if (!point) return;
  $$('.body-point').forEach((other) => {
    const selected = other === point;
    other.classList.toggle('is-selected', selected);
    other.setAttribute('aria-pressed', String(selected));
  });
  $('#punto-nombre').textContent = point.dataset.name;
  $('#punto-guia').textContent = point.dataset.guide;
  $('#protocolSummary').textContent = `Cómo se mide ${point.dataset.name.toLowerCase()}`;
  $('#protocolText').textContent = point.dataset.guide;
  $('.protocol').open = true;
}

$$('.body-point').forEach((point) => {
  point.addEventListener('click', () => selectBodyPoint(point));
});

// Progreso → Medidas: la cintura abre su guía, no la última zona elegida.
$('#waistLink').addEventListener('click', () => selectBodyPoint($('.body-point[data-point="cintura"]')));
$('#progressPeriod').addEventListener('change', (event) => {
  progressState.period = event.target.value;
  progressState.level = 'resumen';
  progressState.session = null;
  renderProgress();
});
// Los puntos se regeneran con cada periodo: el manejo de teclado se delega al documento.
document.addEventListener('keydown', (event) => {
  const point = event.target.closest?.('.perf-point');
  if (!point || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  applyProgressAction('session', point.dataset);
});

const tabs = $$('.tab');
function selectTab(tab) {
  tabs.forEach((other) => {
    const selected = other === tab;
    other.setAttribute('aria-selected', String(selected));
    other.tabIndex = selected ? 0 : -1;
    $('#' + other.getAttribute('aria-controls')).hidden = !selected;
  });
}
tabs.forEach((tab) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    const current = tabs.indexOf(tab);
    let next = current;
    if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    selectTab(tabs[next]);
    tabs[next].focus();
  });
});

$('#goalSelect').addEventListener('change', renderDelta);
$('#methodChanged').addEventListener('change', renderDelta);

$('#measureForm').addEventListener('submit', (event) => {
  event.preventDefault();
  $('#measureNote').textContent = 'Prototipo estático: la fecha y el valor no se guardan (T03.3).';
});

if (!location.hash) location.replace(`${location.pathname}#/inicio`);
render();
renderDelta();
