import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { ScheduleCard, placeTasks } from "./ScheduleCard";
import { clock, counted, dateKey, offsetDate, recordId, toggleSkip, type Day, type Task } from "./model";
import { SessionActions } from "./Recurring";

const weekday=new Intl.DateTimeFormat("en-US",{weekday:"short"});
const label=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"short",day:"numeric"});
const timeLabel=new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit"});
const week=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

type CalendarProps={
  days:Record<string,Day>;
  selected:Date;
  select:(day:Date)=>void;
};

export function Month({days,selected,today,select}:CalendarProps & {today:string}){
  const first=new Date(selected.getFullYear(),selected.getMonth(),1,12);
  const length=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
  const leading=(first.getDay()+6)%7;
  const count=Math.ceil((leading+length)/7)*7;
  return <section className="calendar-glass month-view" aria-label="Monthly calendar">
    {week.map(day=><span className="month-name" key={day}>{day}</span>)}
    {Array.from({length:count},(_,i)=>{
      const d=offsetDate(first,i-leading);
      const key=dateKey(d);
      if(i<leading || i>=leading+length)return <span className="month-out" key={key}>{d.getDate()}</span>;
      const tasks=days[key]?.tasks.filter(counted)??[];
      const done=tasks.filter(t=>t.done).length;
      const name=label.format(d)+", "+done+" of "+tasks.length+" done";
      return <button className="month-date" key={key} onClick={()=>select(d)} title={name} aria-label={name}
        aria-pressed={key===dateKey(selected)} aria-current={key===today?"date":undefined}>
        <span>{d.getDate()}</span>
        {tasks.length>0 && <span className="month-dots" aria-hidden>
          {Array.from({length:Math.min(3,tasks.length)},(_,j)=><i key={j} data-lit={j<done}/>)}
        </span>}
      </button>;
    })}
  </section>;
}

type HourProps=CalendarProps & {
  dates:Date[]; paused:boolean;
  change:(tasks:Task[],day:Date)=>void;
  add:(day:Date,time:string)=>void;
  edit:(day:Date,id:string,remove?:boolean)=>void;
};


function useMinute(){
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{
    let timer:number;
    function refresh(){
      clearTimeout(timer);
      const current=new Date();
      setNow(current);
      timer=window.setTimeout(refresh,60000-current.getTime()%60000);
    }
    refresh();
    document.addEventListener("visibilitychange",refresh);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",refresh)};
  },[]);
  return now;
}

