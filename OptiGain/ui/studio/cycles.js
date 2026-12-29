// Count returns to the starting angle. Gaps split a set, never interpolate them.
export function cycles(samples,minimum=30) {
  // Some native clips have regular 5–6 Hz sampling. Accept that cadence
  // for counting only. A missing sample or a long gap still breaks the run.
  const gaps=samples.slice(1).map(([t],i)=>t-samples[i][0]).sort((a,b)=>a-b);
  const step=gaps[Math.floor(gaps.length/2)];
  const slow=gaps.length>=8&&step>150&&step<=205&&gaps.filter(d=>Math.abs(d-step)<=10).length>=.85*gaps.length;
  const limit=slow?Math.min(210,step+10):150;
  const out=[];
  let run=[],baseline;
  function flush(){
    if(run.length<9)return;
    const median=(a,b,c)=>[a,b,c].sort((x,y)=>x-y)[1];
    let start=run[0][0], base=baseline??=median(...run.slice(0,3).map(r=>r[1])), sign=0,peak=0,turn=0;
    let armed=false;
    for(let i=1;i<run.length-1;i++){
      const t=run[i][0],a=median(run[i-1][1],run[i][1],run[i+1][1]);
      if(!sign){
        if(Math.abs(a-base)<minimum/3){armed=true;start=t;continue}
        if(!armed)continue;
        sign=Math.sign(a-base);peak=0;
      }
      const d=sign*(a-base);
      if(d>peak){peak=d;turn=t}
      if(d>Math.max(minimum*7/30,peak*.15))continue;
      if(peak>=minimum&&turn-start>=220&&t-turn>=220&&t-start<=15000)
        out.push({start,turn,end:t,arc:Math.round(peak)});
      sign=0;start=t;
    }
  }
  for(const [ms,a] of samples){
    if(a==null||!Number.isFinite(a)||run.length&&ms-run.at(-1)[0]>limit){flush();run=[]}
    if(Number.isFinite(a))run.push([ms,a]);
  }
  flush();
  return out;
}

// Compare only paired, visible samples in the selected cycle. Never infer
// strength, bar velocity or an injury risk from a projected angle.
export function describeCycles(samples,minimum=30){
  const reps=cycles(samples,minimum);
  const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
  const result=reps.map(rep=>{
    const rows=samples.filter(([t])=>t>=rep.start&&t<=rep.end);
    const paired=rows.filter(([,a,b])=>Number.isFinite(a)&&Number.isFinite(b));
    const pairedRatio=paired.length/rows.length;
    const enough=pairedRatio>=.85&&paired.length>=8&&
      paired[0][0]-rep.start<=100&&rep.end-paired.at(-1)[0]<=100&&
      paired.every(([t],i)=>!i||t-paired[i-1][0]<=150);
    const delta=enough?Math.round(median(paired.map(([,a,b])=>Math.abs(a-b)))):null;
    const outward=rows.filter(([t])=>t<=rep.turn);
    const speed=outward.length>=6&&outward.every(([t],i)=>!i||t-outward[i-1][0]<=150)?Math.round(Math.abs(outward.at(-1)[1]-outward[0][1])*1000/(rep.turn-rep.start)):null;
    return {...rep,delta,speed,pairedRatio};
  });
  const reference=result.slice(0,2);
  if(result.length>=3&&reference.every(r=>r.speed>0)){
    const rate=(reference[0].speed+reference[1].speed)/2;
    const arc=(reference[0].arc+reference[1].arc)/2;
    for(const r of result.slice(2)){
      r.rangePct=Math.round(100*r.arc/arc);
      if(r.speed!==null&&Math.abs(r.arc/arc-1)<=.10)r.speedPct=Math.round(100*(r.speed/rate-1));
    }
  }
  return result;
}

// Side-view angle from the ankle to the projected forefoot, relative to
// horizontal. The sign convention assumes image y increases downwards.
export function footPitch(points){
  if(points.length!==3)return null;
  const [,ankle,toe]=points;
  const dx=Math.abs(toe[0]-ankle[0]),dy=toe[1]-ankle[1];
  return dx>=18?Math.atan2(dy,dx)*180/Math.PI:null;
}
