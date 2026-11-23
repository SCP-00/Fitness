/**
 * Training 2.0 — the measurement catalogue: four families, their instrument,
 * their unit and how far their guide has been verified.
 *
 * Two sources are reconciled here, and neither is rewritten:
 *
 *   1. the shared protocols in
 *      `bodylab/core/measurements/src/protocols.ts` (what the tape or the
 *      anthropometer does, with its landmark and its source);
 *   2. the anthropometry atlas the owner delivered as
 *      `antropometria-traininglab.zip` — `indice.json` (which tile belongs to
 *      which ID), `revision-visual.json` (the visual state of every tile) and
 *      `guia-v1/fichas.json` (the four cards that already have text, an image
 *      and a citation).
 *
 * The four families are the four instruments of the atlas: perímetros,
 * anchuras, longitudes (which is where the atlas files `height` and `weight`
 * too, under «longitudes inferiores y básicas») and pliegues. Every one of them
 * is a **direct reading**; the composition figures of sheet 08 are estimates and
 * live in `COMPOSITION_ESTIMATES`, outside the families, because an estimate is
 * not a reading and must never be stored as one.
 *
 * Rules this module keeps instead of resolving by invention:
 *
 *   · a metric with no protocol in the shared catalogue has `guide.status:
 *     "pending"` and **no instruction text** — the card stays selectable, the
 *     steps stay empty;
 *   · `waist` is one ID with two sex variants (navel for men, natural waist for
 *     women), not two catalogue entries;
 *   · `shoulders` and `biacromial` stay separate IDs. The shared protocol calls
 *     both of them a breadth at the acromia, so the overlap is declared in a
 *     note instead of being merged; `shoulders_left`/`shoulders_right` are
 *     listed by the atlas as pending protocol and receive no guide;
 *   · skinfolds have no side: the atlas declares none, so the catalogue does not
 *     invent left and right;
 *   · an image is referenced only where the atlas has a card for that metric
 *     (`waist`, `hips`, `biceps`) and its reviewed state is not `definir`,
 *     `corregir` or `separar`. Nothing is copied into `assets/measurements/`
 *     here — that shelf belongs to the seguimiento lane — so every reference
 *     says `ready: false` until the file lands.
 *
 * Pure data + pure lookups. Tested at `tests/measurement-catalog.test.mjs`.
 *
 * @module domain/measurement-catalog
 */

/**
 * @typedef {"perimeter" | "breadth" | "length" | "skinfold"} FamilyId
 * @typedef {"cm" | "kg" | "mm"} Unit
 * @typedef {"tape" | "anthropometer" | "caliper" | "scale" | "stadiometer"} Method
 * @typedef {"conservar" | "marcar" | "revisar" | "corregir" | "definir" |
 *   "unificar" | "contexto" | "separar"} VisualState
 * @typedef {{ sheet: string, row: number, col: number, state: VisualState,
 *   note: string | null }} AtlasTile
 * @typedef {{ ref: string, ready: boolean, review: VisualState }} ImageRef
 * @typedef {{ id: string, label: string, family: FamilyId, unit: Unit,
 *   method: Method, reading: "direct", sides: "single" | "bilateral",
 *   priority: boolean, protocolId: string | null,
 *   guide: { status: "ready" | "pending", note: string | null },
 *   visual: AtlasTile, image: ImageRef | null,
 *   variants?: readonly { sex: "male" | "female", label: string,
 *     visual: AtlasTile, image: ImageRef | null }[],
 *   note?: string }} Measurement
 */

/** The four families of the atlas, in the order the form shows them. */
export const MEASUREMENT_FAMILIES = Object.freeze([
  Object.freeze({
    id: /** @type {const} */ ("perimeter"),
    label: "Perímetros",
    hint: "Contornos con cinta no extensible.",
    unit: "cm",
  }),
  Object.freeze({
    id: /** @type {const} */ ("breadth"),
    label: "Anchuras",
    hint: "Distancias entre dos puntos óseos con antropómetro.",
    unit: "cm",
  }),
  Object.freeze({
    id: /** @type {const} */ ("length"),
    label: "Longitudes y básicas",
    hint: "Segmentos, estatura y peso.",
    unit: "cm",
  }),
  Object.freeze({
    id: /** @type {const} */ ("skinfold"),
    label: "Pliegues",
    hint: "Espesor cutáneo con plicómetro, en milímetros.",
    unit: "mm",
  }),
]);

