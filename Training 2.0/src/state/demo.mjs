import { EXERCISE_PARTICIPATION } from "./exercise-participation.mjs";

export function createDemoState() {
  return {
    today: "2026-11-23",
    athlete: "Wendy",
    profileId: "home",
    temporaryProfile: null,
    pendingEquipment: null,
    gearCatalog: {
      barbell: { name: "Barra olímpica" },
      plates: { name: "Discos" },
      bench: { name: "Banco ajustable" },
      rack: { name: "Rack de sentadillas" },
      cables: { name: "Polea" },
      "leg-press": { name: "Prensa de piernas" },
      "lat-pulldown": { name: "Jalón al pecho" },
      "leg-extension": { name: "Extensión de piernas" },
    },
    profiles: {
      home: { name: "Casa", gear: ["dumbbells", "dip-bars", "pull-up-bar"] },
      away: { name: "Fuera de casa", gear: ["jump-rope"] },
    },
    week: [
      { day: "2026-11-23", title: "Tren superior", exerciseIds: ["dumbbell-floor-press", "pull-ups", "dips"] },
      { day: "2026-11-25", title: "Tren inferior", exerciseIds: ["dumbbell-split-squat", "glute-bridge"] },
      { day: "2026-11-27", title: "Cuerpo completo", exerciseIds: ["dumbbell-floor-press", "pull-ups", "dumbbell-split-squat"] },
    ],
    exercises: {
      "dumbbell-floor-press": { name: "Press de suelo con mancuernas", gear: ["dumbbells"], muscles: EXERCISE_PARTICIPATION["dumbbell-floor-press"] },
      "pull-ups": { name: "Dominadas", gear: ["pull-up-bar"], muscles: EXERCISE_PARTICIPATION["pull-ups"] },
      dips: { name: "Fondos en paralelas", gear: ["dip-bars"], muscles: EXERCISE_PARTICIPATION["dips"] },
      "dumbbell-split-squat": { name: "Sentadilla dividida con mancuernas", gear: ["dumbbells"], muscles: EXERCISE_PARTICIPATION["dumbbell-split-squat"] },
      "glute-bridge": { name: "Puente de glúteos", gear: [], muscles: EXERCISE_PARTICIPATION["glute-bridge"] },
      "push-ups": { name: "Flexiones", gear: [], muscles: EXERCISE_PARTICIPATION["push-ups"] },
      "reverse-lunge": { name: "Zancada hacia atrás", gear: [], muscles: EXERCISE_PARTICIPATION["reverse-lunge"] },
    },
    session: {
      status: "planned",
      exerciseId: "dumbbell-floor-press",
      plannedSets: 3,
      previous: { weightKg: 20, reps: 10, restSec: 75 },
      recorded: [],
      preview: { weightKg: 20, reps: 10, restSec: 75 },
      pendingSetChange: null,
    },
    history: [
      { id: "demo-session-1", day: "2026-11-09", exerciseId: "dumbbell-floor-press", weightKg: 17.5, reps: 10, effort: "near" },
      { id: "demo-session-2", day: "2026-11-16", exerciseId: "dumbbell-floor-press", weightKg: 20, reps: 10, effort: "failure" },
    ],
    measurements: [
      { id: "demo-waist-1", type: "waist", day: "2026-11-09", value: 86, unit: "cm", method: "F3/Navy" },
      { id: "demo-waist-2", type: "waist", day: "2026-11-16", value: 84.5, unit: "cm", method: "F3/Navy" },
    ],
  };
}
