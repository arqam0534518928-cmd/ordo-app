import { useEffect, useMemo, useState } from "react";
import { YearGrid } from "../finance/Grids";
import { dateKey, storedDay } from "../model";
import { watchRecords } from "../sync/storage";
import type { Session } from "./data";

type Entry=Pick<Session,"start"|"name"|"minutes">;
type Props={date:Date;sessions:Session[];whoop:boolean;revision:number;older?:()=>void;loading:boolean};

function completedWorkouts(year:number){
  const tasks=new Map<string,string[]>();
  try{
    for(const key of Object.keys(localStorage)){
      if(!key.startsWith("ordo:day:"+year+"-"))continue;
      const day=key.slice(9);
      const names=storedDay(day)?.tasks.filter(t=>t.done&&t.workout&&t.area==="Body").map(t=>t.title+" · Week");
      if(names?.length)tasks.set(day,names);
    }
  }catch{ /* Manual and synced workouts can still be displayed. */ }
  return tasks;
}

export default function WorkoutYear({date,sessions,whoop,revision,older,loading}:Props){
  const [year,setYear]=useState(date.getFullYear());
  const [entries,setEntries]=useState<Entry[]>([]);
  const [error,setError]=useState(false);
  const [updates,setUpdates]=useState(0);
  useEffect(()=>watchRecords(key=>{
    if(key.startsWith("ordo:day:"))setUpdates(n=>n+1);
  }),[]);
  const tasks=useMemo(()=>completedWorkouts(year),[year,revision,updates]);
  useEffect(()=>{
    setEntries([]);setError(false);
    if(!whoop)return;
    const controller=new AbortController();
    async function sync(){
      const params=new URLSearchParams({from:String(+new Date(year,0,1)),until:String(+new Date(year+1,0,1))});
      const seen=new Set<string>();
      const workouts:Entry[]=[];
      while(!controller.signal.aborted){
        const res=await fetch("/api/sync/health?"+params,{signal:controller.signal,cache:"no-store"});
        if(!res.ok)throw Error();
        const page:{entries:Entry[];cursor?:string}=await res.json();
        workouts.push(...page.entries);
        if(!page.cursor)break;
        if(seen.has(page.cursor)||seen.size>=99)throw Error();
        seen.add(page.cursor);params.set("cursor",page.cursor);
      }
      if(!controller.signal.aborted)setEntries(workouts);
    }
    sync().catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>controller.abort();
  },[year,whoop,revision]);
  const days=new Map<string,{minutes:number;details:string[]}>();
  function add(item:Entry,source:string){
    const key=dateKey(new Date(item.start));
    const day=days.get(key)??{minutes:0,details:[]};
    day.minutes+=item.minutes;
    day.details.push(item.name+" · "+item.minutes+" min · "+source);
    days.set(key,day);
  }
  for(const s of sessions)add(s,s.km?s.km.toFixed(1)+" km · "+s.source:s.source);
  for(const w of entries)add(w,"WHOOP");
  return <div className="workout-year" data-h-in>
    <YearGrid today={date} title="Workout consistency" unit="of training" yearChanged={setYear} describe={d=>{
      const key=dateKey(d),day=days.get(key);
      const details=[...day?.details??[],...tasks.get(key)??[]];
      return {detail:details.join(" / ")||"No workout logged",count:!!details.length,
        intensity:details.length?Math.min(4,2+Math.floor((day?.minutes??0)/25)):0};
    }}/>
    {older&&<button className="h-action" disabled={loading} onClick={older}>Load older Wahoo workouts</button>}
    {error&&<p role="alert">WHOOP workout history unavailable. Use Sync to retry.</p>}
  </div>;
}