/** The four metrics the first integration starts with, in that order. */
export const PRIORITY_MEASUREMENT_IDS = Object.freeze([
  "weight",
  "waist",
  "hips",
  "biceps",
]);

/** What each reviewed state means, straight from `revision-visual.json`. */
export const VISUAL_STATE_LABELS = Object.freeze({
  conservar: "Visual coherente como apoyo con texto",
  marcar: "Añadir referencias o postura para que pueda enseñarse el punto",
  revisar: "Encuadre o contacto insuficiente para confirmar",
  corregir: "Corregir el dibujo antes de usarlo",
  definir: "Cerrar el protocolo antes de dibujar",
  unificar: "Compartir guía de perímetro relajado, manteniendo IDs históricos",
  contexto: "Ilustración de contexto o fuente, sin instrucciones de medición",
  separar: "Dividir las dos pruebas en recursos independientes",
});

/** Atlas sheets as the ZIP names them. */
const S = {
  perimeters: "01-perimetros-principales.png",
  arm: "02-brazo-y-muneca.png",
  otherPerimeters: "03-otros-perimetros.png",
  breadths: "04-anchuras-oseas.png",
  upperLengths: "05-longitudes-superiores.png",
  lowerLengths: "06-longitudes-inferiores-y-basicas.png",
  skinfolds: "07-pliegues.png",
};

/**
 * `indice.json` tile → sheet, grid position and reviewed state. The state comes
 * from `revision-visual.json`; the note is its text, kept verbatim so the view
 * can disclose it.
 * @type {Readonly<Record<string, AtlasTile>>}
 */
