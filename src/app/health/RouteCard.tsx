import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, Flag, ListChecks, Minus, Pencil, Plus, Route } from "lucide-react";
import { offsetDate, type Preferences } from "../model";
import { GlassSwitch } from "../DialogGlass";
import gsap from "gsap";
import { inputDate,calendarDate } from "../finance/ledger";
import { type Session,type Telemetry } from "./data";
import { pace } from "./performance";
import { Modal } from "./Devices";
import { AnalysisDrawer } from "./AnalysisDrawer";

type Point=[number,number];
const sample:Point[]=[[38,106],[60,104],[81,86],[77,66],[100,54],[127,60],[152,30],[197,40],[212,27],[258,32],[281,58],[310,62],[313,74],[377,63],[409,83],[429,78],[466,106],[446,122],[420,114],[399,136],[361,129],[354,114],[319,119],[299,144],[265,138],[239,107],[204,119],[181,104],[158,109],[133,98],[116,119],[93,134],[65,134]];
function project(points:Point[]):Point[] {
  if(points.length<2)return [];
  const cos=Math.cos(points[0][0]*Math.PI/180);
  const x=points.map(p=>p[1]*cos),y=points.map(p=>-p[0]);
  const left=Math.min(...x),top=Math.min(...y);
  const width=Math.max(...x)-left,height=Math.max(...y)-top;
  if(!width&&!height)return [];
  const scale=Math.min(420/width,124/height);
  return points.map((_,i)=>[250+(x[i]-left-width/2)*scale,88+(y[i]-top-height/2)*scale]);
}

function PathMap({session,revision}:{session:Session;revision:number}) {
  const [points,setPoints]=useState<Point[]>([]);
  const [message,setMessage]=useState(session.source==="Wahoo"?"Loading GPS…":"No GPS recorded");
  const [zoom,setZoom]=useState(1);
  const [cursor,setCursor]=useState(0);
  const svg=useRef<SVGSVGElement>(null);
  const path=session.source==="Demo"?sample:points;
  const geometry=useMemo(()=>path.map(([x,y])=>x.toFixed(2)+","+y.toFixed(2)).join(" "),[path]);
  useEffect(()=>{
    if(session.source!=="Wahoo")return;
    const controller=new AbortController();
    fetch("/api/sync/workout?id="+encodeURIComponent(session.id.slice(6)),{signal:controller.signal,cache:"no-store"})
      .then(async res=>{
        if(!res.ok)throw Error();
        const data:Telemetry|null=res.status===204?null:await res.json();
        if(controller.signal.aborted)return;
        setPoints(project(data?.route??[]));setCursor(0);setMessage("No GPS recorded");
      }).catch(()=>{if(!controller.signal.aborted){setPoints([]);setMessage("GPS unavailable · Retry with Sync")}});
    return ()=>controller.abort();
  },[session.id,session.source,revision]);
  const focus=path[cursor]??path[0]??[250,88];
  const w=500/zoom,h=176/zoom;
  const x=Math.min(500-w,Math.max(0,focus[0]-w/2)),y=Math.min(176-h,Math.max(0,focus[1]-h/2));
  return <div className="ath-map">
    <svg ref={svg} viewBox={[x,y,w,h].join(" ")} role="img" aria-label={!path.length?message:session.source==="Demo"?"Sample route":"Recorded route"}
      onPointerMove={e=>{
        if(!path.length||zoom!==1)return;
        const matrix=svg.current?.getScreenCTM();
        if(!matrix)return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        let min=Infinity,index=0;
        path.forEach(([a,b],i)=>{const dist=(a-p.x)**2+(b-p.y)**2;if(dist<min){min=dist;index=i}});
        setCursor(index);
      }}>
      <g className="ath-terrain" fill="none" stroke="currentColor" strokeWidth=".8" opacity=".14">
        {Array.from({length:32},(_,i)=><path key={i} d={`M-80 ${i*9-75} Q25 ${i*11-115} 95 ${i*7-40} T220 ${i*10-78} S360 ${i*6+20} 460 ${i*10-10} T640 ${i*10}`}/>)}
      </g>
      {!!path.length&&<>
        <polyline points={geometry} stroke="#09090b" strokeWidth="7" strokeLinejoin="round" fill="none"/>
        <polyline className="ath-trace" points={geometry} stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round" fill="none"/>
        {[path[0],path[path.length-1]].map(([a,b],i)=><g key={i}>
          <circle cx={a} cy={b} r="6" stroke="white" strokeWidth="2" fill={i?"#09090b":"currentColor"}/>
          <text x={a} y={b+(b>135?-12:19)} textAnchor="middle" fontSize="11" fontWeight="650"
            fill="white" stroke="#09090b" strokeWidth="3" paintOrder="stroke">{i?"Finish":"Start"}</text></g>)}
        <circle cx={focus[0]} cy={focus[1]} r="4" fill="white"/>
      </>}
    </svg>
    {path.length?<><div className="ath-zoom">
      <button aria-label="Zoom in" disabled={zoom>=4} onClick={()=>setZoom(zoom*2)}><Plus/></button>
      <button aria-label="Zoom out" disabled={zoom<=1} onClick={()=>setZoom(zoom/2)}><Minus/></button>
    </div>
    <input aria-label="Explore route" type="range" min="0" max={path.length-1} value={cursor} onChange={e=>setCursor(e.target.valueAsNumber)}/>
    </>:<span>{message}</span>}
  </div>;
}

