"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Clock3, Plus } from "lucide-react";
import Commands, { menu, type Command } from "./Commands";
import Settings from "./Settings";
import { useGlassTick } from "./useGlassTick";
import { SampleBadge, Samples } from "./Samples";
import { loadPlan, personalPlan, planKey, readHistory } from "./finance/ledger";
import gsap from "gsap";
import Volcano from "./Volcano";
import { DayNavigation, dayName, WeekStrip } from "./DayNavigation";
import { useHealth } from "./health/useHealth";
import { useCalendar } from "./health/Connections";
import Ring from "./Ring";
import TaskList from "./TaskList";
import type { TaskFlight } from "./taskFlight";
import Week from "./Week";
import Health from "./health/Health";
import Finance from "./finance/Finance";
import { CurrencyProvider } from "./finance/Currency";
import { usePlanner } from "./usePlanner";
import { useCardMotion, useDock, usePageMotion, type View } from "./motion";
import Slot from "./Modules";
import Panels, { type Panel } from "./Panels";
import { clock, counted, dateKey, parseTask, recordId, weekDates, type Day, type Task } from "./model";
import { SessionEditor } from "./Recurring";
import { revise } from "./recurrence";
import "./dashboard.css";
import "./polish.css";
import "./themes.css";
import "./dialogs.css";
import { SyncIndicator } from "./sync/Cloud";
import { writeRecord } from "./sync/storage";
import UpdateCheck from "./UpdateCheck";

const blank: Task = { title: "", time: "", area: "Work", done: false };

function useEntrance(ready:boolean, paused:boolean) {
  const root = useRef<HTMLElement>(null);
  const animation = useRef<gsap.core.Timeline | null>(null);
  useLayoutEffect(() => {
    if (!ready) return;
    const el = root.current!;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: {
        duration: 1, ease: "power3.out", autoAlpha: 1, filter: "blur(0px)", y: 0,
        clearProps: "filter,transform,opacity,visibility",
      }});
      animation.current = tl;
      const start = { autoAlpha: 0, filter: "blur(12px)", y: 35 };
      tl.fromTo(".rail", { ...start, x: -32 }, { x: 0 }, .3)
        .fromTo(".nav-item", start, { stagger: .12 }, .3)
        .fromTo(".date, h1 span, .entry", start, { stagger: .09 }, .6)
        .fromTo(".hint-word", start, { stagger: .057, duration: .9 }, .85)
        .fromTo(".hero-item", start, { stagger: .25 }, .9)
        .fromTo(".lower-item", start, { stagger: .13, duration: .95 }, 1.62);
      const lines = el.querySelectorAll(".task-line");
      if (lines.length) tl.fromTo(Array.from(lines).slice(0,6), start, {stagger:.16}, 1.4);
    }, el);
    return () => ctx.revert();
  }, [ready]);
  useLayoutEffect(() => { if (paused) animation.current?.progress(1); }, [ready, paused]);
  return root;
}