const TILES = {
  waist_male: {
    sheet: S.perimeters,
    row: 1,
    col: 1,
    state: "marcar",
    note: "El marcador tapa el ombligo. Mostrar el punto anatómico y distinguir el sitio histórico del sitio de otros protocolos.",
  },
  waist_female: {
    sheet: S.perimeters,
    row: 1,
    col: 2,
    state: "marcar",
    note: "La cinta está sobre la zona estrecha. Identificar el protocolo y evitar confundir cintura natural con ombligo.",
  },
  hips: {
    sheet: S.perimeters,
    row: 1,
    col: 3,
    state: "revisar",
    note: "El encuadre lateral no permite comprobar pies juntos ni horizontalidad posterior.",
  },
  chest: {
    sheet: S.perimeters,
    row: 2,
    col: 1,
    state: "marcar",
    note: "La camiseta oculta el punto anatómico. Mostrar el nivel de ambos puntos de referencia y la continuidad posterior.",
  },
  thigh: {
    sheet: S.perimeters,
    row: 2,
    col: 2,
    state: "marcar",
    note: "Marcar los extremos anatómicos que definen el punto medio y mostrar la pierna medida relajada.",
  },
  calf: {
    sheet: S.perimeters,
    row: 2,
    col: 3,
    state: "conservar",
    note: null,
  },
  wrist: { sheet: S.arm, row: 1, col: 1, state: "marcar", note: null },
  biceps: { sheet: S.arm, row: 1, col: 2, state: "unificar", note: null },
  biceps_flexed: { sheet: S.arm, row: 1, col: 3, state: "conservar", note: null },
  forearm: { sheet: S.arm, row: 2, col: 1, state: "marcar", note: null },
  forearm_flexed: { sheet: S.arm, row: 2, col: 2, state: "marcar", note: null },
  triceps: {
    sheet: S.arm,
    row: 2,
    col: 3,
    state: "unificar",
    note: "Mismo perímetro relajado que biceps según el catálogo actual. Mantener el pliegue tricipital como otra métrica.",
  },
  neck: {
    sheet: S.otherPerimeters,
    row: 1,
    col: 1,
    state: "corregir",
    note: "La cinta parece un collar en la base del cuello. Marcar la laringe y colocar la cinta inmediatamente debajo según el catálogo.",
  },
  mid_axillary: {
    sheet: S.otherPerimeters,
    row: 1,
    col: 2,
    state: "definir",
    note: "La figura se lee como una banda bajo el busto. Definir una altura reproducible y renombrar antes de redibujar.",
  },
  hip_upper: {
    sheet: S.otherPerimeters,
    row: 1,
    col: 3,
    state: "marcar",
    note: null,
  },
  shoulders: { sheet: S.otherPerimeters, row: 2, col: 1, state: "marcar", note: null },
  ankle: { sheet: S.otherPerimeters, row: 2, col: 2, state: "conservar", note: null },
  ref_tape: {
    sheet: S.otherPerimeters,
    row: 2,
    col: 3,
    state: "conservar",
    note: "Regla transversal para perímetros. Contacto continuo sin holgura, surco ni hundimiento.",
  },
  biacromial: { sheet: S.breadths, row: 1, col: 1, state: "marcar", note: null },
  bi_iliac: { sheet: S.breadths, row: 1, col: 2, state: "marcar", note: null },
  wrist_breadth: { sheet: S.breadths, row: 1, col: 3, state: "corregir", note: null },
  elbow_breadth: { sheet: S.breadths, row: 2, col: 1, state: "corregir", note: null },
  knee_breadth: { sheet: S.breadths, row: 2, col: 2, state: "corregir", note: null },
  malleolar_breadth: {
    sheet: S.breadths,
    row: 2,
    col: 3,
    state: "revisar",
    note: null,
  },
  hand_width: { sheet: S.upperLengths, row: 1, col: 1, state: "marcar", note: null },
  arm_span: { sheet: S.upperLengths, row: 1, col: 2, state: "marcar", note: null },
  stature_sitting: {
    sheet: S.upperLengths,
    row: 1,
    col: 3,
    state: "conservar",
    note: null,
  },
  upper_arm_length: {
    sheet: S.upperLengths,
    row: 2,
    col: 1,
    state: "marcar",
    note: null,
  },
  forearm_length: {
    sheet: S.upperLengths,
    row: 2,
    col: 2,
    state: "marcar",
    note: null,
  },
  hand_length: {
    sheet: S.upperLengths,
    row: 2,
    col: 3,
    state: "marcar",
    note: null,
  },
  subischial_leg_length: {
    sheet: S.lowerLengths,
    row: 1,
    col: 1,
    state: "marcar",
    note: null,
  },
  thigh_length: {
    sheet: S.lowerLengths,
    row: 1,
    col: 2,
    state: "marcar",
    note: "Vista lateral útil. Marcar trocánter mayor y línea articular lateral de rodilla; indicar apoyo en la pierna opuesta.",
  },
  lower_leg_length: {
    sheet: S.lowerLengths,
    row: 1,
    col: 3,
    state: "marcar",
    note: null,
  },
  foot_length: {
    sheet: S.lowerLengths,
    row: 2,
    col: 1,
    state: "conservar",
    note: null,
  },
  height: { sheet: S.lowerLengths, row: 2, col: 2, state: "conservar", note: null },
  weight: { sheet: S.lowerLengths, row: 2, col: 3, state: "conservar", note: null },
  abdominal_skinfold: {
    sheet: S.skinfolds,
    row: 1,
    col: 1,
    state: "corregir",
    note: "La separación al ombligo parece mayor que los 2 cm del protocolo del proyecto. Marcar sitio y lado.",
  },
  chest_skinfold: {
    sheet: S.skinfolds,
    row: 1,
    col: 2,
    state: "definir",
    note: "Cerrar el sitio, orientación y población del protocolo de pliegues antes de usar el dibujo.",
  },
  thigh_skinfold: {
    sheet: S.skinfolds,
    row: 1,
    col: 3,
    state: "marcar",
    note: null,
  },
  triceps_skinfold: {
    sheet: S.skinfolds,
    row: 2,
    col: 1,
    state: "marcar",
    note: null,
  },
  suprailiac_skinfold: {
    sheet: S.skinfolds,
    row: 2,
    col: 2,
    state: "definir",
    note: "Mostrar cresta ilíaca, línea axilar del método elegido y dirección del pliegue. El borde de la ropa no fija el sitio.",
  },
  ref_skinfold_caliper: {
    sheet: S.skinfolds,
    row: 2,
    col: 3,
    state: "corregir",
    note: "Las dos mordazas deben tocar los lados del mismo pliegue levantado. Mostrar contacto, orientación y separación de los dedos según el protocolo.",
  },
};

