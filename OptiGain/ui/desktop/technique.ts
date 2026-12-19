import { demo } from "./motion.js";
import { gearNames, type Slot } from "../model.js";
const guide: Record<string, [string, string]> = {};
function cue(ids: string, setup: string, move: string) {
  for (const id of ids.split(" ")) guide[id] = [setup, move];
}
cue(
  "wall",
  "Apoya ambas manos en una pared firme a la altura del pecho y retrocede un paso.",
  "Acerca el pecho a la pared doblando los codos y vuelve a empujar. Mantén el cuerpo alineado.",
);
cue(
  "knee",
  "Apoya rodillas y manos. Mantén una línea entre hombros, cadera y rodillas.",
  "Baja el pecho sin adelantar la cabeza y empuja el suelo sin hundir la cintura.",
);
cue(
  "pushup",
  "Manos un poco más separadas que los hombros. Apoya la parte delantera de los pies y deja libres los talones.",
  "Desciende el pecho con el tronco alineado. Empuja el suelo y vuelve sin rebote.",
);
cue(
  "closepush",
  "Coloca las manos algo más juntas que en tu flexión habitual, sin forzar las muñecas.",
  "Mantén los codos cerca del torso y sube como una sola pieza.",
);
cue(
  "dips",
  "Usa unas paralelas firmes. Sostén el cuerpo sin encoger los hombros.",
  "Flexiona los codos solo hasta donde controles el hombro. Empuja para subir sin balanceo.",
);
cue(
  "press",
  "Túmbate en el suelo con las rodillas flexionadas y una mancuerna en cada mano.",
  "Empuja hacia arriba. Al bajar mantén las muñecas sobre los codos y apoya suavemente los brazos en el suelo.",
);
cue(
  "bench",
  "Asegura los soportes, ajusta los topes y pide ayuda para sacar y guardar la barra. Apoya ambos pies.",
  "Desciende de forma controlada hacia el pecho. Vuelve a empujar sin rebotar ni levantar la cadera.",
);
cue(
  "chest parkpress",
  "Ajusta el asiento si es posible para que las asas queden cerca de la mitad del pecho.",
  "Mantén la espalda apoyada. Empuja hacia delante y vuelve sin dejar caer el mecanismo.",
);
cue(
  "overhead",
  "De pie con una mancuerna a cada lado de los hombros, mantén las costillas sobre la pelvis.",
  "Empuja hacia arriba sin arquear la zona lumbar. Vuelve despacio a la altura de los hombros.",
);
const vertical =
  "Acerca el pecho a la barra llevando los codos hacia abajo. Desciende con control sin impulsarte con las piernas.";
cue(
  "pullup",
  "Comprueba la estabilidad de la barra. Agarra con palmas hacia delante y deja los hombros activos.",
  vertical,
);
cue(
  "chinup",
  "Usa una barra estable y agarra con las palmas hacia ti, aproximadamente al ancho de los hombros.",
  vertical,
);
cue(
  "neutral",
  "Comprueba que los agarres paralelos sean firmes y las palmas queden enfrentadas.",
  vertical,
);
cue(
  "assisted",
  "Configura el contrapeso siguiendo las instrucciones de la máquina. Más asistencia reduce la exigencia.",
  vertical,
);
cue(
  "pulldown",
  "Fija los muslos bajo el soporte y toma la barra con un agarre cómodo.",
  "Lleva los codos hacia abajo y la barra por delante, hacia el pecho. Regresa sin balancear el tronco.",
);
cue(
  "inverted",
  "Usa una barra baja fija. Mantén talones apoyados y el tronco alineado.",
  "Acerca el pecho a la barra y vuelve extendiendo los brazos con control.",
);
cue(
  "row",
  "Adelanta un pie y apoya la mano libre sobre el muslo. Inclina el tronco desde la cadera.",
  "Lleva la mancuerna hacia la cadera sin girar el torso. Baja y repite al otro lado.",
);
cue(
  "parkrow",
  "Ajusta tu posición según la estación y sujeta las asas con las muñecas alineadas.",
  "Tira de las asas hacia el torso sin impulsarte hacia atrás. Vuelve con control.",
);
cue(
  "bandrow",
  "Comprueba que la banda esté intacta y el anclaje estable. Mantén la cara fuera de la trayectoria de retroceso.",
  "Lleva los codos hacia atrás, con el torso estable. Suelta la tensión gradualmente.",
);
cue(
  "pullover",
  "Túmbate con las rodillas dobladas. Usa un peso ligero con cierres verificados y agarre firme con ambas manos.",
  "Con codos algo flexionados, lleva los brazos hacia atrás solo en el rango cómodo y vuelve sobre el pecho sin arquearte.",
);
cue(
  "curl",
  "De pie con las palmas hacia delante, coloca los codos cerca del torso.",
  "Flexiona los codos sin impulsar la cadera. Baja las dos mancuernas lentamente.",
);
cue(
  "hammer",
  "Una mancuerna en cada mano, con las palmas enfrentadas.",
  "Mantén las muñecas rectas al doblar los codos. Baja sin balancear el tronco.",
);
cue(
  "cablecurl",
  "De pie frente a la polea baja, toma la barra con las palmas hacia arriba. Mantén el torso estable.",
  "Flexiona los codos junto al cuerpo sin balancearte. Baja la barra con control y mantén las muñecas alineadas.",
);
cue(
  "bandcurl",
  "Pisa el centro de una banda en buen estado con ambos pies y sujeta los extremos.",
  "Flexiona los codos junto al torso y vuelve despacio sin soltar tensión de golpe.",
);
cue(
  "concentration",
  "Siéntate en un apoyo firme y coloca la parte posterior del brazo contra el interior del muslo.",
  "Flexiona el codo sin mover el hombro. Desciende con control y cambia de lado.",
);
cue(
  "extension",
  "Sujeta una mancuerna ligera con ambas manos sobre la cabeza. Verifica antes el cierre de los discos.",
  "Mantén el tronco estable, dobla los codos para bajar la carga detrás de la cabeza y extiéndelos sin forzar el hombro.",
);
const squat =
  "Flexiona rodillas y caderas siguiendo la dirección de los pies. Baja hasta donde conserves el apoyo y vuelve a levantarte.";
