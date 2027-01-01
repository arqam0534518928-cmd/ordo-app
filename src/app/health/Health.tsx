import { useEffect,useLayoutEffect,useRef,useState } from "react";
import { CalendarDays, Dumbbell, LayoutGrid, Moon, RefreshCw, Cable } from "lucide-react";
import gsap from "gsap";
import { read, preferenceKey, dateKey, type Preferences } from "../model";
import BodyCard from "../BodyCard";
import { DayNavigation, dayName } from "../DayNavigation";
import type { useHealth } from "./useHealth";
import { watchRecords, writeRecord } from "../sync/storage";
import { SampleBadge } from "../Samples";
import { revealYear } from "../motion";
import { Details } from "../finance/Grids";
import WorkoutYear from "./WorkoutYear";
import { example,measurement,readingsKey,validReading,type BodyReading } from "../measurements";
import { empty,type Snapshot,type Provider,type Session } from "./data";
import { Metrics,Sleep } from "./Metrics";
import { Distribution,History,lastWeek,LogForm,TrainingChart } from "./Training";
import { Devices,Modal,ScaleForm,Setup } from "./Devices";
import { Readiness } from "./Readiness";
import { LastWorkout, Routine, type RoutineProps } from "./RouteCard";
import { Connections, type useCalendar } from "./Connections";
import "./health.css";
import "./analysis.css";
import "./athlete.css";

const tabs=[
  ["overview","Overview",LayoutGrid],["workouts","Workouts & Training",Dumbbell],["sleep","Sleep & Recovery",Moon],
  ["devices","Devices",Cable],
] as const;
const workoutKey="ordo:training:v1";
const dateLabel=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric"});
type Dialog=Provider|"fitdays"|"log";
type Props={date:Date;today:Date;browse:(date:Date)=>void;health:ReturnType<typeof useHealth>;
  routine:RoutineProps;calendar:ReturnType<typeof useCalendar>;settings:()=>void;
  paused:boolean;tab:string;go:(tab:string)=>void;closeSetup:()=>void;
  cleared:boolean;quick:boolean;consumed:()=>void};

function useMotion(paused:boolean,active:string) {
  const root=useRef<HTMLDivElement>(null);
  const last=useRef("");
  useLayoutEffect(()=>{
    const first=!last.current;
    last.current=active;
    if(paused)return;
    const ctx=gsap.context(()=>{
      const tl=gsap.timeline({defaults:{duration:.85,ease:"power3.out",autoAlpha:0,y:26,clearProps:"opacity,visibility,transform"}});
      if(first)tl.from(".h-heading > *",{stagger:.085});
      tl.from("[data-h-in]",{stagger:.105},first ? .28 : 0);
      if(active==="overview"){
        tl.from(".ath-ring svg",{scale:.75,rotation:-75,duration:1.05,y:0},.36)
          .from(".ath-bars i",{scaleY:0,transformOrigin:"bottom",y:0,duration:.5,stagger:.038,ease:"back.out(1.7)"},.57);
      }
      const dials=root.current!.querySelectorAll(".h-gauge svg");
      if(dials.length)tl.from(dials,{rotation:-95,scale:.7,y:0,stagger:.2,duration:1.15},first ? .35 : .13);
      const grid=root.current!.querySelector<HTMLElement>(".workout-year");
      if(!grid)return;
      // The year now sits below several panels. Build its canvas only as it
      // approaches the viewport, instead of competing with the readiness dial.
      if(grid.getBoundingClientRect().top<innerHeight)return revealYear(tl,grid,first?1.02:.52);
      let reveal:gsap.core.Timeline|undefined;
      let reset:(()=>void)|undefined;
      const observer=new IntersectionObserver(entries=>{
        if(!entries[0]?.isIntersecting||!grid.isConnected)return;
        observer.disconnect();
        reveal=gsap.timeline();
        reset=revealYear(reveal,grid,0);
      },{rootMargin:"160px 0px"});
      observer.observe(grid);
      return ()=>{observer.disconnect();reveal?.kill();reset?.()};
    },root);
    return ()=>ctx.revert();
  },[paused,active]);
  return root;
}

