// Count returns to the starting angle. Gaps split a set, never interpolate them.
export function cycles(samples) {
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
        if(Math.abs(a-base)<10){armed=true;start=t;continue}
        if(!armed)continue;
        sign=Math.sign(a-base);peak=0;
      }
      const d=sign*(a-base);
      if(d>peak){peak=d;turn=t}
      if(d>Math.max(7,peak*.15))continue;
      if(peak>=30&&turn-start>=220&&t-turn>=220&&t-start<=15000)
        out.push({start,turn,end:t,arc:Math.round(peak)});
      sign=0;start=t;
    }
  }
  for(const [ms,a] of samples){
    if(a==null||!Number.isFinite(a)||run.length&&ms-run.at(-1)[0]>150){flush();run=[]}
    if(Number.isFinite(a))run.push([ms,a]);
  }
  flush();
  return out;
}
