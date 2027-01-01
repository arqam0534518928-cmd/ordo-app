import type { NextRequest } from "next/server";
import { client, noStore, session } from "../../health-auth";
import { empty, preview, type Session, type Snapshot, type Vitals, type WeighIn } from "../../../health/data";

type Reader=ReturnType<typeof client>;
type RecordScore={
  id:string|number; start:string; end:string|null; nap?:boolean; sleep_id?:string; cycle_id?:number;
  sport_name?:string;
  score_state:string;
  score?:{strain:number; recovery_score:number; hrv_rmssd_milli:number; resting_heart_rate:number;
    average_heart_rate?:number;distance_meter?:number;kilojoule?:number;
    sleep_needed?:{need_from_sleep_debt_milli?:number}; sleep_consistency_percentage?:number;
    respiratory_rate:number; sleep_performance_percentage:number; stage_summary:Record<string,number>};
};
function num(val:unknown, precision=0) {
  return val==null || val==="" || !Number.isFinite(Number(val)) ? null : +Number(val).toFixed(precision);
}
async function whoop(reader:Reader, since:number, until:number, weekStart:number):Promise<Vitals> {
  // Older seven-day clients request only a recovery trend and today's strain.
  const extended=since-weekStart>10*86400000;
  // WHOOP filters by sleep start. Include the night preceding the first wake date.
  const list=async(path:string)=>{
    const records:RecordScore[]=[];
    const start=path==="activity/workout"?(extended?weekStart:since):path==="cycle"?since-36*3600000:weekStart-36*3600000;
    const query=new URLSearchParams({limit:"25",
      start:new Date(start).toISOString(),
      end:new Date(Math.min(until,Date.now())).toISOString()});
    if(start>=Date.now())return records;
    try {
      for(let page=0;page<5;page++){
        const result=await reader.get<{records:RecordScore[];next_token?:string}>(path+"?"+query);
        records.push(...result.records);
        if(!result.next_token)break;
        query.set("nextToken",result.next_token);
      }
    } catch { reader.status.error=true; }
    return records;
  };
  const [nights,scores,cycles,sessions]=await Promise.all(
    ["activity/sleep","recovery","cycle","activity/workout"].map(list));
  const inDay=(time:string)=>Date.parse(time)>=since && Date.parse(time)<until;
  const night=nights.find(n=>!n.nap && n.end && inDay(n.end));
  const cycle=cycles.find(c=>night ? c.id===night.cycle_id : !c.end && inDay(c.start));
  const recovery=scores.find(r=>night && r.sleep_id===night.id);
  const r=recovery?.score_state==="SCORED"?recovery.score:null;
  const sleep=night?.score_state==="SCORED"?night.score:null;
  const summary=sleep?.stage_summary;
  const stageMinutes=["awake","light_sleep","rem_sleep","slow_wave_sleep"].map(key=>
    Number(summary?.["total_"+key+"_time_milli"])/60000);
  const stages=stageMinutes.map(Math.round);
  const asleepMinutes=Math.round(stageMinutes.slice(1).reduce((a,b)=>a+b,0));
  const workout=sessions.find(w=>inDay(w.start) && w.score_state==="SCORED");
  const activities=sessions.flatMap<Session>(w=>{
    if(!w.end||Date.parse(w.start)<weekStart||Date.parse(w.start)>=until)return [];
    const minutes=Math.round((Date.parse(w.end)-Date.parse(w.start))/60000);
    if(!Number.isFinite(minutes)||minutes<=0)return [];
    const score=w.score_state==="SCORED"?w.score:null;
    const sport=(w.sport_name||"Workout").replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
    const km=score?.distance_meter?score.distance_meter/1000:null;
    return [{id:"whoop-"+w.id,start:w.start,name:sport,sport,minutes,km,speed:km?km*60/minutes:null,
      bpm:num(score?.average_heart_rate),kcal:score?.kilojoule!=null?num(score.kilojoule/4.184):null,
      source:"WHOOP",targets:[]}];
  });
  const trend=nights.flatMap(n=>{
    if(n.nap||!n.end||Date.parse(n.end)<weekStart||Date.parse(n.end)>=until)return [];
    const score=scores.find(s=>s.sleep_id===n.id && s.score_state==="SCORED")?.score;
    const sleep=n.score_state==="SCORED"?n.score:null;
    const minutes=["light_sleep","rem_sleep","slow_wave_sleep"].reduce((sum,key)=>
      sum+Number(sleep?.stage_summary?.["total_"+key+"_time_milli"])/60000,0);
    return score||(extended&&sleep)?[{wake:n.end,hrv:num(score?.hrv_rmssd_milli),rhr:num(score?.resting_heart_rate),
      recovery:num(score?.recovery_score),...(extended?{sleep:num(minutes),debt:num(Number(sleep?.sleep_needed?.need_from_sleep_debt_milli)/60000)}:{})}]:[];
  });
  return {wake:night?.end??null, recovery:num(r?.recovery_score),hrv:num(r?.hrv_rmssd_milli),
    trend,...(extended?{activities}:{}),consistency:num(sleep?.sleep_consistency_percentage),
    debt:num(Number(sleep?.sleep_needed?.need_from_sleep_debt_milli)/60000),
    rhr:num(r?.resting_heart_rate),respiration:num(sleep?.respiratory_rate,1),
    performance:num(sleep?.sleep_performance_percentage),
    stages:stages.every(Number.isFinite)?stages:null,
    asleepMinutes:Number.isFinite(asleepMinutes)?asleepMinutes:null,
    strain:cycle?.score_state==="SCORED"?num(cycle.score?.strain,1):null,
    workout:num(workout?.score?.strain,1)};
}
type Ride={id:number; name:string; starts:string; minutes:number; workout_type_id:number;
  workout_summary:null|Record<string,string>};