cue(
  "squat",
  "Elige una separación cómoda de los pies. Apoya talón y ambos lados del antepié.",
  squat,
);
cue(
  "goblet",
  "Sujeta una mancuerna firme cerca del pecho. Mantén los pies completamente apoyados.",
  squat,
);
cue(
  "sumo",
  "Abre un poco más la postura y orienta las puntas hacia fuera. Sujeta la mancuerna entre las piernas.",
  squat,
);
cue(
  "legextension",
  "Ajusta el respaldo para alinear las rodillas con el eje de giro. Coloca el rodillo delante de las espinillas, justo por encima de los tobillos, y toma las asas.",
  "Mantén la pelvis y la espalda apoyadas. Eleva el rodillo al extender las rodillas sin golpear el tope. Regresa con control, sin dejar caer las placas.",
);
cue(
  "machinerow",
  "Ajusta el asiento para alcanzar las asas cerca de la altura de los hombros. Apoya los pies y el pecho sin encorvarte.",
  "Lleva los codos atrás manteniendo las muñecas alineadas. Regresa con control sin despegar el pecho del apoyo.",
);
cue(
  "legcurl",
  "Alinea las rodillas con el eje de giro. Apoya la parte baja de las pantorrillas sobre el rodillo y ajusta la sujeción de los muslos sin presionar las rodillas.",
  "Sujeta las asas, apoya la espalda y lleva los talones hacia abajo y atrás sin levantar la cadera. Vuelve despacio, sin perder el contacto con el rodillo.",
);
cue(
  "legpress parklegs",
  "Apoya la espalda y la pelvis. Coloca los pies planos en la plataforma de la máquina.",
  "Empuja sin bloquear bruscamente las rodillas. Vuelve hasta antes de que la pelvis se despegue del respaldo.",
);
cue(
  "split",
  "Coloca los pies en dos líneas paralelas, uno adelantado. Sujeta los pesos a los lados.",
  "Desciende verticalmente, empuja con el pie delantero para volver y cambia de lado.",
);
cue(
  "lunge",
  "De pie, da un paso atrás dejando espacio lateral suficiente para mantener el equilibrio.",
  "Flexiona ambas rodillas, empuja con el pie delantero y recoge la pierna. Alterna lados.",
);
cue(
  "hinge",
  "Sujeta las mancuernas cerca de los muslos y flexiona ligeramente las rodillas.",
  "Desplaza la cadera atrás sin redondear la espalda. Vuelve a erguirte antes de perder el control del tronco.",
);
const bridge =
  "Eleva la pelvis hasta alinear hombros, cadera y rodillas sin arquear la espalda. Baja con control.";
