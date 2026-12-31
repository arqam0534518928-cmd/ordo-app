import { useEffect,useLayoutEffect,useRef,useState } from "react";
import { CalendarDays, Dumbbell, LayoutGrid, Moon, RefreshCw } from "lucide-react";
import gsap from "gsap";
import { read, preferenceKey, type Preferences } from "../model";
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
import "./health.css";
import "./analysis.css";

const tabs=[
  ["overview","Overview",LayoutGrid],["workouts","Workouts & Training",Dumbbell],["sleep","Sleep & Recovery",Moon],
] as const;
const workoutKey="ordo:training:v1";
const dateLabel=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric"});
type Dialog=Provider|"fitdays"|"log";
type Props={date:Date;paused:boolean;tab:string;go:(tab:string)=>void;closeSetup:()=>void;onReading:()=>void;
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
      const dials=root.current!.querySelectorAll(".h-gauge svg");
      if(dials.length)tl.from(dials,{rotation:-95,scale:.7,y:0,stagger:.2,duration:1.15},first ? .35 : .13);
      if(active!=="sleep")return revealYear(tl,root.current!,first?1.02:.52);
    },root);
    return ()=>ctx.revert();
  },[paused,active]);
  return root;
}

export default function Health({date,paused,tab,go,closeSetup,onReading,cleared,quick,consumed}:Props){
  const active=tab==="settings"?"overview":tab;
  const root=useMotion(paused,active);
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [revision,setRevision]=useState(0);
  const [busy,setBusy]=useState(true);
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
  const refresh=()=>{setNotice("");setRevision(i=>i+1)};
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
    const controller=new AbortController();
    setBusy(true);
    fetch("/api/sync/health?since="+new Date(date).setHours(0,0,0,0),{cache:"no-store",signal:controller.signal})
      .then(res=>{if(!res.ok)throw Error();return res.json()})
      .then(data=>{if(!controller.signal.aborted)setSnapshot(data)})
      .catch(()=>{if(!controller.signal.aborted)setNotice("Sync unavailable. Check your connection and retry.")})
      .finally(()=>{if(!controller.signal.aborted)setBusy(false)});
    return ()=>controller.abort();
  },[date,revision]);
  useEffect(()=>{
    const scale=snapshot?.scale;
    if(!scale || (reading?.measuredAt && Date.parse(reading.measuredAt)>=Date.parse(scale.measuredAt)))return;
    const height=read<Preferences>(preferenceKey)?.scaleHeight??reading?.heightCm;
    if(!height){setNotice("Add your height in Settings, then sync again.");return;}
    const item:BodyReading={...measurement(height,scale.weightKg,scale.measuredAt),...scale,source:"withings",profile:reading?.profile};
    if(!validReading(item))return;
    const previous=read<BodyReading[]>(readingsKey);
    persist(readingsKey,[item,...Array.isArray(previous)?previous:[]]);
    setReading(item);onReading();
  },[snapshot,reading,onReading]);
  function persist(key:string,records:unknown[]){
    try{writeRecord(key,records)}
    catch{setTemporary(true)}
  }
  function log(records:Session[]){
    persist(workoutKey,records);
    setManual(records);
    close();
  }
  async function older(){
    if(!snapshot?.nextPage||loadingOlder)return;
    setLoadingOlder(true);
    try{
      const response=await fetch("/api/sync/health?page="+snapshot.nextPage,{cache:"no-store"});
      if(!response.ok)throw Error();
      const page:Pick<Snapshot,"sessions"|"nextPage">=await response.json();
      const ids=new Set(snapshot.sessions.map(w=>w.id));
      setSnapshot(prev=>prev!==snapshot?prev:{...prev,nextPage:page.nextPage,
        sessions:[...prev.sessions,...page.sessions.filter(w=>!ids.has(w.id))]});
    }catch{setNotice("Could not fetch older workouts. Retry or reconnect Wahoo.")}
    finally{setLoadingOlder(false)}
  }
  const devices=snapshot?.devices;
  const demo=!!snapshot?.demo&&!cleared;
  const sessions=[...manual,...(snapshot?.sessions??[]).filter(s=>!cleared||s.source!=="Demo")].sort((a,b)=>Date.parse(b.start)-Date.parse(a.start));
  const days=lastWeek(date,sessions);
  const v=snapshot?.demo&&!demo?empty:snapshot?.vitals??empty;
  const composition=reading??(demo?{...example,muscleMassKg:36.8}:null);
  const errors=[devices?.whoop.error?"WHOOP":"",devices?.wahoo.error?"Wahoo":"",devices?.withings?.error?"Withings":""].filter(Boolean);
  const title=tabs.find(t=>t[0]===active)?.[1];
  return <div className="health-view" ref={root}>
    <header className="h-heading">
      <div className="date flex items-center gap-2"><CalendarDays size={16}/><time>{dateLabel.format(date)}</time></div>
      <div className="h-row h-title">
        <h1>{active==="overview"?"Body":title}</h1>
        <div className="h-tools">
          <SampleBadge/>
          <button onClick={refresh} disabled={busy} aria-label="Sync health" title="Sync health" className="h-sync">
            <RefreshCw size={16}/>{busy?"Syncing":"Sync"}
          </button>
        </div>
      </div>
      <nav aria-label="Body sections" className="h-tabs">{tabs.map(([key,label,Icon])=>
        <button key={key} aria-current={active===key?"page":undefined} onClick={()=>go(key)}>
          <Icon size={17}/>{label}
        </button>)}</nav>
    </header>
    {notice&&<p className="h-status" role="status">{notice}</p>}
    {temporary&&<p className="h-status">Storage unavailable. These changes are temporary.</p>}
    {!!errors.length&&<p role="alert" className="h-status">{errors.join(" and ")} sync incomplete. Retry or reconnect in device settings.</p>}
    {!demo&&active==="sleep"&&!v.wake&&!busy&&<p className="h-status">{devices?.whoop.connected?"Waiting for today’s WHOOP sleep data.":"Connect WHOOP in Overview to sync sleep and recovery."}</p>}
    <div className="h-content" key={active}>
      {active==="overview"&&<Metrics v={v} reading={composition} sessions={sessions} go={go} scale={()=>setDialog("fitdays")} activity={days[6].load}/>}
      {active!=="sleep"&&<div className="h-split">
        <div data-h-in><TrainingChart days={days} open={active==="overview"?()=>go("workouts"):undefined}/></div>
        <div data-h-in>{active==="overview"?<Devices devices={devices} reading={reading} open={setDialog}/>:<Distribution days={days}/>}</div>
      </div>}
      {active==="workouts"&&<div data-h-in><History sessions={sessions} paused={paused} add={()=>setDialog("log")}
        remove={id=>log(manual.filter(s=>s.id!==id))} older={snapshot?.nextPage?older:undefined} loading={loadingOlder||busy}/></div>}
      {active!=="sleep"&&<WorkoutYear date={date} sessions={sessions} whoop={!!devices?.whoop.connected}
        revision={revision} older={snapshot?.nextPage?older:undefined} loading={loadingOlder||busy}/>}
      {active==="sleep"&&<Sleep v={v} date={date} demo={demo}/>}
    </div>
    <Details root={root} paused={paused}/>
    {modal&&<Modal title={modal==="log"?"Log workout":modal==="fitdays"?"Smart Scale · Fitdays":"Device settings"} close={close}>
      {modal==="log"?<LogForm save={s=>log([s,...manual])}/>:modal==="fitdays"?<ScaleForm reading={reading} save={item=>{
        const old=read<BodyReading[]>(readingsKey);
        persist(readingsKey,[item,...Array.isArray(old)?old:[]]);setReading(item);onReading();close();
      }}/>:<Setup initial={modal} devices={devices} refresh={refresh}/>}
    </Modal>}
  </div>;
}
