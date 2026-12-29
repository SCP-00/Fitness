import type { Plan, Slot, State } from "../model.js";

// Technique advice belongs to the prescribed slot. A variation has no
// interchangeable load, record or volume with its parent.
export function coachStudy(
  s: Slot,
  state: State,
  place: string,
  energy: string,
  blocked: string[],
  now = Date.now(),
) {
  if (
    energy !== "ready" ||
    blocked.includes(s.group) ||
    s.rest_days ||
    s.recovery?.hold ||
    ["light", "resume", "deload"].includes(s.dose?.action ?? "")
  )
    return;
  if (!["pullup", "singlecalf", "dbcalf", "calf"].includes(s.id)) return;
  const sessions = state.history
    .filter(
      (x) =>
        x.location === place &&
        Date.parse(x.at) <= now &&
        now - Date.parse(x.at) <= 28 * 86400000,
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .filter((x) => x.sets.some((r) => r.id === s.id && !r.warm));
  const days = new Set<string>();
  const recent = sessions
    .filter((x) => {
      const date = new Date(Date.parse(x.at) - 5 * 3600000)
        .toISOString()
        .slice(0, 10);
      if (days.has(date)) return false;
      days.add(date);
      return true;
    })
    .slice(0, 2)
    .map((x) => x.sets.filter((r) => r.id === s.id && !r.warm));
  if (!recent.length) return;
  const first = recent[0];
  if (first.some((r) => r.unloading)) return;
  if(s.id==="dbcalf" && first.some(r=>r.limiter==="grip"))
    return {id:"singlecalf",manual:true,label:"Comparar gemelos sin carga",
      why:"En la última sesión señalaste que el agarre te limitó. Revisa la variante a una pierna con apoyo antes de cambiar tu plan."};
  if(first.some(r=>["general","core","grip"].includes(r.limiter??"")))return;
  const load = first[0].grams;
  const consistent =
    recent.length === 2 &&
    recent.every(
      (rows) =>
        rows.length >= Math.max(2, s.sets) &&
        rows.every(
          (r) =>
            !r.unloading &&
            !["grip","core","general"].includes(r.limiter??"") &&
            r.grams === load &&
            r.reps >= s.high &&
            r.rir != null &&
            r.rir >= 2,
        ),
    );
  if (s.id === "pullup") {
    if (first[0].reps < s.low)
      return {
        id: "scapular",
        label: "Ver tirón escapular",
        why: "La primera serie de la última sesión quedó por debajo del rango. Revisa el inicio de la dominada y el control de los hombros.",
      };
    if (consistent && s.grams === load)
      return {
        id: "holdpull",
        label: "Ver dominada con pausa",
        why: "En dos sesiones alcanzaste el extremo alto con al menos 2 RIR. Compara el control arriba con una pausa.",
      };
    return;
  }
  if (
    s.id === "singlecalf" &&
    consistent &&
    state.technique >= 2 &&
    ["single", "dumbbells"].some((key) =>
      state.gear[place]?.[key]?.some((g) => g > 0),
    )
  )
    return {
      id: "supportedcalf",
      label: "Ver unilateral con apoyo",
      why: "Dos sesiones en el extremo alto con margen y una mancuerna disponible. Compara la posición de la mano libre y el apoyo.",
    };
  if (
    s.id === "dbcalf" &&
    consistent &&
    load > 0 &&
    s.options.length &&
    load >= Math.max(...s.options)
  )
    return {
      id: "singlecalf",
      label: "Ver unilateral sin carga",
      why: "Llegaste al límite del equipo en dos sesiones con margen. Si te limita el agarre, puedes priorizar esta opción desde Hoy.",
    };
  if (s.id === "calf" && consistent)
    return {
      id: "soleusraise",
      label: "Ver talones con rodillas flexionadas",
      why: "Alcanzaste el extremo alto con margen en dos sesiones. Compara la posición de las rodillas durante la elevación.",
    };
}

// Replan with the engine instead of renaming a slot or copying its load.
export async function adaptCalves(
  plan: Plan,
  state: State,
  place: string,
  energy: string,
  blocked: string[],
  preferred: Record<string, string>,
  replan: () => Promise<Plan>,
  now = Date.now(),
) {
  if (
    state.live ||
    state.goal !== "muscle" ||
    state.week?.adaptive === false ||
    preferred.calves ||
    state.technique < 2 ||
    plan.recovery_week ||
    energy !== "ready" ||
    blocked.includes("calves")
  )
    return plan;
  const index = plan.slots.findIndex(
    (s) => s.group === "calves" && s.id === "dbcalf",
  );
  if (index < 0) return plan;
  const slot = plan.slots[index];
  if (
    slot.reason !== "limit" ||
    coachStudy(slot,state,place,energy,blocked,now)?.manual ||
    !slot.alternatives?.some((s) => s.id === "singlecalf") ||
    coachStudy(slot, state, place, energy, blocked, now)?.id !== "singlecalf"
  )
    return plan;
  const proposal = await replan();
  const next = proposal.slots[index];
  if (
    state.live ||
    proposal.recovery_week ||
    proposal.slots.length !== plan.slots.length ||
    proposal.slots.some((s, i) => i !== index && s.id !== plan.slots[i].id) ||
    next?.id !== "singlecalf" ||
    next.group !== "calves" ||
    next.gear !== "body" ||
    (next.grams !== 0 &&
      !(
        next.grams === null &&
        next.options?.length === 1 &&
        next.options[0] === 0
      )) ||
    next.sets > slot.sets ||
    next.recovery?.hold ||
    next.rest_days ||
    ["resume", "light", "deload"].includes(next.dose?.action ?? "")
  )
    return plan;
  const slots = proposal.slots.slice();
  slots[index] = { ...next, coachSwitch: "dbcalf" };
  return { ...proposal, slots };
}

// Each day has one vote. Missing feedback is unknown rather than a negative.
export function limiterPattern(state:Pick<State,"history">,id:string,place:string,grams:number,now=Date.now()){
  const days=new Map<string,Set<string>>();
  const labels:Record<string,string>={grip:"agarre",core:"estabilidad del torso",general:"cansancio general",target:"músculo objetivo"};
  for(const h of state.history){
    const t=Date.parse(h.at);
    if(h.location!==place||!Number.isFinite(t)||t>now||now-t>56*86400000)continue;
    const date=new Date(t);
    const key=[date.getFullYear(),date.getMonth(),date.getDate()].join("-");
    for(const row of h.sets){
      if(row.id!==id||row.grams!==grams||row.warm||row.unloading||!row.limiter||!Object.hasOwn(labels,row.limiter))continue;
      if(!days.has(key))days.set(key,new Set());
      days.get(key)!.add(row.limiter);
    }
  }
  if(!days.size)return "";
  const totals=Object.keys(labels).map(k=>({k,n:[...days.values()].filter(s=>s.has(k)).length})).sort((a,b)=>b.n-a.n);
  const top=totals[0];
  if(top.n===totals[1].n)return "Límites variados en "+days.size+" días con valoración a esta carga. Sin un patrón dominante.";
  const repeated=top.n>=3&&top.n/days.size>=.75;
  return "A igual carga y lugar señalaste "+labels[top.k]+" en "+top.n+" de "+days.size+
    " días con valoración en las últimas 8 semanas. "+(repeated?"Se repite en tus registros.":"Evidencia limitada.")+
    (id==="dbcalf"&&top.k==="grip"?" Compara la variante a una pierna con apoyo antes de subir la carga.":"");
}
