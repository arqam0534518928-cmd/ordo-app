import { Decoder, Stream } from "@garmin/fitsdk";
import type { Telemetry,Performance } from "../../../health/data";

export function decodeFit(bytes:Uint8Array):Telemetry {
  const decoder=new Decoder(Stream.fromByteArray(bytes));
  if(!decoder.isFIT())throw Error("Invalid activity");
  const {messages,errors}=decoder.read();
  if(errors.length)throw Error("Unreadable recording");
  const records=messages.recordMesgs??[];
  const coordinates:[number,number][]=[];
  const degrees=180/2**31;
  for(const r of records){
    if(r.positionLat==null||r.positionLong==null)continue;
    const lat=r.positionLat*degrees,lon=r.positionLong*degrees;
    if(Math.abs(lat)<=90&&Math.abs(lon)<=180&&(lat!==0||lon!==0))coordinates.push([lat,lon]);
  }
  // Preserve both endpoints without shipping a multi-hour, per-second trace.
  const route=coordinates.length<=900?coordinates:Array.from({length:900},(_,i)=>
    coordinates[Math.round(i*(coordinates.length-1)/899)]);
  const summary=messages.sessionMesgs?.[0];
  const metrics:Performance={
    seconds:summary?.totalTimerTime,ftp:summary?.thresholdPower,watts:summary?.avgPower,
    np:summary?.normalizedPower,maxWatts:summary?.maxPower,tss:summary?.trainingStressScore,
    intensity:summary?.intensityFactor,cadence:summary?.avgRunningCadence??summary?.avgCadence,
  };
  const hrSeconds:Record<number,number>={},powerSeconds:Record<number,number>={};
  const bins:{hr:number;power:number;h:number;p:number}[]=[];
  let first:number|undefined,peak=0;
  const window:number[]=[];
  let sum=0,watts=0,count=0,previous=-2,fourth=0,windows=0;
  for(const [i,r] of records.entries()){
    const stamp=Number(r.timestamp);
    if(!Number.isFinite(stamp))continue;
    first??=stamp;
    const elapsed=Math.floor((stamp-first)/1000);
    if(elapsed<0 || elapsed>=172800)continue;
    // Preserve pauses as gaps. Never extend a sample across a recording break.
    const delta=(Number(records[i+1]?.timestamp)-stamp)/1000;
    const seconds=delta>0 && delta<=10 ? delta : 1;
    for(let t=0;t<seconds;t++){
      const minute=Math.floor((elapsed+t)/60);
      const b=bins[minute]??={hr:0,power:0,h:0,p:0};
      if(r.heartRate!=null && r.heartRate>0){
        hrSeconds[r.heartRate]=(hrSeconds[r.heartRate]??0)+1;
        b.hr+=r.heartRate;b.h++;
      }
      if(r.power!=null){
        // Compute a 30-second rolling power average only across continuous samples.
        if(previous+1!==elapsed+t){window.length=0;sum=0}
        previous=elapsed+t;
        window.push(r.power);
        sum+=r.power;
        watts+=r.power;
        count++;
        if(window.length>30)sum-=window.shift()!;
        if(window.length===30){fourth+=(sum/30)**4;windows++}
        powerSeconds[r.power]=(powerSeconds[r.power]??0)+1;
        peak=Math.max(peak,r.power);
        b.power+=r.power;b.p++;
      }
    }
  }
  if(peak)metrics.maxWatts??=peak;
  if(count)metrics.watts??=Math.round(watts/count);
  if(windows)metrics.np??=Math.round((fourth/windows)**.25);
  const minutes=Array.from({length:bins.length},(_,i)=>{
    const b=bins[i];
    return {hr:b?.h?Math.round(b.hr/b.h):null,power:b?.p?Math.round(b.power/b.p):null};
  });
  return {metrics,minutes,hrSeconds,powerSeconds,route};
}