export function LastWorkout({session,revision,paused,log}:{session?:Session;revision:number;paused:boolean;log:()=>void}) {
  const [show,setShow]=useState(false);
  const watts=session?.metrics?.watts;
  return <div data-h-in><section className="card athlete-card ath-last">
    <div className="h-row"><h2><Route/>Last workout</h2>
      <button className="ath-link" onClick={session?()=>setShow(true):log}>{session?"Analysis":"Log workout"}<ArrowUpRight/></button></div>
    {session?<><p className="ath-name">{session.name} · {new Date(session.start).toLocaleDateString("en-US",{month:"short",day:"numeric"})} · {session.source}</p>
      <div className="ath-numbers">
        {session.km!=null&&<strong>{+session.km.toFixed(2)} <small>km</small></strong>}
        <strong>{session.minutes} <small>min</small></strong>
        {watts?<strong>{watts} <small>W</small></strong>:session.km?<strong>{pace(session)} <small>/km</small></strong>:
          session.bpm?<strong>{session.bpm} <small>bpm</small></strong>:null}
      </div>
      <PathMap key={session.id} session={session} revision={revision}/>
      {show&&<AnalysisDrawer workout={session} paused={paused} close={()=>setShow(false)}/>}
    </>:<button className="ath-empty" onClick={log}><Plus/>Log your first workout</button>}
  </section></div>;
}

type Goal=Preferences["event"];
export type RoutineProps={date:Date;checks?:boolean[];update:(checks:boolean[])=>void;event:Goal;save:(goal:Goal)=>void};
const kinds=["Race","Weight Goal","Strength PR","Custom"] as const;
const examples=["City marathon","Reach 75 kg","Deadlift 140 kg","My next milestone"];
function daysUntil(today:Date,target:string){
  return Math.round((+calendarDate(target)-+offsetDate(today,0))/86400000);
}
function countdown(days:number){
  return days<0?"Past event":days===0?"Today":days+(days===1?" day":" days");
}
function GoalEditor({date,event,save,close}:Pick<RoutineProps,"date"|"event"|"save">&{close:()=>void}){
  const [kind,setKind]=useState<typeof kinds[number]>(event?.kind??(event?"Custom":"Race"));
  const [target,setTarget]=useState(event?.date??"");
  const days=target?daysUntil(date,target):null;
  const value=useRef<HTMLElement>(null);
  useEffect(()=>{
    const el=value.current;
    if(!el||el.closest(".still")||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const ctx=gsap.context(()=>{
      gsap.fromTo(el,{opacity:.5,y:5,scale:.96},{opacity:1,y:0,scale:1,duration:.32,ease:"power3.out",clearProps:"opacity,transform"});
    },el);
    return ()=>ctx.revert();
  },[days]);
  return <form className="goal-editor" onSubmit={e=>{
    e.preventDefault();
    const name=String(new FormData(e.currentTarget).get("goal")).trim();
    if(!name||days===null||days<0)return;
    save({name,date:target,kind});close();
  }}>
    <GlassSwitch label="Goal type" className="editor-switch" index={kinds.indexOf(kind)}>
      {kinds.map(k=><button type="button" key={k} aria-pressed={k===kind} onClick={()=>setKind(k)}>{k}</button>)}
    </GlassSwitch>
    <output className="goal-preview" aria-live="polite">
      <span>{days!==null&&days>0?"Time remaining":"Countdown"}</span>
      <strong ref={value}>{days===null?"Choose a date":countdown(days)}</strong>
      <Flag aria-hidden size={32}/>
    </output>
    <label>Event name<input name="goal" required pattern=".*\S.*" maxLength={64} defaultValue={event?.name}
      placeholder={examples[kinds.indexOf(kind)]} dir="auto"/></label>
    <label>Event date<input name="date" type="date" required min={inputDate(date)} value={target}
      onChange={e=>setTarget(e.target.value)}/></label>
    <div className="category-chips duration-chips" role="group" aria-label="Quick dates">
      {[30,60,90].map(n=><button key={n} type="button" aria-pressed={days===n}
        onClick={()=>setTarget(inputDate(offsetDate(date,n)))}>In {n} days</button>)}
    </div>
    <button className="primary">Save event</button>
    {event&&<button className="goal-remove" type="button" onClick={()=>{save(undefined);close()}}>Remove event</button>}
  </form>;
}
export function Routine({date,checks=[],update,event,save}:RoutineProps){
  const [editing,edit]=useState(false);
  return <div className="ath-routine">
    <div data-h-in><section className="card athlete-card ath-event">
      <div className="h-row"><h2><Flag/>Next goal</h2>
        <button aria-label="Edit event" className="ath-link" onClick={()=>edit(true)}><Pencil/></button></div>
      {event?<><b>{countdown(daysUntil(date,event.date))}</b>
        <span title={event.name}>{event.name}</span><small>{event.kind && event.kind+" · "}{event.date}</small></>:
        <button className="ath-empty" onClick={()=>edit(true)}><Plus/>Set an event</button>}
    </section></div>
    <div data-h-in><section className="card athlete-card ath-checks">
      <h2><ListChecks/>Daily checklist</h2>
      {["Hydration","Mobility","Recovery"].map((item,i)=><button key={item} aria-pressed={!!checks[i]}
        onClick={()=>{const next=checks.slice();next[i]=!next[i];update(next)}}>
        <i>{checks[i]&&<Check/>}</i>{item}</button>)}
    </section></div>
    {editing&&<Modal title="Goal countdown" close={()=>edit(false)}>{finish=>
      <GoalEditor date={date} event={event} save={save} close={finish}/>
    }</Modal>}
  </div>;
}