cue(
  "bridge",
  "Túmbate boca arriba, flexiona las rodillas y apoya los pies planos.",
  bridge,
);
cue(
  "loadedbridge",
  "Túmbate con ambos pies apoyados. Protege la pelvis con una toalla y sujeta el peso con ambas manos.",
  bridge,
);
cue(
  "singlebridge",
  "Túmbate boca arriba con una rodilla flexionada y ese pie apoyado. Eleva el otro pie.",
  "Eleva la pelvis sin girarla y vuelve a bajar. Repite con el otro pie de apoyo.",
);
cue(
  "deadbug",
  "Boca arriba, eleva las piernas flexionadas y los brazos hacia el techo.",
  "Aleja un brazo y la pierna opuesta sin perder el control lumbar. Vuelve y alterna.",
);
cue(
  "birddog",
  "Coloca las manos bajo los hombros y las rodillas bajo la cadera.",
  "Alarga un brazo y la pierna opuesta sin girar la pelvis. Regresa y alterna.",
);
cue(
  "crunch",
  "Túmbate con las rodillas flexionadas y los pies apoyados. Extiende los brazos junto a los muslos.",
  "Acerca las costillas a la pelvis. Eleva suavemente los hombros y dirige las manos hacia las rodillas. Vuelve sin tirar del cuello.",
);
cue(
  "kneeraise",
  "Sujeta firmemente una barra estable. Empieza sin balanceo.",
  "Acerca las rodillas al tronco sin tomar impulso. Baja despacio y detente si pierdes el agarre.",
);
const raise =
  "Eleva los talones sin girar los tobillos. Haz una pausa y vuelve a apoyar con control.";
cue(
  "calf",
  "Apoya los pies paralelos en suelo firme. Usa la pared como apoyo si hace falta.",
  raise,
);
cue(
  "singlecalf",
  "Sujétate a una pared estable y levanta un pie. Completa ambos lados por separado.",
  raise,
);
cue(
  "dbcalf",
  "De pie en suelo plano, sostén las dos mancuernas a los lados solo si mantienes el equilibrio.",
  raise,
);
cue(
  "rowpair",
  "Sujeta una mancuerna en cada mano, flexiona ligeramente las rodillas e inclínate desde las caderas.",
  "Lleva los codos hacia atrás con el torso estable. Baja ambas mancuernas sin redondear la espalda.",
);
cue(
  "lateral",
  "Con cargas ligeras, mantén los codos algo flexionados y las muñecas alineadas.",
  "Eleva los brazos ligeramente por delante de los costados hasta una altura cómoda, sin superar los hombros. Baja sin balanceo.",
);
cue(
  "shrug",
  "De pie con los brazos extendidos a los lados, mantén la mirada al frente.",
  "Eleva y baja ambos hombros sin hacer círculos ni adelantar la cabeza.",
);
cue(
  "reversecurl",
  "Con las palmas hacia los muslos, sujeta las mancuernas y mantén las muñecas rectas.",
  "Flexiona los codos sin balancear el cuerpo. Baja despacio con los codos junto a los costados.",
);
cue(
  "tibraise",
  "Apoya la espalda en una pared y adelanta ligeramente los pies, con los talones firmes.",
  "Eleva las puntas de los pies hacia las espinillas sin levantar los talones. Vuelve lentamente.",
);
cue(
  "sideleg",
  "Túmbate de lado en la colchoneta, con la pelvis alineada y la rodilla de abajo algo flexionada.",
  "Eleva la pierna de arriba sin girar el tronco ni apuntar los dedos hacia el techo. Baja y cambia de lado.",
);
cue(
  "pausesquat",
  "Apoya ambos pies en el suelo y elige una separación cómoda.",
  "Flexiona caderas y rodillas, pausa un instante donde controles la postura y vuelve de pie sin rebotar.",
);
export function studioCue(id:string){return guide[id]}
export function technique(id: string, slot?: Slot) {
  const steps = guide[id];
  if (!steps) return "";
  return `<details class="technique"><summary>Cómo hacerlo</summary><button type="button" data-studio="${id}">Explorar en 3D</button>${demo(id)}
 ${slot ? `<small>${gearNames[slot.gear] || "Peso corporal"} · Nivel ${slot.level}/3</small>` : ""}
 <ol><li>${steps[0]}</li><li>${steps[1]}</li></ol>
 <p class="micro">Respira con normalidad. Si aparece dolor, detente. Si el movimiento alterna lados, anota repeticiones por lado.</p></details>`;
}