export function Hours({dates,days,selected,select,paused,add,edit,change}:HourProps){
  const now=useMinute();
  const today=dateKey(now);
  const grid=useRef<HTMLDivElement>(null);
  const monday=dateKey(dates[0]);
  const selectedKey=dateKey(selected);
  const drag=useRef<{key:string;id:string;series?:string}|null>(null);
  const [hover,setHover]=useState("");
  const times=new Set(["",...Array.from({length:17},(_,i)=>String(i+7).padStart(2,"0"))]);
  const liveHour=String(now.getHours()).padStart(2,"0");
  const currentWeek=dates.some(d=>dateKey(d)===today);
  // A continuous scale lets early appointments span multiple hours.
  const columns=dates.map(d=>{
    const tasks=days[dateKey(d)].tasks;
    const slots=new Map<string,Task[]>();
    for(const task of tasks){
      const hour=task.time.slice(0,2);
      times.add(hour);
      if(!slots.has(hour))slots.set(hour,[]);
      slots.get(hour)!.push(task);
    }
    return {d,key:dateKey(d),tasks,slots,layout:placeTasks(tasks)};
  });
  const earliest=Math.min(...Array.from(times).filter(Boolean).map(Number));
  for(let h=earliest;h<7;h++)times.add(String(h).padStart(2,"0"));
  if(currentWeek)times.add(liveHour);
  useLayoutEffect(()=>{
    const root=grid.current!;
    const active=root.querySelector<HTMLElement>(".hour-head [aria-pressed=true]");
    if(!active)return;
    const center=()=>{
      const axis=root.querySelector<HTMLElement>(".hour-axis")!.offsetWidth;
      root.scrollLeft=active.offsetLeft-(root.clientWidth+axis-active.offsetWidth)/2;
    };
    center();
    const resize=new ResizeObserver(center);
    resize.observe(root);
    return ()=>resize.disconnect();
  },[monday,selectedKey]);

  function move(day:Date,time:string){
    const source=drag.current;
    drag.current=null;
    setHover("");
    if(!source)return;
    const from=columns.find(col=>col.key===source.key);
    const task=from?.tasks.find(t=>t.id===source.id);
    if(!from || !task)return;
    if(task.series && (!time||source.key!==dateKey(day)))return;
    const moved={...task,time};
    if(source.key===dateKey(day)){
      change(from.tasks.map(t=>t===task?moved:t),day);
    }else{
      const other=days[dateKey(day)].tasks;
      // Legacy records can have identical day-local IDs on different dates.
      if(other.some(t=>t.id===moved.id))moved.id=recordId();
      change([...other,moved],day);
      change(from.tasks.filter(t=>t!==task),from.d);
    }
  }
  return <div className="calendar-glass hour-scroll" role="region" aria-label="Hourly schedule" tabIndex={0} ref={grid}>
    <div className="hour-table">
      <div className="hour-head">
        <button className="hour-axis now-clock" disabled={!currentWeek} aria-label="Show current time" title="Show current time"
          onClick={()=>grid.current?.querySelector(".live-line")?.scrollIntoView({block:"center",inline:"center",behavior:paused?"instant":"smooth"})}>
          {timeLabel.format(now)}
        </button>
        {columns.map(({d,key})=><button key={key} aria-pressed={selectedKey===key}
          aria-current={key===today?"date":undefined} onClick={()=>select(d)}>
          {weekday.format(d)} <b>{d.getDate()}</b>
        </button>)}
      </div>
      {Array.from(times).sort().map(hour=>{
        const time=hour?hour+":00":"";
        const title=clock(time).replace(":00","");
        return <div key={hour} className="hour-row" data-timed={!!hour}>
          <div className="hour-axis">{title}</div>
          {columns.map(({d,key,tasks,slots,layout})=>{
            const id=key+"/"+hour;
            const entries=slots.get(hour)??[];
            const live=key===today && hour===liveHour;
            return <div key={key} className="hour-slot" data-today={key===today} data-over={hover===id}
              onDragOver={e=>{if(drag.current && (!drag.current.series || (time&&key===drag.current.key))){e.preventDefault();e.dataTransfer.dropEffect="move";setHover(id);}}}
              onDrop={e=>{e.preventDefault();move(d,time);}}>
              {entries.sort((a,b)=>a.time.localeCompare(b.time)).map(task=>
                <ScheduleCard key={task.id} task={task} paused={paused} placement={layout.get(task)}
                  save={durationMinutes=>change(tasks.map(t=>t===task?{...t,durationMinutes}:t),d)}
                  edit={()=>edit(d,task.id!)}
                  onDragStart={e=>{
                    drag.current={key,id:task.id!,series:task.series};
                    e.dataTransfer.setData("text/plain",task.id!);
                    e.dataTransfer.effectAllowed="move";
                  }} onDragEnd={()=>{drag.current=null;setHover("");}}>
                  {task.series&&<SessionActions task={task} remove={()=>edit(d,task.id!,true)}
                    change={()=>change(tasks.map(t=>t===task?toggleSkip(t):t),d)}/>}
                  <button className="slot-check" disabled={task.skipped} aria-pressed={task.done} aria-label={"Complete "+task.title}
                    onClick={()=>change(tasks.map(t=>t===task?{...t,done:!t.done}:t),d)}>
                    {task.done && <Check size={13} strokeWidth={3}/>}
                  </button>
                </ScheduleCard>)}
              <button className="slot-add" aria-label={"Add task for "+label.format(d)+" · "+title}
                onClick={()=>add(d,time)}><Plus size={15}/></button>
              {live && <span className="live-line" title={timeLabel.format(now)} style={{top:now.getMinutes()/60*100+"%"}}/>}
            </div>;
          })}
        </div>;
      })}
    </div>
  </div>;
}
