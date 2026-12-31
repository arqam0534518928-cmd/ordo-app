import type {Performance, Session, Telemetry} from "./data";

export function demoTelemetry(w:Session):Telemetry {
  const bike=w.sport==="Cycling";
  const strength=w.sport==="Strength";
  const metrics:Performance=strength?(w.id==="demo-1"?{sets:12,reps:10,weight:45}:{sets:15,reps:8,weight:52}):
    w.sport==="Running"?{cadence:w.id==="demo-2"?178:166}:{};
  const hrSeconds:Record<number,number>={},powerSeconds:Record<number,number>={};
  const points=Array.from({length:w.minutes},(_,i)=>{
    const phase=i/w.minutes;
    const wave=Math.sin(i*.71)+.43*Math.sin(i*1.8);
    const work=phase<.12?phase*6-1:phase>.9?(.9-phase)*12:Math.sin(i*.33)>.38?.98:-.22;
    return {hr:Math.round(work*21+wave*5+Math.sin(i*.24)*6),power:bike?
      Math.round(190+work*78+wave*38+Math.sin(i*2.5)*25):null};
  });
  const offset=(w.bpm??130)-points.reduce((s,p)=>s+p.hr,0)/w.minutes;
  for(const p of points){
    p.hr=Math.round(p.hr+offset);
    hrSeconds[p.hr]=(hrSeconds[p.hr]??0)+60;
    if(p.power!==null)powerSeconds[p.power]=(powerSeconds[p.power]??0)+60;
  }
  if(bike){
    const watts=points.map(p=>p.power!);
    metrics.watts=Math.round(watts.reduce((a,b)=>a+b,0)/watts.length);
    metrics.maxWatts=Math.max(...watts)+84;
    metrics.np=Math.round((watts.reduce((s,v)=>s+v**4,0)/watts.length)**.25);
  }
  return {metrics,minutes:points,hrSeconds,powerSeconds};
}
export function zoneTimes(seconds:Record<number,number>,threshold:number,power:boolean) {
  const limits=power?[.55,.75,.9,1.05]:[.6,.7,.8,.9];
  const totals=[0,0,0,0,0];
  for(const [value,time] of Object.entries(seconds)){
    const zone=limits.filter(limit=>Number(value)>limit*threshold).length;
    totals[zone]+=time;
  }
  return totals;
}
export function pace(w:Session){
  const speed=w.speed || (w.km && w.minutes ? w.km*60/w.minutes : 0);
  if(!speed)return "—";
  const seconds=Math.round(3600/speed);
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}
export function powerStats(metrics:Performance,ftp:number,minutes:number){
  const intensity=metrics.intensity??(metrics.np && ftp ? metrics.np/ftp : undefined);
  const tss=metrics.tss??(intensity!=null? (metrics.seconds??minutes*60)/36*intensity**2 : undefined);
  return {intensity,tss};
}