const tile = (/** @type {string} */ id) => {
  const entry = TILES[id];
  if (!entry) throw new RangeError(`El atlas no tiene el cuadro «${id}».`);
  return entry;
};

/**
 * A guide image that the atlas already contains. It is a reference, not a
 * promise: the seguimiento lane owns `assets/measurements/`, so `ready` stays
 * false until the file is there.
 * @param {string} file
 * @param {VisualState} review
 * @returns {ImageRef}
 */
const atlasImage = (file, review) =>
  Object.freeze({ ref: `guia-v1/recursos/${file}`, ready: false, review });

/**
 * States that close the guide: `definir` means the protocol itself is not
 * settled, `separar` that one drawing still covers two different tests. A
 * `corregir` drawing does not close the text — the landmark and the tension come
 * from the reviewed protocol document and stay valid — so it is disclosed as a
 * visual warning instead of hiding the guide.
 */
const BLOCKING_STATES = Object.freeze(["definir", "separar"]);

/**
 * @param {{ id: string, label: string, family: FamilyId, unit: Unit,
 *   method: Method, tileId: string, sides?: "single" | "bilateral",
 *   protocolId?: string | null, image?: ImageRef, priority?: boolean,
 *   variants?: readonly { sex: "male" | "female", label: string,
 *     tileId: string, image: ImageRef }[], note?: string }} input
 * @returns {Measurement}
 */
function measurement({
  id,
  label,
  family,
  unit,
  method,
  tileId,
  sides = "single",
  protocolId = id,
  image,
  priority = false,
  variants,
  note,
}) {
  const visual = tile(tileId);
  const hasProtocol = protocolId !== null;
  const blocked = BLOCKING_STATES.includes(visual.state);
  const guideNote = hasProtocol
    ? blocked
      ? "El protocolo existe, pero la revisión visual pide cerrarlo o corregir el dibujo antes de usarlo como instrucción."
      : null
    : "El catálogo compartido no trae protocolo para esta métrica: la ficha queda como catálogo con la guía pendiente y sin instrucciones inventadas.";

  return Object.freeze({
    id,
    label,
    family,
    unit,
    method,
    reading: /** @type {const} */ ("direct"),
    sides,
    priority,
    protocolId,
    guide: Object.freeze({
      status: hasProtocol && !blocked ? "ready" : "pending",
      note: guideNote,
    }),
    visual,
    image: image ?? null,
    ...(variants
      ? {
          variants: Object.freeze(
            variants.map((variant) =>
              Object.freeze({
                sex: variant.sex,
                label: variant.label,
                visual: tile(variant.tileId),
                image: variant.image,
              }),
            ),
          ),
        }
      : {}),
    ...(note ? { note } : {}),
  });
}

