import { useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, ChartNoAxesCombined, Check, ChevronLeft, ChevronRight, Clock3, ListChecks, Plus } from "lucide-react";
import gsap from "gsap";
import WorkoutTime from "./WorkoutTime";
import { WorkoutPreview } from "./Anatomy";
import TaskList from "./TaskList";
import { counted, dateKey, offsetDate, progress, weekDates, type Day, type Task } from "./model";
import { SessionLabel } from "./Recurring";
import "./week.css";
import { SampleBadge } from "./Samples";
import { Hours, Month } from "./Calendar";
import "./calendar.css";

const views=[["List",ListChecks],["Hours",Clock3],["Month",CalendarDays]] as const;
type Mode=typeof views[number][0];

const range = new Intl.DateTimeFormat("en-US", {month:"short", day:"numeric", year:"numeric"});
const longDay = new Intl.DateTimeFormat("en-US", {weekday:"long", month:"short", day:"numeric"});
const shortDay = new Intl.DateTimeFormat("en-US", {weekday:"short"});
const presets = [
  { name:"Push", detail:"Chest & triceps" },
  { name:"Pull", detail:"Back & biceps" },
  { name:"Legs", detail:"Lower body" },
  { name:"Cardio", detail:"Wahoo Ride" },
] as const;

function useWeekMotion(key: string, monday:string, score: number, paused: boolean, mode:Mode) {
  const root = useRef<HTMLDivElement>(null);
  const previous = useRef(key);
  const first = useRef(true);
  const lastMode=useRef(mode);
  useLayoutEffect(()=>{
    if(paused||mode!=="Hours")return;
    const cards=root.current!.querySelectorAll(".scheduled[data-session]");
    if(!cards.length)return;
    const ctx=gsap.context(()=>{
      gsap.from(cards,{opacity:0,y:9,delay:.16,duration:.38,stagger:.055,ease:"power3.out",clearProps:"transform,opacity"});
    },root);
    return ()=>ctx.revert();
  },[mode,monday,paused]);
  useLayoutEffect(()=>{
    const changed=lastMode.current!==mode;
    lastMode.current=mode;
    if(!changed || paused)return;
    const ctx=gsap.context(()=>{
      const tl=gsap.timeline({defaults:{ease:"power3.out",duration:.5,clearProps:"transform,opacity"}});
      const items=mode==="Hours"?".hour-row":mode==="Month"?".month-date":".day-slot";
      tl.from(items,{opacity:0,y:14,stagger:{amount:.31}});
      if(mode!=="Hours")tl.from(".week-panel",{opacity:0,y:18,stagger:.08},.15);
      if(mode==="List")tl.from(".week-summary",{opacity:0,y:10},0);
    },root);
    return ()=>ctx.revert();
  },[mode,paused]);
  useLayoutEffect(()=>{
    if(paused)return;
    const ctx=gsap.context(()=>{
      gsap.from(".week-pixels button",{scale:0,opacity:0,delay:first.current ? .46 : 0,
        stagger:{amount:.5,from:"start"},duration:.42,ease:"back.out(1.7)",clearProps:"transform,opacity"});
    },root);
    return ()=>ctx.revert();
  },[monday,paused]);
  useLayoutEffect(() => {
    const controls = root.current!.querySelector<HTMLElement>(".week-controls")!;
    if (paused) return;
    let press: Animation | undefined;
    function bounce(event: MouseEvent) {
      const button = (event.target as Element).closest("button");
      if (!button) return;
      // Keep the tap spring independent of the CSS hover scale.
      press?.cancel();
      press = button.animate(
        [ .91, 1.045, .99, 1 ].map(scale=>({transform:"scale("+scale+")", easing:"ease-out"})),
        {duration:390}
      );
    }
    controls.addEventListener("click",bounce);
    return () => { controls.removeEventListener("click",bounce); press?.cancel(); };
  }, [paused]);
  useLayoutEffect(() => {
    const fill = root.current!.querySelector(".consistency-track > div");
    const scaleX = score / 100;
    if (first.current || paused) {
      first.current = false;
      gsap.set(fill,{scaleX});
      return;
    }
    const tween = gsap.to(fill, {
      scaleX, duration:.85, ease:score < 6 || score > 94 ? "power3.out" : "back.out(1.18)",
    });
    return () => { tween.kill(); };
  }, [paused, score]);

  useLayoutEffect(() => {
    const strip = root.current!.querySelector<HTMLElement>(".week-strip");
    const selected = strip?.querySelector<HTMLElement>("[data-selected=true]")?.parentElement;
    const changed = previous.current !== key;
    previous.current = key;
    function center(smooth: boolean) {
      if (!strip || !selected || strip.scrollWidth <= strip.clientWidth) return;
      strip.scrollTo({ left:selected.offsetLeft + (selected.offsetWidth-strip.clientWidth)/2,
        behavior:smooth ? "smooth" : "instant" });
    }
    center(!paused && changed);
    const resize = () => center(false);
    window.addEventListener("resize",resize);
    const ctx = gsap.context(() => {
      if (paused || !changed || mode==="Hours") return;
      const rows = root.current!.querySelectorAll(".agenda .task-line,.agenda .empty-agenda");
      gsap.timeline({defaults:{ease:"power3.out",clearProps:"transform,opacity"}})
        .from(".agenda .task-head > div",{opacity:0,x:-8,duration:.32})
        .from(Array.from(rows).slice(0,8),{opacity:0,x:18,stagger:.065,duration:.46},.05);
    },root);
    return () => { window.removeEventListener("resize",resize); ctx.revert(); };
  }, [key,paused,mode]);
  return root;
}

