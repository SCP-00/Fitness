// One source at a time. Timestamps are absolute. Default civil dates use Bogotá time.
const hour = 3600000;
type Sample = [start:number,end:number,value:number];
export function intervals(samples:Sample[],sleep:boolean,local=false, stats={overlaps:0}) {
  const days=new Map<string,number>();
  function add(start:number,end:number,amount:number) {
    let t=start;
    do {
      let day:string, boundary:number;
      if(local){
        const d=new Date(t);
        // Advance by a calendar day, not 24 hours, across DST.
        const offset=sleep && d.getHours()>=12 ? 1 : 0;
        const noon=new Date(d.getFullYear(),d.getMonth(),d.getDate()+offset,12);
        day=[noon.getFullYear(),String(noon.getMonth()+1).padStart(2,"0"),String(noon.getDate()).padStart(2,"0")].join("-");
        boundary=sleep?+noon:+new Date(d.getFullYear(),d.getMonth(),d.getDate()+1);
      }else{
        day=new Date(t+(sleep?7:-5)*hour).toISOString().slice(0,10);
        boundary=Date.parse(day+(sleep?"T12:00:00":"T00:00:00")+"-05:00")+(sleep?0:24*hour);
      }
      const stop=Math.min(end,boundary);
      if(stop<t || (stop===t && t<end))throw Error("Fecha fuera de rango");
      const value=sleep?(stop-t)/hour:end===start?amount:amount*(stop-t)/(end-start);
      days.set(day,(days.get(day)??0)+value);
      t=stop;
    }while(t<end);
  }
  if(sleep){
    const events:Sample[]=[];
    for(const [a,b,s] of samples)events.push([a,s,1-s],[b,-s,s-1]);
    let asleep=0,awake=0,last=0;
    for(const [t,s,w] of events.sort((a,b)=>a[0]-b[0])){
      if(t>last && asleep>0 && awake===0)add(last,t,0);
      asleep+=s;awake+=w;last=t;
    }
  }else{
    let covered=-Infinity,point=-Infinity;
    for(const [a,b,n] of samples.sort((x,y)=>x[0]-y[0]||y[1]-x[1]||y[2]-x[2])){
      if(a<covered||(a===b&&a===point))stats.overlaps++;
      if(a===b){if(a>=covered&&a!==point)add(a,a,n);point=a;continue}
      if(b<=covered)continue;
      const t=Math.max(a,covered);
      add(t,b,n*(b-t)/(b-a));covered=b;
    }
    let fractional=0;
    for(const [day,n] of days){
      const steps=Math.round(n+fractional);
      fractional+=n-steps;
      days.set(day,steps);
    }
  }
  return days;
}