async function wahoo(reader:Reader,page:number) {
  const result=await reader.get<{workouts:Ride[];per_page:number;total:number}>("workouts?per_page=100&page="+page);
  const sessions=result.workouts.flatMap<Session>(w=>{
    const s=w.workout_summary;
    if(!s || !Number.isFinite(Date.parse(w.starts))) return [];
    const id=w.workout_type_id;
    const sport=[0,11,12,13,14,15,16,49,61].includes(id)?"Cycling":
      [1,3,4,5,19].includes(id)?"Running":[6,7,8,9,56].includes(id)?"Walking":"Workout";
    const seconds=num(s.duration_active_accum)||num(s.duration_total_accum)||w.minutes*60;
    const meters=num(s.distance_accum);
    const speed=num(s.speed_avg,3);
    return [{id:"wahoo-"+w.id, start:w.starts,name:w.name||s.name||sport,sport,
      minutes:Math.round(seconds/60), km:meters===null?null:meters/1000,
      speed:speed!==null?speed*3.6:meters && seconds?meters/seconds*3.6:null,
      kcal:num(s.calories_accum),bpm:num(s.heart_rate_avg),source:"Wahoo",
      metrics:{seconds:seconds||undefined,np:num(s.power_bike_np_last)??undefined,watts:num(s.power_avg)??undefined,
        tss:num(s.power_bike_tss_last,1)??undefined,cadence:num(s.cadence_avg)??undefined},
      targets:sport==="Workout"?[]:sport==="Walking"?["Legs"]:["Legs","Core"]}];
  });
  return {sessions,nextPage:page*result.per_page<result.total?page+1:undefined};
}
async function withings(reader:Reader):Promise<WeighIn|null>{
  type Group={date:number; measures:{type:number;value:number;unit:number}[]};
  const result=await reader.get<{status:number;body:{measuregrps:Group[]}}>("action=getmeas&category=1&meastypes=1,6,76");
  if(result.status!==0)throw Error("Scale sync failed");
  const groups=result.body.measuregrps.sort((a,b)=>b.date-a.date);
  for(const group of groups){
    const value=(type:number)=>{
      const m=group.measures.find(m=>m.type===type);
      return m?num(m.value*10**m.unit,2):null;
    };
    const weightKg=value(1);
    if(!weightKg||weightKg>400||weightKg<1)continue;
    return {measuredAt:new Date(group.date*1000).toISOString(),weightKg,bodyFatPercent:value(6),muscleMassKg:value(76)};
  }
  return null;
}