/** @type {readonly Measurement[]} */
export const MEASUREMENT_CATALOG = Object.freeze([
  // ── Perímetros ───────────────────────────────────────────────────────────
  measurement({
    id: "waist",
    label: "Cintura",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "waist_male",
    priority: true,
    variants: [
      {
        sex: "male",
        label: "Cintura · hombres",
        tileId: "waist_male",
        image: atlasImage("cintura-hombres.webp", "marcar"),
      },
      {
        sex: "female",
        label: "Cintura · mujeres",
        tileId: "waist_female",
        image: atlasImage("cintura-mujeres.webp", "marcar"),
      },
    ],
    note: "Un solo ID con dos variantes por sexo: ombligo (hombres) y punto más estrecho (mujeres). El método se conserva del protocolo histórico y no se mezcla con el de cadera.",
  }),
  measurement({
    id: "hips",
    label: "Cadera",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "hips",
    priority: true,
    image: atlasImage("cadera.webp", "revisar"),
  }),
  measurement({
    id: "chest",
    label: "Pecho",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "chest",
  }),
  measurement({
    id: "neck",
    label: "Cuello",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "neck",
  }),
  measurement({
    id: "mid_axillary",
    label: "Torso en axilas",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "mid_axillary",
  }),
  measurement({
    id: "hip_upper",
    label: "Cadera alta",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "hip_upper",
  }),
  measurement({
    id: "wrist",
    label: "Muñeca",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "wrist",
    sides: "bilateral",
  }),
  measurement({
    id: "biceps",
    label: "Perímetro del brazo relajado",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "biceps",
    sides: "bilateral",
    priority: true,
    image: atlasImage("brazo-relajado.svg", "unificar"),
    note: "El atlas comparte esta guía con su alias histórico «tríceps»; el ID de la métrica es el del perímetro relajado.",
  }),
  measurement({
    id: "biceps_flexed",
    label: "Brazo contraído",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "biceps_flexed",
    sides: "bilateral",
  }),
  measurement({
    id: "forearm",
    label: "Antebrazo",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "forearm",
    sides: "bilateral",
  }),
  measurement({
    id: "forearm_flexed",
    label: "Antebrazo contraído",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "forearm_flexed",
    sides: "bilateral",
  }),
  measurement({
    id: "triceps",
    label: "Tríceps",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "triceps",
    sides: "bilateral",
    note: "Es el mismo perímetro relajado que «biceps» según el catálogo compartido. El pliegue tricipital es otra métrica y vive en «pliegues».",
  }),
  measurement({
    id: "thigh",
    label: "Muslo",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "thigh",
    sides: "bilateral",
  }),
  measurement({
    id: "calf",
    label: "Pantorrilla",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "calf",
    sides: "bilateral",
  }),
  measurement({
    id: "ankle",
    label: "Tobillo",
    family: "perimeter",
    unit: "cm",
    method: "tape",
    tileId: "ankle",
    sides: "bilateral",
  }),

  // ── Anchuras ─────────────────────────────────────────────────────────────
  measurement({
    id: "biacromial",
    label: "Anchura de hombros",
    family: "breadth",
    unit: "cm",
    method: "anthropometer",
    tileId: "biacromial",
  }),
  measurement({
    id: "shoulders",
    label: "Hombros",
    family: "breadth",
    unit: "cm",
    method: "anthropometer",
    tileId: "shoulders",
    note: "ID separado de «biacromial» y no se fusiona con él: el protocolo compartido mide ambos de acromio a acromio (una anchura, no un contorno), así que la ficha declara el solapamiento en lugar de inventar un perímetro. Las variantes «shoulders_left» y «shoulders_right» figuran en el atlas como protocolo pendiente y no reciben guía.",
  }),
  measurement({
    id: "bi_iliac",
    label: "Anchura de cadera",
    family: "breadth",
    unit: "cm",
    method: "anthropometer",
    tileId: "bi_iliac",
  }),
  measurement({
    id: "wrist_breadth",
    label: "Anchura de muñeca",
    family: "breadth",
    unit: "cm",
    method: "anthropometer",
    tileId: "wrist_breadth",
    sides: "bilateral",
  }),
  measurement({
    id: "elbow_breadth",
    label: "Anchura de codo",
    family: "breadth",
    unit: "cm",
    method: "anthropometer",
    tileId: "elbow_breadth",
    sides: "bilateral",
  }),
  measurement({
    id: "knee_breadth",
    label: "Anchura de rodilla",
    family: "breadth",
    unit: "cm",
    method: "anthropometer",
    tileId: "knee_breadth",
    sides: "bilateral",
  }),
  measurement({
    id: "malleolar_breadth",
    label: "Anchura de tobillo",
    family: "breadth",
    unit: "cm",
    method: "anthropometer",
    tileId: "malleolar_breadth",
    sides: "bilateral",
  }),
  measurement({
    id: "hand_width",
    label: "Anchura de la mano",
    family: "breadth",
    unit: "cm",
    method: "anthropometer",
    tileId: "hand_width",
    sides: "bilateral",
  }),

  // ── Longitudes y básicas ─────────────────────────────────────────────────
  measurement({
    id: "height",
    label: "Estatura",
    family: "length",
    unit: "cm",
    method: "stadiometer",
    tileId: "height",
    protocolId: null,
  }),
  measurement({
    id: "weight",
    label: "Peso",
    family: "length",
    unit: "kg",
    method: "scale",
    tileId: "weight",
    protocolId: null,
    priority: true,
  }),
  measurement({
    id: "arm_span",
    label: "Envergadura",
    family: "length",
    unit: "cm",
    method: "tape",
    tileId: "arm_span",
  }),
  measurement({
    id: "stature_sitting",
    label: "Estatura sentado",
    family: "length",
    unit: "cm",
    method: "tape",
    tileId: "stature_sitting",
  }),
  measurement({
    id: "upper_arm_length",
    label: "Longitud del brazo",
    family: "length",
    unit: "cm",
    method: "tape",
    tileId: "upper_arm_length",
    sides: "bilateral",
  }),
  measurement({
    id: "forearm_length",
    label: "Longitud del antebrazo",
    family: "length",
    unit: "cm",
    method: "tape",
    tileId: "forearm_length",
    sides: "bilateral",
  }),
  measurement({
    id: "hand_length",
    label: "Longitud de la mano",
    family: "length",
    unit: "cm",
    method: "tape",
    tileId: "hand_length",
    sides: "bilateral",
  }),
  measurement({
    id: "subischial_leg_length",
    label: "Longitud de pierna",
    family: "length",
    unit: "cm",
    method: "tape",
    tileId: "subischial_leg_length",
    sides: "bilateral",
  }),
  measurement({
    id: "thigh_length",
    label: "Longitud del muslo",
    family: "length",
    unit: "cm",
    method: "tape",
    tileId: "thigh_length",
    sides: "bilateral",
  }),
  measurement({
    id: "lower_leg_length",
    label: "Longitud de la pierna baja",
    family: "length",
    unit: "cm",
    method: "tape",
    tileId: "lower_leg_length",
    sides: "bilateral",
  }),
  measurement({
    id: "foot_length",
    label: "Longitud del pie",
    family: "length",
    unit: "cm",
    method: "tape",
    tileId: "foot_length",
    sides: "bilateral",
  }),

  // ── Pliegues (sin protocolo en el catálogo compartido) ───────────────────
  measurement({
    id: "triceps_skinfold",
    label: "Pliegue tricipital",
    family: "skinfold",
    unit: "mm",
    method: "caliper",
    tileId: "triceps_skinfold",
    protocolId: null,
    note: "El atlas no declara lado para los pliegues: quedan sin lado hasta que el protocolo lo fije.",
  }),
  measurement({
    id: "abdominal_skinfold",
    label: "Pliegue abdominal",
    family: "skinfold",
    unit: "mm",
    method: "caliper",
    tileId: "abdominal_skinfold",
    protocolId: null,
  }),
  measurement({
    id: "suprailiac_skinfold",
    label: "Pliegue suprailíaco",
    family: "skinfold",
    unit: "mm",
    method: "caliper",
    tileId: "suprailiac_skinfold",
    protocolId: null,
  }),
  measurement({
    id: "chest_skinfold",
    label: "Pliegue pectoral",
    family: "skinfold",
    unit: "mm",
    method: "caliper",
    tileId: "chest_skinfold",
    protocolId: null,
  }),
  measurement({
    id: "thigh_skinfold",
    label: "Pliegue del muslo",
    family: "skinfold",
    unit: "mm",
    method: "caliper",
    tileId: "thigh_skinfold",
    protocolId: null,
  }),
]);

