import { personalRecoveryPanel } from "./personal-recovery.js";
import { responsePanel } from "./response.js";
import { db, days, fmt, names, places, esc } from "../model.js";
import { muscle, roles } from "./muscles.js";
function localKey(at:string) {
    const d = new Date(at);
    return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0"),
    ].join("-");
}
function median(ns:number[]) {
    const s = [...ns].sort((a, b) => a - b);
    return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2;
}
function supportingWork(history:typeof db.history){
    const counts=new Map<string,[number,number]>();
    for(const s of history){
      if(days(s.at)>=7)continue;
      for(const r of s.sets){
        if(r.warm||r.reps<=0)continue;
        for(const i of [1,2]){
          for(const zone of (roles[r.id]?.[i]||"").split(" ").filter(Boolean)){
            const pair=counts.get(zone)??[0,0];pair[i-1]++;counts.set(zone,pair);
          }
        }
      }
    }
    if(!counts.size)return "";
    const rows=[...counts].sort((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1]);
    const max=Math.max(...rows.map(([,v])=>v[0]+v[1]));
    return '<h3>Apoyo y estabilización · 7 días</h3><p class="micro">Verde · secundario. Violeta · estabilizador. El agarre cuenta como apoyo al sostener mancuernas. Las barras cuentan participaciones, sin atribuir el RIR a cada músculo.</p>'+
     rows.map(([zone,[a,b]])=>'<div class="support-row" data-support="'+zone+'"><b>'+esc(muscle[zone]||zone)+'</b><div class="gain-track"><i style="width:'+(100*a/max)+'%"></i><i style="width:'+(100*b/max)+'%"></i></div><span>'+a+(a===1?' secundaria · ':' secundarias · ')+b+' de estabilización</span></div>').join("");
}
export function insights() {
    const samples = new Map<string,{title:string;points:{day:string;reps:number;sleep?:number}[]}>();
    const zones = new Map<string,{age:number;n:number;close:number;known:number;previous:number}>();
    const history = db.history
        .filter((s) => Date.parse(s.at) <= Date.now() && days(s.at) < 84)
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    for (const s of history) {
        const age = days(s.at), day = localKey(s.at), seen = new Set();
        for (const row of s.sets) {
            if (row.warm || row.reps <= 0)
                continue;
            if (age < 14)
                for (const zone of (roles[row.id]?.[0] || "")
                    .split(" ")
                    .filter(Boolean)) {
                    const z = zones.get(zone) ?? {
                        age,
                        n: 0,
                        close: 0,
                        known: 0,
                        previous: 0,
                    };
                    if (age < 7) {
                        z.n++;
                        if (row.rir != null) {
                            z.known++;
                            if (row.rir <= 1)
                                z.close++;
                        }
                    }
                    else
                        z.previous++;
                    zones.set(zone, z);
                }
            if (seen.has(row.id))
                continue;
            seen.add(row.id);
            if (row.rir == null || s.location !== db.location)
                continue;
            const key = JSON.stringify([row.id, row.grams, row.rir]);
            const group = samples.get(key) ?? {
                title: `${esc(names[row.id] || row.id)} · ${row.grams ? fmt(row.grams / 1000) + (row.id === "assisted" ? " kg de asistencia" : " kg") : "sin carga externa"} · ${row.rir} RIR`,
                points: [],
            };
            if (!group.points.some((p) => p.day === day))
                group.points.push({
                    day,
                    reps: row.reps,
                    sleep: db.daily?.[day]?.sleep,
                });
            samples.set(key, group);
        }
    }
    const trends = [...samples.values()]
        .filter((g) => g.points.length >= 2)
        .map(({ title, points }) => {
        const [latest, ...prior] = points, base = median(prior.map((p) => p.reps)), delta = latest.reps - base;
        return `<details class="technique"><summary>${title} · ${delta > 0 ? "+" : ""}${fmt(delta)} rep.</summary><p>Última serie de referencia · ${latest.reps} rep. frente a una mediana de ${fmt(base)} en ${prior.length} días anteriores.</p>${points.map((p) => `<div class="old-reference"><small>${p.day}</small><b>${p.reps} rep.</b><small>${p.sleep == null ? "Sueño sin registrar" : fmt(p.sleep) + " h de sueño"}</small></div>`).join("")}</details>`;
    });
    return `${personalRecoveryPanel()}<section class="baseline" id="personal-trends"><h2>Tu rendimiento · ${esc(places[db.location])}</h2><p class="micro">Últimas 12 semanas · primera serie de trabajo por ejercicio y sesión. Misma carga y repeticiones en reserva (RIR). Una observación por día y condición. El sueño aporta contexto. El peso corporal, la técnica y el descanso entre series pueden variar.</p>${trends.join("") || "<p>Registra el esfuerzo de la primera serie en dos días distintos con la misma variante, carga y RIR para ver la diferencia.</p>"}</section>
${responsePanel()}<section class="baseline" id="regional-load"><h2>Esfuerzo por zona</h2><p class="micro">Todos los lugares · series principales de los últimos 7 días frente a los 7 anteriores. Se indica cuántas quedaron a 0–1 repeticiones del fallo entre las que tienen RIR. La carga reciente no mide la recuperación muscular.</p>${[...zones].map(([key, z]) => `<div class="old-reference" data-region="${key}"><b>${muscle[key]} · ${z.age === 0 ? "hoy" : "hace " + z.age + (z.age === 1 ? " día" : " días")}</b><span>${z.n} ${z.n===1?"serie":"series"} · antes ${z.previous}</span><small>${z.known ? z.close + " de " + z.known + " cerca del fallo" : "Sin RIR esta semana"}</small></div>`).join("") || "<p>Sin series de trabajo recientes.</p>"}${supportingWork(history)}</section>`;
}