async function workoutCalendar(reader:Reader,query:URLSearchParams) {
  const start=Number(query.get("from")),end=Number(query.get("until"));
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<=start||end-start>367*86400000)
    return new Response(null,{status:400});
  const params=new URLSearchParams({start:new Date(start).toISOString(),end:new Date(end).toISOString(),limit:"25"});
  if(query.get("cursor"))params.set("nextToken",query.get("cursor")!);
  type Activity={start:string;end:string;sport_name?:string};
  const page=await reader.get<{records:Activity[];next_token?:string}>("activity/workout?"+params);
  const entries=page.records.flatMap(item=>{
    const minutes=Math.round((Date.parse(item.end)-Date.parse(item.start))/60000);
    return minutes>0?[{start:item.start,minutes,name:item.sport_name||"Workout"}]:[];
  });
  return Response.json({entries,cursor:page.next_token},{headers:noStore});
}

export async function GET(req:NextRequest) {
  const {data}=session(req);
  const a=client("whoop",data),b=client("wahoo",data);
  const scale=client("withings",data);
  const devices={whoop:a.status,wahoo:b.status,withings:scale.status};
  if(req.nextUrl.searchParams.has("status"))return Response.json(devices,{headers:noStore});
  if(req.nextUrl.searchParams.has("from")){
    if(!a.status.connected)return new Response(null,{status:401});
    try{return await workoutCalendar(a,req.nextUrl.searchParams);}
    catch{return new Response(null,{status:502});}
  }
  const now=new Date();
  const params=req.nextUrl.searchParams;
  const since=Number(params.get("since")??new Date().setHours(0,0,0,0));
  const until=Number(params.get("until")??since+86400000);
  const weekStart=Number(params.get("weekStart")??since-6*86400000);
  if(![since,until,weekStart].every(t=>Number.isSafeInteger(t)&&Math.abs(t)<8e15)||
    until-since<21*3600000||until-since>27*3600000||![6,13].some(n=>Math.abs(since-weekStart-n*86400000)<=3*3600000))
    return new Response(null,{status:400,headers:noStore});
  const demo=!a.status.connected && !b.status.connected && !scale.status.connected;
  const page=Number(req.nextUrl.searchParams.get("page")??1);
  if(!Number.isSafeInteger(page)||page<1)return new Response(null,{status:400});
  if(page>1){
    if(!b.status.connected)return new Response(null,{status:401});
    try {return Response.json(await wahoo(b,page),{headers:noStore})}
    catch {return new Response(null,{status:502})}
  }
  let payload:Snapshot;
  if(demo) {
    const samples=preview(now);
    payload={devices,demo,...samples,vitals:since<=+now && +now<until?samples.vitals:empty};
  }
  else {
    const [vitals,history,reading]=await Promise.all([
      a.status.connected ? whoop(a,since,until,weekStart).catch(()=>{a.status.error=true;return empty}) : empty,
      b.status.connected ? wahoo(b,1).catch(()=>{b.status.error=true;return {sessions:[]}}) : {sessions:[]},
      scale.status.connected ? withings(scale).catch(()=>{scale.status.error=true;return null}) : null,
    ]);
    payload={devices,demo,vitals,...history,scale:reading};
  }
  return Response.json(payload,{headers:noStore});
}