/**
 * Composition figures. They are **estimates**, not readings: the atlas files
 * them on sheet 08 and none of them has a direct protocol, so they stay out of
 * the four families and can never be stored as a tape or a scale value.
 * @type {readonly { id: string, label: string, unit: string,
 *   reading: "estimate", source: string, note: string }[]}
 */
export const COMPOSITION_ESTIMATES = Object.freeze([
  Object.freeze({
    id: "body_fat_percentage",
    label: "Grasa corporal estimada",
    unit: "%",
    reading: "estimate",
    source: "08-composicion-y-condicion.png",
    note: "Requiere un método de estimación que el catálogo compartido todavía no declara; no se registra como lectura directa.",
  }),
  Object.freeze({
    id: "lean_mass",
    label: "Masa magra estimada",
    unit: "kg",
    reading: "estimate",
    source: "08-composicion-y-condicion.png",
    note: "Derivada del peso y de la grasa estimada; nunca se toma con cinta.",
  }),
  Object.freeze({
    id: "bone_mass",
    label: "Masa ósea estimada",
    unit: "kg",
    reading: "estimate",
    source: "08-composicion-y-condicion.png",
    note: "Ninguna báscula doméstica la mide: es una estimación de fabricante.",
  }),
  Object.freeze({
    id: "water_percentage",
    label: "Agua corporal estimada",
    unit: "%",
    reading: "estimate",
    source: "08-composicion-y-condicion.png",
    note: "Estimación de impedancia; no es comparable con un perímetro.",
  }),
]);