export default function Home() {
  const {date,displayDate,browse,selected,selectDate,days,changeDay,prefs,configure,memoryOnly} = usePlanner();
  const [reduced, setReduced] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [slot, setSlot] = useState(0);
  const [editingId, setEditingId] = useState<string>();
  const [confirmSeries,setConfirmSeries]=useState(false);
  const [draftTime,setDraftTime]=useState("");
  const [options, setOptions] = useState(blank);
  const flight = useRef<TaskFlight | null>(null);
  const paused = reduced || prefs.paused;
  const nature = prefs.theme === "nature";
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = nature ? "nature" : "volcano";
    return () => { delete html.dataset.theme; };
  }, [nature]);
  const ready = !!date;
  const root = useEntrance(ready, paused);
  const { view, active, navigate } = usePageMotion(root, paused);
  const week = view === "Week";
  const body = view === "Body";
  const finance = view === "Finance";
  const [healthTab,setHealthTab] = useState("overview");
  const healthDate=body && healthTab!=="sleep"?date:displayDate;
  const health=useHealth(healthDate,body || (view==="Today" && prefs.slots.includes("Sleep")));
  const calendar=useCalendar();
  const [quick,setQuick]=useState<"Finance"|"Body"|null>(null);
  const [commands,setCommands]=useState(false);
  const [sampleError,setSampleError]=useState(false);
  const rail = useDock(active, ready, paused);
  const tick = useGlassTick(!!prefs.muted);
  useCardMotion(root,paused);

  useLayoutEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => setReduced(media.matches);
    motion();
    media.addEventListener("change", motion);
    return () => media.removeEventListener("change", motion);
  }, []);
  useEffect(() => { setPanel(null); }, [date]);
  function visit(next:View,tab="overview",restore=false) {
    if(next==="Week") selectDate(displayDate!);
    setQuick(null);
    if(!restore) {
      const hash=next==="Body" ? "#body"+(tab==="overview"?"":"/"+tab) : next==="Today" ? "" : "#"+next.toLowerCase();
      if(hash!==location.hash) history.pushState({ordo:next},"",location.pathname+hash);
    }
    if(next==="Body") setHealthTab(tab);
    navigate(next);
  }
  const restoreView=useRef<()=>void>(()=>{});
  useLayoutEffect(()=>{
    restoreView.current=()=>{
      const [,tab]=location.hash.split("/");
      setPanel(null);
      visit(location.hash==="#settings"?"Settings":location.hash==="#finance"?"Finance":location.hash.startsWith("#body")?"Body":location.hash==="#week"||history.state?.ordo==="Week"?"Week":"Today",
        ["sleep","workouts","settings","devices"].includes(tab)?tab:"overview",true);
    };
  });
  useLayoutEffect(()=>{
    if(!ready)return;
    const restore=()=>restoreView.current();
    if(location.hash.startsWith("#body") || ["#finance","#settings","#week"].includes(location.hash)) restore();
    window.addEventListener("popstate",restore);
    return ()=>window.removeEventListener("popstate",restore);
  },[ready]);

  if (!date || !selected || !displayDate || !healthDate) return <main ref={root} className="app relative isolate"><Volcano paused={paused}/></main>;
  const day = days[dateKey(displayDate)];
  const name=dayName(displayDate,date);
  const { tasks } = day;
  const taskDate = week ? selected : displayDate;
  const activeTasks = days[dateKey(taskDate)].tasks;
  const index = activeTasks.findIndex(task => task.id === editingId);
  const session=panel==="Edit task" && activeTasks[index]?.series ? activeTasks[index] : null;
  const change = (patch: Partial<Day>) => changeDay(displayDate, patch);
  function clearSamples(){
    try {
      const records={...readHistory(),...days};
      const plan=personalPlan(loadPlan(date!,records),records);
      writeRecord(planKey,plan);
      for(const [key,record] of Object.entries(days)){
        if(record.sampleWater){
          const [y,m,d]=key.split("-").map(Number);
          changeDay(new Date(y,m-1,d),{water:record.water.slice(record.sampleWater),sampleWater:0});
        }
      }
      configure({samplesCleared:true});
      setSampleError(false);
    }catch{setSampleError(true);}
  }
  function run(command:Command){
    setPanel(null);
    if(command==="Add task"){addTask();return;}
    if(command==="Add expense"){visit("Finance");setQuick("Finance");return;}
    if(command==="Log workout"){visit("Body","workouts");setQuick("Body");return;}
    visit(command);
  }
  function editTask(i: number,remove=false) { setConfirmSeries(remove);setEditingId(activeTasks[i].id); setPanel("Edit task"); }
  function addTask(time=""){setDraftTime(time);setPanel("Add task");}
  function widget(i:number) {
    return <Slot module={prefs.slots[i]} day={day} change={change} prefs={prefs}
      health={health} sleepDetails={()=>visit("Body","sleep")}
      paused={paused || view!=="Today"} customize={()=>{setSlot(i);setPanel("Choose module");}} navigate={setPanel}
      remove={()=>configure({slots:prefs.slots.map((value,j)=>j === i ? null : value)})}/>;
  }

  return <main ref={root} className={`app relative isolate ${ready ? "ready":""} ${paused ? "still":""}`}
    onPointerOver={e=>{
      if(e.pointerType!=="mouse")return;
      const card=(e.target as Element).closest(".task-line[data-session],.scheduled[data-session]");
      if(card && (!(e.relatedTarget instanceof Node)||!card.contains(e.relatedTarget)))tick(false);
    }}
    onClickCapture={e=>{if((e.target as Element).closest("dialog button, dialog summary, .glass-switch button, .muscle-chips span, [data-session] button"))tick(true)}}>
    <Volcano paused={paused} nature={nature}/>
    <UpdateCheck/>
    <CurrencyProvider currency={prefs.currency} select={currency=>configure({currency})}>
    <Samples.Provider value={prefs.samplesCleared?null:clearSamples}>
      <Commands run={run} paused={paused} active={commands} setActive={setCommands}/>
      <nav ref={rail} className="rail" aria-label="Main navigation">
        <span className="nav-pill" aria-hidden/>
        <div className="mark" aria-label="ORDO">
          <svg width="39" height="40" viewBox="0 0 44 42" aria-hidden fill="currentColor">
            <path d="M20.5 1 0 36h9L25 8.7zM28 14 15 36h9l4-7 4 7h9z"/>
          </svg>
        </div>
        {menu.map(({icon:Icon,name})=><button key={name} aria-label={name}
          className="nav-item" data-active={name === active} aria-current={name === view ? "page" : undefined}
          onPointerEnter={event=>{if(event.pointerType==="mouse")tick(false);}}
          onClick={()=>{tick(true);visit(name);}}>
          <span className="nav-face"><Icon size={23} strokeWidth={1.8}/>{name}</span>
          {name === "Settings" && <SyncIndicator/>}
        </button>)}
      </nav>
      <div className="board" inert={view !== "Today"} aria-hidden={view !== "Today"}>
        <header>
          <DayNavigation date={displayDate} today={date} select={browse}/>
          <h1>{name==="Today"?<><span>Good</span> <span>evening</span></>:<span>{name}</span>}</h1>
          <form className="entry flex items-center" onSubmit={e=>{
            e.preventDefault();
            const form = e.currentTarget;
            const raw = String(new FormData(form).get("task")).trim();
            if (!raw) return;
            const added = { ...parseTask(raw, options), id: recordId() };
            const input = form.elements.namedItem("task") as HTMLInputElement;
            if (!paused) {
              flight.current = { id: added.id, text: raw, source: input.getBoundingClientRect() };
              if (matchMedia("(pointer: coarse)").matches) input.blur();
            }
            change({tasks:[...tasks,added]});
            setOptions(blank);
            form.reset();
          }}>
            <div className="field relative grow min-w-0">
              <input name="task" aria-label="Type your day in one sentence..." placeholder=" " autoComplete="off" maxLength={100} required pattern=".*\S.*"/>
              <div aria-hidden className="hint">{'Type your day in one sentence...'.split(" ").map(word=>
                <span className="hint-word" key={word}>{word}</span>)}</div>
            </div>
            <button type="button" className="schedule" title="Set time and category" aria-label="Task options"
              onClick={()=>setPanel("Task options")}><Clock3 size={18}/>
              {(options.time || options.area !== "Work") && <span className="picked">{options.time ? clock(options.time) : options.area}</span>}
            </button>
            <button className="primary add"><Plus size={18} strokeWidth={2.4}/>Add</button>
          </form>
        </header>
        <div className="primary-row">
          <div className="hero-item task-cell">
            <section className="card task-card">
              <div className="task-head flex items-center justify-between">
                <h2>{name==="Today"?"Today’s Tasks":"Tasks"}</h2>
                <p aria-live="polite"><b>{tasks.filter(t=>t.done).length}</b> of {tasks.filter(counted).length} done</p>
              </div>
              <TaskList key={dateKey(displayDate)} tasks={tasks} flight={flight} paused={paused || view!=="Today"} onChange={tasks=>change({tasks})} onEdit={editTask}
                empty={<p className="flex h-full flex-col items-center justify-center text-zinc-400 text-sm gap-1 text-center"><span className="font-medium text-zinc-200">No tasks yet.</span> Type your day above to begin.</p>}/>
            </section>
          </div>
          <div className="hero-item ring-cell"><Ring tasks={tasks} paused={paused || view!=="Today"} ready={ready} today={name==="Today"}/></div>
          <div className="hero-item module-cell">
            <WeekStrip week={weekDates(displayDate)} date={displayDate} today={date} select={browse}
              days={days} open={()=>visit("Week")}/>
            <div className="feature-slot">{widget(0)}</div>
          </div>
        </div>
        <div className="lower-row">
          {[1,2,3,4].map(i=><div className="lower-item" key={i}>{widget(i)}</div>)}
        </div>
        {view==="Today"&&<SampleBadge/>}
      </div>
      {view==="Settings" && <Settings key={dateKey(date)} date={date} prefs={prefs} configure={configure} commands={()=>setCommands(true)}/>}
      {finance && <Finance key={String(prefs.samplesCleared)} date={date} paused={paused} dailyBudget={prefs.budget} days={days} changeDay={changeDay}
        quick={quick==="Finance"} consumed={()=>setQuick(null)}/>}
      {body && <Health date={healthDate} today={date} browse={browse} health={health} paused={paused} tab={healthTab} go={tab=>visit("Body",tab)}
        calendar={calendar} settings={()=>visit("Settings")}
        routine={{date,checks:days[dateKey(date)]?.trainingChecks,update:trainingChecks=>changeDay(date,{trainingChecks}),
          event:prefs.event,save:event=>configure({event})}}
        cleared={!!prefs.samplesCleared} quick={quick==="Body"} consumed={()=>setQuick(null)}
        closeSetup={()=>{
          setHealthTab("overview");history.replaceState(history.state,"",location.pathname+"#body");
        }}/>}
      {week && <Week date={date} selected={selected} days={days} selectDate={selectDate} paused={paused}
        addTask={addTask} editTask={editTask} onChange={(tasks,target=selected)=>changeDay(target,{tasks})}
        editSlot={(target,id,remove=false)=>{selectDate(target);setConfirmSeries(remove);setEditingId(id);setPanel("Edit task");}}/>}
      {memoryOnly && <p role="status" className="storage-warning">Storage is unavailable. Changes are temporary.</p>}
      {sampleError && <p role="alert" className="storage-warning">Could not remove examples. Check local storage.</p>}
      {session?<SessionEditor task={session} date={taskDate} confirmDelete={confirmSeries} close={()=>setPanel(null)} save={(task,scope)=>{
        if(scope==="once"){
          changeDay(taskDate,{tasks:activeTasks.map(t=>t.id===task.id?task:t)});
          return;
        }
        const series=task.series!;
        const exceptions={...days[dateKey(taskDate)].exceptions};
        if(exceptions[series]){
          exceptions[series]={done:task.done,skipped:task.skipped};
          changeDay(taskDate,{exceptions});
        }
        configure({schedule:revise(prefs.schedule,taskDate,task,scope==="delete")});
      }}/>:panel && (panel !== "Edit task" || index >= 0) && <Panels panel={panel} date={taskDate} day={day} prefs={prefs} change={change} configure={configure}
        paused={paused} slot={slot}
        task={panel === "Edit task" ? activeTasks[index] ?? blank : panel === "Add task" ? {...blank,time:draftTime} : options}
        onSave={task=>{
          if (panel === "Add task") changeDay(taskDate,{tasks:[...activeTasks,task]});
          else if (panel === "Edit task") changeDay(taskDate,{tasks:activeTasks.map((t,i)=>index===i?task:t)});
          else setOptions(task);
        }}
        onDelete={()=>changeDay(taskDate,{tasks:activeTasks.filter((_,i)=>index !== i)})}
        onClose={()=>setPanel(null)}/>}
    </Samples.Provider>
    </CurrencyProvider>
  </main>;
}
