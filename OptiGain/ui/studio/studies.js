// These studies are viewer-only. Never use them as exercise IDs in the planner.
export const studies={
  scapular:{
    title:"Tirón escapular en barra", family:"pullup", focus:"ClavicleL",
    roles:["scapula","lat trap","fore abs"],
    cues:["Cuelga con el cuerpo quieto y los brazos largos.","Separa ligeramente los hombros de las orejas sin tirar con los codos. Vuelve despacio."],
    watch:"El recorrido es corto. Mira el espacio entre el hombro y la oreja."
  },
  holdpull:{
    title:"Dominada con pausa arriba",family:"pullup",focus:"ForearmL",
    cues:["Empieza estable en la barra.","Sube sin impulso de piernas. Detente arriba solo si puedes conservar el control y baja suavemente."],
    watch:"Compara la pausa con la dominada continua. Evita adelantar el cuello para ganar altura."
  },
  supportedcalf:{
    title:"Gemelo unilateral con mancuerna y apoyo",family:"singlecalf",focus:"ShoeL",
    roles:["calf","soleus","fore abs"],
    cues:["Usa una mano para apoyarte. Sujeta la mancuerna del lado de la pierna que trabaja.","Eleva el talón y vuelve despacio. Repite al otro lado."],
    watch:"Si el agarre te limita, compara la variante sin mancuerna. El pie libre no impulsa el movimiento."
  },
  soleusraise:{
    title:"Talones con rodillas flexionadas",family:"singlecalf",focus:"ShoeL",
    roles:["soleus","calf","quad abs"],
    cues:["Apoya las manos en una superficie firme y flexiona un poco ambas rodillas.","Eleva los talones manteniendo la flexión. Baja sin rebote."],
    watch:"Observa el tobillo de perfil. Las rodillas mantienen casi el mismo ángulo."
  },
};
export const watchFor={
  pullup:"Mira los codos y la cadera. Los pies acompañan el cuerpo sin dar una patada.",
  lateral:"Observa el codo ligeramente flexionado durante todo el arco.",
  crunch:"Fíjate en las costillas. El cuello acompaña al pecho y los pies siguen apoyados.",
  singlecalf:"La mano da equilibrio. Sube sobre el antepié sin impulsarte con la pierna libre.",
  dbcalf:"Si falla el agarre primero, compara la elevación unilateral con apoyo.",
  wall:"Los dos pies permanecen apoyados. Acerca el pecho a la pared en bloque."
};
export const related={
  pullup:["scapular","holdpull"],scapular:["pullup","holdpull"],holdpull:["pullup","scapular"],
  dbcalf:["singlecalf","supportedcalf","soleusraise"], calf:["singlecalf","soleusraise"],
  singlecalf:["supportedcalf","soleusraise"],supportedcalf:["singlecalf","dbcalf"],
  soleusraise:["calf","singlecalf"], chinup:["pullup","scapular"],neutral:["pullup","scapular"]
};