/**
 * Atlas tiles that teach an instrument or a step, not a metric. They are kept
 * apart so they never appear as a recordable measurement.
 * @type {readonly { id: string, label: string, visual: AtlasTile }[]}
 */
export const CONTEXT_RESOURCES = Object.freeze([
  Object.freeze({
    id: "ref_tape",
    label: "Tensión de la cinta",
    visual: tile("ref_tape"),
  }),
  Object.freeze({
    id: "ref_skinfold_caliper",
    label: "Cómo usar el plicómetro",
    visual: tile("ref_skinfold_caliper"),
  }),
]);

/** `biceps_left` → `biceps`. A bilateral pair is one metric, two sides. */
export function baseMeasurementId(id) {
  return id.replace(/_(left|right)$/, "");
}

/** The side an ID carries, or `null`. */
export function sideOfMeasurement(id) {
  if (id.endsWith("_left")) return "left";
  if (id.endsWith("_right")) return "right";
  return null;
}

/**
 * One metric by base or sided ID.
 * @param {string} id
 * @returns {Measurement | null}
 */
export function measurementOf(id) {
  const base = baseMeasurementId(id);
  return MEASUREMENT_CATALOG.find((entry) => entry.id === base) ?? null;
}

/**
 * The stored ID for one side of a metric. A metric that is not bilateral keeps
 * its own ID: the catalogue never invents a side for a waist.
 * @param {string} id
 * @param {"left" | "right"} [side]
 */
export function storageIdFor(id, side) {
  const entry = measurementOf(id);
  if (!entry) return null;
  if (!side) return entry.id;
  if (entry.sides !== "bilateral") return entry.id;
  return `${entry.id}_${side}`;
}

/**
 * The metrics of one family, priority first.
 * @param {FamilyId} family
 * @returns {Measurement[]}
 */
export function catalogByFamily(family) {
  if (!MEASUREMENT_FAMILIES.some((entry) => entry.id === family)) {
    throw new RangeError(`Familia de medición desconocida: ${String(family)}.`);
  }
  return MEASUREMENT_CATALOG.filter((entry) => entry.family === family).sort(
    (a, b) => Number(b.priority) - Number(a.priority),
  );
}

/**
 * How complete the catalogue is per family. `complete` is always the full atlas
 * count for that family; nothing is hidden.
 * @returns {{ family: FamilyId, label: string, count: number,
 *   ready: number, pending: number }[]}
 */
export function catalogInventory() {
  return MEASUREMENT_FAMILIES.map((family) => {
    const entries = MEASUREMENT_CATALOG.filter(
      (entry) => entry.family === family.id,
    );
    return {
      family: family.id,
      label: family.label,
      count: entries.length,
      ready: entries.filter((entry) => entry.guide.status === "ready").length,
      pending: entries.filter((entry) => entry.guide.status === "pending").length,
    };
  });
}

/** Metrics whose guide is still pending, with the reason it is pending. */
export function pendingGuides() {
  return MEASUREMENT_CATALOG.filter(
    (entry) => entry.guide.status === "pending",
  );
}

/** Metrics the first integration starts with, in the owner's order. */
export function priorityMeasurements() {
  return PRIORITY_MEASUREMENT_IDS.map((id) => /** @type {Measurement} */ (
    MEASUREMENT_CATALOG.find((entry) => entry.id === id)
  )).filter(Boolean);
}
