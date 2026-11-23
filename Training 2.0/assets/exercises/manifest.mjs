export const EXERCISE_MEDIA = Object.freeze({
  "dumbbell-floor-press": Object.freeze({
    still: "./assets/exercises/dumbbell-floor-press.jpg",
    stillAlt: "Fotografía de press de suelo con mancuernas: tumbado boca arriba con los brazos extendidos sobre el pecho.",
    caption: "Referencia exacta · press de suelo con mancuernas",
    sourceKey: "free-exercise-db",
    source: "free-exercise-db · dominio público (Unlicense)",
    upstreamKey: "dumbbell-floor-press",
    upstreamId: "edb-dumbbell-floor-press",
    width: 850,
    height: 567,
  }),
  "isometric-side-plank": Object.freeze({
    still: "./assets/exercises/isometric-side-plank.jpg",
    stillAlt: "Fotografía de plancha lateral isométrica: apoyo sobre un antebrazo y el lateral del pie, con la cadera elevada.",
    caption: "Referencia exacta · plancha lateral isométrica",
    sourceKey: "free-exercise-db",
    source: "free-exercise-db · dominio público (Unlicense); instrucciones redactadas por BodyLab",
    upstreamKey: "side-plank",
    upstreamId: "edb-side-bridge",
    width: 850,
    height: 567,
  }),
});

export const EXERCISE_MEDIA_GAPS = Object.freeze({
  "push-ups": "BodyLab 0975 describe flexiones con banda alrededor de los brazos; no coincide con la variante sin banda del prototipo.",
  "pull-ups": "BodyLab 0015 describe una máquina de barras paralelas; no coincide con la dominada en barra del prototipo.",
  dips: "BodyLab 3287 describe fondos apoyados en un banco; no coincide con los fondos en paralelas del prototipo.",
  "single-arm-dumbbell-row": "No hay una referencia de remo con una sola mancuerna; las entradas disponibles usan dos mancuernas u otro patrón.",
});

export function exerciseMedia(exerciseId) {
  return EXERCISE_MEDIA[exerciseId] ?? null;
}

export function exerciseMediaGap(exerciseId) {
  return EXERCISE_MEDIA_GAPS[exerciseId] ?? null;
}