export default function Health({date,today,browse,health,paused,tab,go,closeSetup,cleared,quick,consumed,routine,calendar,settings}:Props){
  const active=tab==="settings"?"overview":tab;
  const root=useMotion(paused,active);
  const {snapshot,revision,busy,failed}=health;
  const [readingVersion,setReadingVersion]=useState(0);
  const [loadingOlder,setLoadingOlder]=useState(false);
  const [notice,setNotice]=useState("");
  const [dialog,setDialog]=useState<Dialog|null>(null);
  function loadManual(){
    const rows=read<Session[]>(workoutKey);
    return Array.isArray(rows)?rows.filter(s=>s?.source==="Manual" && Array.isArray(s.targets) && Number.isFinite(s.minutes)):[];
  }
  function loadReading(){
    const rows=read<BodyReading[]>(readingsKey);
    return Array.isArray(rows)?rows.find(r=>validReading(r)&&r.source!=="example")??null:null;
  }
  const [manual,setManual]=useState<Session[]>(loadManual);
  const [reading,setReading]=useState<BodyReading|null>(loadReading);
  useEffect(()=>watchRecords(key=>{
    if(key===workoutKey)setManual(loadManual());
    if(key===readingsKey)setReading(loadReading());
  }),[]);
  const [temporary,setTemporary]=useState(false);
  const modal=tab==="settings"?"whoop":dialog;
  const close=()=>{setDialog(null);if(tab==="settings")closeSetup()};
  const refresh=()=>{setNotice("");health.refresh();if(active==="devices")void calendar.sync()};
  useEffect(()=>{if(quick){setDialog("log");consumed();}},[quick,consumed]);
  useEffect(()=>{
    const url=new URL(location.href);
    const result=url.searchParams.get("health");
    if(!result)return;
    const [id,state]=result.split("-");
    if(id!=="whoop"&&id!=="wahoo"&&id!=="withings")return;
    if(state==="setup"&&id!=="withings")setDialog(id);
    else setNotice((id==="whoop"?"WHOOP":id==="withings"?"Withings":"Wahoo")+(state==="connected"?" connected.":state==="cancelled"?" connection cancelled.":" authorization failed. Check credentials and redirect URL."));
    url.searchParams.delete("health");
    history.replaceState(history.state,"",url);
  },[]);
  useEffect(()=>{
    const scale=snapshot?.scale;
    if(!scale || (reading?.measuredAt && Date.parse(reading.measuredAt)>=Date.parse(scale.measuredAt)))return;
    const height=read<Preferences>(preferenceKey)?.scaleHeight??reading?.heightCm;
    if(!height){setNotice("Add your height in Settings, then sync again.");return;}
    const item:BodyReading={...measurement(height,scale.weightKg,scale.measuredAt),...scale,source:"withings",profile:reading?.profile};
    if(!validReading(item))return;
    const previous=read<BodyReading[]>(readingsKey);
    persist(readingsKey,[item,...Array.isArray(previous)?previous:[]]);
    setReading(item);setReadingVersion(v=>v+1);
  },[snapshot,reading]);
  function persist(key:string,records:unknown[]){
    try{writeRecord(key,records)}
    catch{setTemporary(true)}
  }
  function log(records:Session[]){
    persist(workoutKey,records);
    setManual(records);
  }
  async function older(){
    if(!snapshot?.nextPage||loadingOlder)return;
    setLoadingOlder(true);
    try{
      const response=await fetch("/api/sync/health?page="+snapshot.nextPage,{cache:"no-store"});
      if(!response.ok)throw Error();
      const page:Pick<Snapshot,"sessions"|"nextPage">=await response.json();
      health.append(page);
    }catch{setNotice("Could not fetch older workouts. Retry or reconnect Wahoo.")}
    finally{setLoadingOlder(false)}
  }
  const devices=snapshot?.devices;
  const demo=!!snapshot?.demo&&!cleared&&dateKey(date)===dateKey(today);
  const v=snapshot?.demo&&!demo?empty:snapshot?.vitals??empty;
  const recorded=[...manual,...(snapshot?.sessions??[]).filter(s=>s.source!=="Demo"||(!cleared&&!manual.length))];
  // Prefer the Wahoo recording (GPS and power) when two devices cover one session.
  const extra=(v.activities??[]).filter(w=>!recorded.some(s=>
    Math.abs(Date.parse(s.start)-Date.parse(w.start))<5*60000&&Math.abs(s.minutes-w.minutes)<Math.max(6,w.minutes*.2)));
  const sessions=[...recorded,...extra].sort((a,b)=>Date.parse(b.start)-Date.parse(a.start));
  const days=lastWeek(date,sessions);
  const composition=reading??(demo?{...example,muscleMassKg:36.8}:null);
  const errors=[devices?.whoop.error?"WHOOP":"",devices?.wahoo.error?"Wahoo":"",devices?.withings?.error?"Withings":""].filter(Boolean);
  const title=tabs.find(t=>t[0]===active)?.[1];
  return <div className="health-view" ref={root}>
    <header className="h-heading">
      {active==="sleep"?<DayNavigation date={date} today={today} select={browse}/>:
        <div className="date flex items-center gap-2"><CalendarDays size={16}/><time>{dateLabel.format(date)}</time></div>}
      <div className="h-row h-title">
        <h1>{active==="overview"?"Body":active==="devices"?"Connected apps":title}</h1>
        <div className="h-tools">
          <SampleBadge/>
          <button onClick={refresh} disabled={busy||calendar.busy} aria-label={active==="devices"?"Sync All":"Sync health"} title="Sync health" className="h-sync">
            <RefreshCw size={16}/>{busy||calendar.busy?"Syncing":active==="devices"?"Sync All":"Sync"}
          </button>
        </div>
      </div>
      <nav aria-label="Body sections" className="h-tabs">{tabs.map(([key,label,Icon])=>
        <button key={key} aria-current={active===key?"page":undefined} onClick={()=>go(key)}>
          <Icon size={17}/>{label}
        </button>)}</nav>
    </header>
    {notice&&<p className="h-status" role="status">{notice}</p>}
    {failed&&<p className="h-status" role="alert">Sync unavailable. Check your connection and retry.</p>}
    {temporary&&<p className="h-status">Storage unavailable. These changes are temporary.</p>}
    {!!errors.length&&<p role="alert" className="h-status">{errors.join(" and ")} sync incomplete. Retry or reconnect in device settings.</p>}
    {!demo&&active==="sleep"&&!v.wake&&!busy&&!failed&&<p className="h-status">{devices?.whoop.connected?"No WHOOP sleep recorded for this date.":"Connect WHOOP in Overview to sync sleep and recovery."}</p>}
    <div className="h-content" key={active}>
      {active==="devices"&&<Connections snapshot={snapshot} failed={failed} busy={busy} calendar={calendar} open={setDialog} settings={settings}/>}
      {active==="overview"&&<div className="ath-overview">
        <Readiness v={v} date={date} demo={demo} sessions={sessions} open={()=>go("sleep")}/>
        <div className="ath-workout">
          <LastWorkout session={sessions[0]} paused={paused} revision={revision} log={()=>setDialog("log")}/>
          <Routine {...routine}/>
        </div>
      </div>}
      {active==="overview"&&<div className="body-overview">
        <Metrics v={v} reading={composition} sessions={sessions} go={go} scale={()=>setDialog("fitdays")} activity={days[6].load}/>
        <div className="body-model" data-h-in>
          <BodyCard key={dateKey(date)+":"+readingVersion} dayKey={dateKey(date)} cleared={cleared} onReading={setReading}/>
        </div>
      </div>}
      {(active==="overview"||active==="workouts")&&<div className="h-split">
        <div data-h-in><TrainingChart days={days} open={active==="overview"?()=>go("workouts"):undefined}/></div>
        <div data-h-in>{active==="overview"?<Devices devices={devices} reading={reading} open={setDialog}/>:<Distribution days={days}/>}</div>
      </div>}
      {active==="workouts"&&<div data-h-in><History sessions={sessions} paused={paused} add={()=>setDialog("log")}
        remove={id=>log(manual.filter(s=>s.id!==id))} older={snapshot?.nextPage?older:undefined} loading={loadingOlder||busy}/></div>}
      {(active==="overview"||active==="workouts")&&<WorkoutYear date={date} sessions={recorded} whoop={!!devices?.whoop.connected}
        revision={revision} older={snapshot?.nextPage?older:undefined} loading={loadingOlder||busy}/>}
      {active==="sleep"&&<Sleep v={v} date={date} demo={demo} name={dayName(date,today)}/>}
    </div>
    <Details root={root} paused={paused}/>
    {modal&&<Modal title={modal==="log"?"Log workout":modal==="fitdays"?"Smart Scale · Fitdays":"Device settings"} close={close}>
      {finish=>modal==="log"?<LogForm save={s=>{log([s,...manual]);finish()}}/>:modal==="fitdays"?<ScaleForm reading={reading} save={item=>{
        const old=read<BodyReading[]>(readingsKey);
        persist(readingsKey,[item,...Array.isArray(old)?old:[]]);setReading(item);setReadingVersion(v=>v+1);finish();
      }}/>:<Setup initial={modal} devices={devices} refresh={refresh}/>}
    </Modal>}
  </div>;
}
