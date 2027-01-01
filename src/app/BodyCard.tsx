"use client";

import { useGlass } from "./DialogGlass";
import { useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Dumbbell, Maximize2, Rotate3D, Ruler, SlidersHorizontal, Weight, RotateCcw, X } from "lucide-react";
import Anatomy, { visibleMuscles, workouts, type Muscle } from "./Anatomy";
import { composition, example, estimate, readingsKey, validReading, type BodyReading } from "./measurements";
import MeasureEditor from "./MeasureEditor";
import { read } from "./model";
import { watchRecords, writeRecord } from "./sync/storage";

type Target = { name: string; muscles: Muscle[] };
const standard: Target = {name:"Push Day", muscles:workouts["Push Day"]};
export default function BodyCard({dayKey,cleared,onReading}: {dayKey:string;cleared:boolean;onReading:(item:BodyReading)=>void}) {
  const zoom = useRef<HTMLDialogElement>(null);
  const glass=useGlass(zoom);
  const [expanded,setExpanded]=useState(false);
  const storage = "ordo:targets:"+dayKey;
  const [target,setTarget] = useState<Target>(standard);
  const [rear,setRear] = useState(false);
  const [editor,setEditor] = useState<"auto"|"edit"|null>(null);
  const [goal,setGoal] = useState<{kg:number; fat:number}|null>(null);
  const [unit,setUnit]=useState<"kg"|"fat">("kg");
  const [input,setInput]=useState<string|null>(null);
  const [readings,setReadings] = useState<BodyReading[]>([]);
  const [temporary,setTemporary] = useState(false);
  useLayoutEffect(()=>{
    function refresh(key:string) {
      if (key === readingsKey) {
        const data = read<BodyReading[]>(readingsKey);
        if (Array.isArray(data)) setReadings(data.filter(r=>validReading(r)&&r.source!=="example"));
        setGoal(null);
      }
      if (key === storage) {
        const previous = read<Target>(storage);
        if (previous && Array.isArray(previous.muscles)) {
          setTarget(previous);
          setRear(previous.name === "Pull Day");
        }
      }
    }
    refresh(readingsKey);
    refresh(storage);
    return watchRecords(refresh);
  },[storage]);
  const current = readings[0] ?? example;
  const needsReading=cleared&&!readings.length;
  function persist(key:string,value:unknown) {
    try {writeRecord(key,value);}
    catch {setTemporary(true);}
  }
  const useAuto=current.fatSource==="BMI" || current.fatSource==="Tape";
  const autoFat=estimate(current.heightCm,current.weightKg,current.profile??{},
    current.bmiSource==="manual"?current.bmi:undefined);
  const currentFat=current.bodyFatPercent ?? autoFat?.percent;
  const kg=goal?.kg ?? current.weightKg;
  const fat=goal?.fat ?? currentFat;
  const manual=input!==null && +input>0 && +input<100;
  const previewFat=manual ? Number(input) : input==="" ? autoFat?.percent : fat;
  const min=unit==="kg"?Math.max(1,Math.floor(current.weightKg*.6)):Math.min(3,fat??3);
  const max=unit==="kg"?Math.min(400,Math.ceil(current.weightKg*1.4)):Math.max(60,fat??60);
  const position=unit==="kg"?kg:fat??22;
  function save(snapshot:BodyReading) {
    const items=[snapshot,...readings];
    persist(readingsKey,items);
    onReading(snapshot);
    setReadings(items);setGoal(null);setInput(null);
  }
  function saveFat(useEstimate:boolean) {
    setInput(null);
    if(useEstimate && (!autoFat || current.source==="example")) {setEditor("auto");return;}
    if(useEstimate && useAuto && autoFat?.percent===currentFat) return;
    if(!useEstimate && (!manual || Number(input)===currentFat && !useAuto)) return;
    const nextFat=useEstimate ? autoFat!.percent : Number(input);
    save({...current,...composition(current.weightKg,nextFat,current.source==="example"?{}:current.profile??{}),source:"manual",measuredAt:new Date().toISOString(),
      profile:current.source==="example"?undefined:current.profile,
      bodyFatPercent:nextFat,
      fatSource:useEstimate ? autoFat!.method : "manual"});
  }
  function choose(next:Target) {
    setTarget(next); persist(storage,next);
  }
  function toggle(muscle:Muscle) {
    const muscles = target.muscles.includes(muscle)
      ? target.muscles.filter(m=>m!==muscle) : [...target.muscles,muscle];
    choose({name:"Custom",muscles});
  }
  const model = <Anatomy weight={kg} fat={previewFat} height={current.heightCm} active={target.muscles} rear={rear} toggle={toggle}/>;
  const turn = <button className="turn" onClick={()=>setRear(v=>!v)} aria-label={rear?"Show front":"Show back"}>
    <Rotate3D size={17}/>{rear?"Front":"Back"}
  </button>;
  return <>
    <section id="muscle-tracker" className="card body-card">
      <div className="flex items-center justify-between">
        <h2>Body &amp; Muscle Target</h2>
        <button type="button" className="mini" title="Body measurements" aria-label="Body measurements" onClick={()=>setEditor("edit")}>
          <SlidersHorizontal size={18}/>
        </button>
      </div>
      <div className="body-controls">
        <label className="workout-select">
          <Dumbbell size={16}/>
          <select aria-label="Today's workout" value={target.name} onChange={e=>{
            const name=e.target.value;
            choose({name, muscles:workouts[name] ?? []});
            setRear(name==="Pull Day");
          }}>
            {Object.keys(workouts).map(name=><option key={name}>{name}</option>)}
            <option>Custom</option>
          </select>
          <ChevronDown size={14}/>
        </label>
        {turn}
      </div>
      {model}
      <button className="expand mini" onClick={()=>{setExpanded(true);glass.show()}} aria-label="Expand muscle map" title="Expand muscle map">
        <Maximize2 size={16}/>
      </button>
      <div className="targets" aria-live="polite">
        {target.muscles.length ? target.muscles.map(m=><button key={m} title={"Remove "+m} aria-label={"Remove "+m} onClick={()=>toggle(m)}>{m}</button>)
          : <span>{target.name==="Rest Day" ? "Rest Day" : "Select muscles on the figure"}</span>}
      </div>
      {needsReading?<button className="reading-prompt" onClick={()=>setEditor("edit")}>
        <Ruler size={17}/> Add your measurements
      </button>:<>
      <div className="simulator">
        <div className="flex items-center gap-1.5">
          <label htmlFor="goal-slider" className="grow">Simulate Goal</label>
          {goal && <button aria-label="Reset goal preview" className="reset-goal" onClick={()=>{setGoal(null);setUnit("kg")}}><RotateCcw size={14}/></button>}
          <button aria-pressed={unit==="kg"} onClick={()=>setUnit("kg")}>kg</button>
          <button aria-pressed={unit==="fat"} onClick={()=>setUnit("fat")}>Fat %</button>
        </div>
        <input id="goal-slider" type="range" min={min} max={max} step=".1" value={position}
          aria-valuetext={unit==="kg"?kg+" kg":position+"% body fat"}
          style={{backgroundSize:((position-min)/(max-min)*100)+"% 100%"}}
          onChange={e=>setGoal({kg,fat:fat??22,[unit]:Number(e.target.value)})}/>
      </div>
      <div className={`body-stats ${goal?"preview":""}`}>
        <button onClick={()=>setEditor("edit")}>
          <span><Weight size={14}/>{goal?"Goal":"Weight"}</span><strong>{kg.toFixed(1)} <small>kg</small></strong>
        </button>
        <button onClick={()=>setEditor("edit")}>
          <span><Ruler size={14}/>Height</span><strong>{current.heightCm} <small>cm</small></strong>
        </button>
        <div className="fat-value">
          <span>{goal?"Goal fat":"Body fat"}
            {!goal && <button className="auto-fat" aria-pressed={useAuto} onMouseDown={e=>e.preventDefault()} onClick={()=>saveFat(true)}>Auto</button>}
          </span>
          {goal ? <strong>{goal.fat}<small>%</small></strong> : <strong>
            <input type="number" aria-label="Body fat %" title={useAuto?"Estimated body fat. Type to override":"Enter body fat %"}
              min=".1" max="99.9" step=".1" placeholder="—" value={input??currentFat??""}
              onFocus={e=>e.target.select()} onChange={e=>setInput(e.target.value)}
              onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur(); if(e.key==="Escape"){setInput(null);}}}
              onBlur={e=>{if(input!==null && e.currentTarget.validity.valid) saveFat(input==="");else setInput(null);}}/>
            <small>%</small>
          </strong>}
        </div>
      </div>
      </>}
      {temporary && <small role="status">Storage unavailable. Changes are temporary.</small>}
    </section>
    <dialog ref={zoom} onCancel={glass.cancel} className="zoom" aria-label="Muscle map" onClose={()=>setExpanded(false)}
      onClick={e=>{if(e.target===zoom.current) glass.close()}}>
      <div className="p-5">
        <div className="flex gap-4 items-center">
          <h2 className="text-lg font-semibold grow">Muscle map</h2>
          {turn}
          <button className="mini" aria-label="Close" onClick={()=>glass.close()}><X size={20}/></button>
        </div>
        {expanded && model}
        <div className="muscle-options">
          {visibleMuscles(rear).map(key=><button key={key} aria-pressed={target.muscles.includes(key)}
            onClick={()=>toggle(key)}>{key}</button>)}
        </div>
      </div>
    </dialog>
    {editor && <MeasureEditor blank={needsReading} auto={editor==="auto"} active={target.muscles} latest={current}
      readings={readings} close={()=>setEditor(null)} save={save}/>}
  </>;
}