type Props = {
  date: Date; selected: Date; days: Record<string, Day>; paused: boolean;
  selectDate: (date: Date,month?:boolean) => void; addTask: (time?:string) => void;
  editTask: (index: number,remove?:boolean) => void; onChange: (tasks: Task[],target?:Date) => void;
  editSlot:(target:Date,id:string,remove?:boolean)=>void;
};

export default function Week({date, selected, days, paused, selectDate, addTask, editTask, onChange, editSlot}: Props) {
  const [mode,setMode]=useState<Mode>("List");
  const month=mode==="Month";
  function shift(direction:number){
    selectDate(month?new Date(selected.getFullYear(),selected.getMonth()+direction,1,12):offsetDate(selected,direction*7),month);
  }
  const [workoutTime, setWorkoutTime] = useState("18:00");
  const dates = weekDates(selected);
  const key = dateKey(selected);
  const today = dateKey(date);
  const tasks = days[key].tasks;
  const all = dates.flatMap(d => days[dateKey(d)].tasks).filter(counted);
  const score = progress(all);
  const percent = Math.round(score);
  const root = useWeekMotion(key,dateKey(dates[0]),score,paused,mode);
  const done = all.filter(t=>t.done).length;
  const monday = weekDates(date)[0];
  const start = dates[0].getTime();
  const heading = start === monday.getTime() ? "This week"
    : start === offsetDate(monday,7).getTime() ? "Next week"
    : start === offsetDate(monday,-7).getTime() ? "Last week" : "Week planner";

  return <div className="week-view" ref={root} data-mode={mode}>
    <div className="week-top">
      <header className="week-heading">
        <div className="date flex items-center gap-2" aria-live="polite">
          <CalendarDays size={16}/>{month?selected.getFullYear():range.formatRange(dates[0], dates[6])}<SampleBadge/>
        </div>
        <h1>{month?selected.toLocaleDateString("en-US",{month:"long"}):heading}</h1>
        <div className="week-controls">
          <button aria-label={month?"Previous month":"Previous week"} onClick={()=>shift(-1)}><ChevronLeft size={18}/></button>
          <button aria-label="Jump to today" onClick={()=>selectDate(date,month)}>Today</button>
          <button aria-label={month?"Next month":"Next week"} onClick={()=>shift(1)}><ChevronRight size={18}/></button>
        </div>
      </header>
      <div className="week-tools">
        <div className="mode-switch" role="group" aria-label="Calendar view">
          {views.map(([name,Icon])=><button key={name} aria-pressed={mode===name} onClick={()=>{
            if(name==="Month")selectDate(selected,true);
            setMode(name);
          }}><Icon size={16}/>{name}</button>)}
        </div>
      <section className="week-summary" hidden={mode!=="List"} aria-labelledby="consistency">
        <div className="summary-heading">
          <h2 id="consistency"><ChartNoAxesCombined size={21}/>Weekly Consistency</h2>
          <strong>{percent}<small>%</small></strong>
        </div>
        <div className="week-pixels" aria-label="Daily completion">
          {dates.map((d,i)=>{
            const list=days[dateKey(d)].tasks.filter(counted);
            const n=list.filter(t=>t.done).length;
            const label=longDay.format(d)+" · "+n+" of "+list.length+" done";
            return <button key={i} aria-label={label} title={label} aria-pressed={key===dateKey(d)}
              data-complete={n>0&&n===list.length} onClick={()=>selectDate(d)} style={{animationDelay:-i*.45+"s"}}>
              {shortDay.format(d)[0]}
            </button>;
          })}
        </div>
        <div className="consistency-track" role="progressbar" aria-labelledby="consistency" aria-valuenow={percent}>
          <div/>
        </div>
        <p aria-live="polite"><b>{done}</b> of {all.length} {all.length === 1 ? "task" : "tasks"} completed</p>
      </section>
      </div>
    </div>

    {mode==="Hours" && <Hours dates={dates} days={days} selected={selected} paused={paused}
      select={selectDate} change={onChange} edit={editSlot} add={(day,time)=>{selectDate(day);addTask(time);}}/>}
    {month && <Month selected={selected} today={today} days={days} select={selectDate}/>}
    {mode==="List" && <div className="week-strip" role="group" aria-label="Days of the week">
      {dates.map((d,i)=>{
        const dayKey = dateKey(d);
        const entries = days[dayKey].tasks;
        const count = entries.filter(t=>t.done).length;
        const label = longDay.format(d);
        const total=entries.filter(counted).length;
        const finished = total > 0 && count === total;
        const preview = entries.slice(0,3);
        const more = entries.length - preview.length;
        return <div className="day-slot" key={i}>
        <div className="week-day" data-today={dayKey===today} data-selected={key===dayKey} data-finished={finished}>
          <button className="day-select" aria-current={dayKey === today ? "date" : undefined}
            aria-label={`${label}, ${count} of ${total} done`} aria-pressed={key===dayKey}
            aria-describedby={"preview-"+dayKey}
            onClick={()=>selectDate(d)}>
            <span className="day-name">{shortDay.format(d)}</span>
            <span className="day-number">
              <strong>{d.getDate()}</strong>
              {finished && <span className="day-completed"><Check size={13} strokeWidth={3}/>Completed</span>}
            </span>
            <span className="day-preview" id={"preview-"+dayKey}>
              {preview.map((task,j)=><span className="preview-task" data-session={task.series?task.area:undefined} data-skipped={task.skipped} data-done={task.done} key={j} title={task.title}>
                {task.done ? <Check size={12} strokeWidth={3}/> : task.series?<SessionLabel task={task}/>:<i/>}
                <span dir="auto">{task.title}</span>
              </span>)}
              {!entries.length && <span className="day-empty">No tasks</span>}
              {more>0 && <span className="day-more">+{more} more</span>}
            </span>
            <span className="day-meter" aria-hidden><span style={{transform:`scaleX(${progress(entries)/100})`}}/></span>
          </button>
          <button className="day-plus" title={"Add task for "+label} aria-label={"Add task for "+label}
            onClick={()=>{ selectDate(d); addTask(); }}><Plus size={16}/></button>
        </div></div>;
      })}
    </div>}

    {mode!=="Hours" && <div className="week-plan">
      <div className="week-panel">
        <section className="card task-card agenda" aria-labelledby="agenda-title">
          <div className="task-head flex items-center justify-between">
            <div>
              <h2 id="agenda-title" aria-live="polite">{longDay.format(selected)}</h2>
              <p><b>{tasks.filter(t=>t.done).length}</b> of {tasks.filter(counted).length} done</p>
            </div>
            <button className="primary" onClick={()=>addTask()}><Plus size={17} strokeWidth={2.4}/>Add task</button>
          </div>
          <TaskList key={key} tasks={tasks} paused={paused} onChange={onChange} onEdit={editTask}
            empty={<div className="empty-agenda">
              <ListChecks size={29} strokeWidth={1.6}/>
              <p>No tasks planned</p>
              <span>{month?"Add a task for this day.":"Add a task or choose a workout."}</span>
            </div>}/>
        </section>
      </div>
      {!month && <div className="week-panel">
        <section className="card quick-workouts" aria-labelledby="workouts-title">
          <div className="preset-heading">
            <h2 id="workouts-title">Quick workouts</h2>
            <WorkoutTime time={workoutTime} onChange={setWorkoutTime}/>
          </div>
          <div className="preset-grid">
            {presets.map(({name,detail})=>{
              const title = name === "Cardio" ? "Cardio / Wahoo Ride" : name;
              return <button key={name} className="workout-preset" aria-label={"Add "+title}
                title={"Add "+title+" to "+longDay.format(selected)}
                onClick={()=>onChange([...tasks, {title, time:workoutTime, area:"Body", done:false,workout:true}])}>
                <WorkoutPreview name={name}/>
                <span>{name}</span>
                <small>{detail}</small>
                <Plus size={17} strokeWidth={2.25}/>
              </button>;
            })}
          </div>
        </section>
      </div>}
    </div>}
  </div>;
}
