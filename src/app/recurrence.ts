import { dateKey, type Day, type Preferences, type Task } from "./model";

const slots = [
  [1,"Mind","13:00"], [1,"Body","19:00"], [2,"Body","20:30"],
  [4,"Mind","13:00"], [4,"Body","20:30"], [6,"Mind","13:00"], [6,"Body","19:45"],
] as const;

export type Change = {from:number; time:string; durationMinutes:number; deleted?:boolean};
export type Exception = Partial<Pick<Task,"time"|"durationMinutes"|"done"|"skipped">>;
const stamp = (date:Date)=>date.getFullYear()*10000+(date.getMonth()+1)*100+date.getDate();

// Build only the requested dates. A series ID stays stable through time changes.
export function occurrences(date:Date, schedule:Preferences["schedule"], exceptions:Day["exceptions"]){
  const result:Task[]=[];
  for(const [weekday,area,start] of slots){
    if(weekday!==date.getDay())continue;
    const series=weekday+"-"+area;
    const rule=schedule?.[series]?.find(r=>r.from<=stamp(date));
    if(rule?.deleted)continue;
    const local=exceptions?.[series];
    result.push({series,id:"weekly-"+series+"-"+dateKey(date),area,
      title:area==="Mind"?"Russian Lesson":"Kickboxing",
      time:local?.time??rule?.time??start,durationMinutes:local?.durationMinutes??rule?.durationMinutes??60,
      done:!local?.skipped && !!local?.done,skipped:!!local?.skipped});
  }
  return result.sort((a,b)=>a.time.localeCompare(b.time));
}

export function revise(schedule:Preferences["schedule"],date:Date,task:Task,deleted=false){
  const series=task.series!;
  const from=stamp(date);
  const history=schedule?.[series]?.filter(r=>r.from<from)??[];
  return {...schedule,[series]:[{from,time:task.time,durationMinutes:task.durationMinutes??60,deleted},...history]};
}

// Store only differences. Completing a class must not freeze its start time.
export function exceptionsFor(date:Date, schedule:Preferences["schedule"], tasks:Task[]){
  const exceptions:Record<string,Exception>={};
  for(const base of occurrences(date,schedule,undefined)){
    const task=tasks.find(t=>t.series===base.series);
    if(!task)continue;
    const delta:Exception={};
    if(task.skipped)delta.skipped=true;
    else if(task.done)delta.done=true;
    if(task.time!==base.time)delta.time=task.time;
    if(task.durationMinutes!==base.durationMinutes)delta.durationMinutes=task.durationMinutes;
    if(Object.keys(delta).length)exceptions[base.series!]=delta;
  }
  return exceptions;
}
