import { GlassSwitch, HeroNumber } from "../DialogGlass";
import { useState } from "react";
import { Bike, ChevronRight, Dumbbell, Footprints, Plus, Trash2, TrendingUp } from "lucide-react";
import { dateKey,offsetDate } from "../model";
import { duration,groups,type Session } from "./data";
import { AnalysisDrawer } from "./AnalysisDrawer";
import { ChartReveal } from "./Traces";

export function lastWeek(date:Date,sessions:Session[]){
  return Array.from({length:7},(_,i)=>{
    const day=offsetDate(date,i-6);
    const entries=sessions.filter(w=>dateKey(new Date(w.start))===dateKey(day));
    return {day,entries,load:entries.reduce((n,w)=>n+w.minutes,0),
      calories:entries.some(w=>w.kcal===null)?null:entries.reduce((n,w)=>n+(w.kcal??0),0)};
  });
}
type Days=ReturnType<typeof lastWeek>;
export function TrainingChart({days,open}:{days:Days;open?:()=>void}) {
  const [energy,setEnergy]=useState(false);
  const [selected,setSelected]=useState<number|null>(null);
  const values=days.map(d=>energy?d.calories:d.load);
  const peak=Math.max(...values.map(v=>v??0),1);
  const step=Math.pow(10,Math.floor(Math.log10(peak/3)));
  const max=Math.ceil(peak/3/step)*step*3;
  const point=(i:number)=>100-100*(values[i]??0)/max;
  const path=values.map((v,i)=>v===null?"":!i||values[i-1]===null?"M"+i*100+" "+point(i):
    "C"+(i*100-52)+" "+point(i-1)+" "+(i*100-48)+" "+point(i)+" "+i*100+" "+point(i)).join(" ");
  const value=selected===null ? values.includes(null)?null:values.reduce<number>((sum,v)=>sum+(v??0),0) : values[selected];
  return <section className="card h-panel h-chart">
    <div className="h-row">
      <h2>{open?<button onClick={open}>Training load <ChevronRight size={16}/></button>:"Training load"}</h2>
      <div className="h-switch">{["Load","Calories"].map((name,i)=>
        <button key={name} onClick={()=>setEnergy(!!i)} aria-pressed={energy===!!i}>{name}</button>)}</div>
    </div>
    <div className="h-total" aria-live="polite">
      <b>{value?.toLocaleString("en-US")??"—"}</b> {energy?"kcal":"active min"}
      <span>{selected===null?"Last 7 days":days[selected].day.toLocaleDateString("en-US",{month:"short",day:"numeric"})}</span>
    </div>
    <div className="h-plot" onMouseLeave={()=>setSelected(null)} onBlur={()=>setSelected(null)}>
      {[0,1,2,3].map(i=><div className="h-guide" style={{top:i*100/3+"%"}} key={i}><span>{+(max*(3-i)/3).toFixed(1)}</span></div>)}
      <ChartReveal key={String(energy)+values.join(",")} className="h-series">
      <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden key={String(energy)}>
        <defs><linearGradient id="h-fill" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--tone-base,#ff7800)" stopOpacity=".46"/><stop offset="1" stopColor="var(--tone-deep,#ff6700)" stopOpacity=".01"/>
        </linearGradient></defs>
        {!values.includes(null)&&<path d={path+" L600 100 H0 Z"} fill="url(#h-fill)"/>}
        <path d={path} stroke="var(--tone-base,#ff8318)" strokeWidth="3" vectorEffect="non-scaling-stroke" fill="none"/>
      </svg>
      {days.map(({day},i)=><button key={i} style={{left:i*100/6+"%"}} data-lit={i===(selected??6)}
        aria-label={day.toDateString()+" "+(values[i]??"unavailable")+(energy?" kcal":" active minutes")}
        onFocus={()=>setSelected(i)} onMouseEnter={()=>setSelected(i)} onClick={()=>setSelected(i)}>
        {values[i]!==null&&<i style={{top:point(i)+"%"}}/>}
        <span>{day.toLocaleDateString("en-US",{weekday:"short"})}</span>
      </button>)}
      </ChartReveal>
    </div>
  </section>;
}

export function Distribution({days}:{days:Days}) {
  const sessions=days.flatMap(d=>d.entries);
  const counts=groups.map(name=>({name,count:sessions.filter(s=>s.targets.includes(name)).length})).sort((a,b)=>b.count-a.count);
  const sum=counts.reduce((n,c)=>n+c.count,0);
  return <section className="card h-panel h-distribution">
    <h2>Muscle distribution</h2>
    <p>Last 7 days · Share of muscle targets</p>
    {sum?counts.map(({name,count})=><div key={name} className="h-group">
      {name}<div><i style={{width:count*100/sum+"%"}}/></div><b>{Math.round(count*100/sum)}%</b>
    </div>):<p>No targets logged this week.</p>}
    {sessions.some(w=>w.source==="Wahoo")&&<small>Ride, run and walk targets are estimated by sport.</small>}
  </section>;
}

export function History({sessions,add,remove,older,loading,paused}:{sessions:Session[];add:()=>void;remove:(id:string)=>void;older?:()=>void;loading:boolean;paused:boolean}) {
  const [limit,setLimit]=useState(7);
  const [selected,setSelected]=useState<Session|null>(null);
  return <><section className="card h-panel h-history">
    <div className="h-row"><h2>Workout history</h2><button className="primary" onClick={add}><Plus size={16}/>Log workout</button></div>
    {!sessions.length&&<p>No completed workouts yet.</p>}
    {sessions.slice(0,limit).map(w=>{
      const Icon=w.sport==="Cycling"?Bike:w.sport==="Strength"?Dumbbell:w.sport==="Workout"?TrendingUp:Footprints;
      return <div key={w.id} className="h-session">
        <div className="h-ident"><span className="h-icon"><Icon size={21}/></span>
          <div><b>{w.name}</b><p>{new Date(w.start).toLocaleDateString("en-US",{month:"short",day:"numeric"})} · {w.sport} · {w.source}</p></div>
        </div>
        {[["Time",duration(w.minutes)],["Distance",w.km!=null?w.km.toFixed(1)+" km":"—"],
          ["Avg speed",w.speed!=null?w.speed.toFixed(1)+" km/h":"—"],["Avg HR",w.bpm!=null?w.bpm+" bpm":"—"],
          ["Energy",w.kcal!=null?w.kcal+" kcal":"—"]].map(([label,val])=>
          <div key={label}><p>{label}</p><b>{val}</b></div>)}
        <button className="h-analyze" aria-label={"Analyze "+w.name} aria-haspopup="dialog" onClick={()=>setSelected(w)}><ChevronRight size={18}/></button>
        {w.source==="Manual"&&<button className="mini" aria-label={"Delete "+w.name} onClick={()=>remove(w.id)}><Trash2 size={16}/></button>}
      </div>;
    })}
    {sessions.length>limit?<button className="h-action" onClick={()=>setLimit(limit+10)}>Show more</button>
      :older&&<button disabled={loading} className="h-action" onClick={()=>{older();setLimit(limit+10)}}>Load older Wahoo workouts</button>}
  </section>
  {selected&&<AnalysisDrawer workout={selected} paused={paused} close={()=>setSelected(null)}/>}</>;
}

const activities=["Cycling","Strength","Running","Cardio"];
export function LogForm({save}:{save:(s:Session)=>void}) {
  const [sport,setSport]=useState("Cycling");
  const cycling=sport==="Cycling";
  const [energy,setEnergy]=useState("");
  const calories=<input name="kcal" type="number" inputMode="numeric" placeholder="0" min="0" max="50000"
    value={energy} onChange={e=>setEnergy(e.target.value)}/>;
  const [future,setFuture]=useState(false);
  const now=new Date();
  const today=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  return <form className="log-form" onSubmit={e=>{
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    const minutes=Number(data.get("minutes"));
    const km=Number(data.get("km"))||null;
    const start=new Date(data.get("date")+"T"+data.get("time"));
    if(+start>Date.now()){setFuture(true);return}
    const metrics=Object.fromEntries(["np","watts","maxWatts","cadence","sets","reps","weight"].filter(k=>data.get(k)).map(k=>[k,Number(data.get(k))]));
    save({id:crypto.randomUUID(),sport,source:"Manual",name:String(data.get("name")).trim()||sport,metrics,
      start:start.toISOString(),minutes,km,speed:km?km*60/minutes:null,
      bpm:Number(data.get("bpm"))||null,kcal:data.get("kcal")?Number(data.get("kcal")):null,
      targets:groups.filter(g=>data.has(g))});
  }}>
    <GlassSwitch label="Activity" className="editor-switch" index={activities.indexOf(sport)}>
      {activities.map(n=><button key={n} type="button" aria-pressed={sport===n} onClick={()=>setSport(n)}>{n}</button>)}
    </GlassSwitch>
    <div className="paired-fields workout-numbers">
      <HeroNumber label="Duration" unit="min"><input name="minutes" inputMode="numeric" placeholder="0" type="number" min="1" max="1440" required/></HeroNumber>
      {cycling?<HeroNumber key="power" label="Avg power" unit="W"><input type="number" inputMode="numeric" name="watts" min="0" placeholder="0"/></HeroNumber>
        :<HeroNumber key="energy" label="Energy" unit="kcal">{calories}</HeroNumber>}
    </div>
    <label>Workout name<input name="name" placeholder={sport} maxLength={60}/></label>
    <div className="paired-fields">
      <label>Date<input name="date" type="date" required max={today} defaultValue={today}/></label>
      <label>Start time<input name="time" type="time" defaultValue={now.toTimeString().slice(0,5)} required/></label>
      {sport==="Strength"&&<>
        <label>Sets<input type="number" name="sets" min="1" required/></label>
        <label>Reps per set<input type="number" name="reps" min="1" required/></label>
        <label>Weight (kg)<input type="number" name="weight" min="0" step=".01" required/></label>
      </>}
    </div>
    <details className="extra-metrics">
      <summary>More activities & metrics{!activities.includes(sport) && " · "+sport}</summary>
      <div className="category-chips">
        {["Walking","Other"].map(n=><button key={n} type="button" aria-pressed={sport===n} onClick={()=>setSport(n)}>{n}</button>)}
      </div>
      <div className="paired-fields">
        <label>Distance (km)<input name="km" type="number" min="0" max="3000" step=".01"/></label>
        <label>Avg HR (bpm)<input name="bpm" type="number" min="1" max="300"/></label>
        {sport==="Running"&&<label>Cadence (spm)<input type="number" name="cadence" min="1" max="350"/></label>}
        {cycling&&<>
          <label>Energy (kcal){calories}</label>
          <label>NP (W)<input type="number" name="np" min="1"/></label>
          <label>Max power (W)<input type="number" name="maxWatts" min="0"/></label>
        </>}
      </div>
    </details>
    {future&&<p role="alert">Choose a start time in the past.</p>}
    <fieldset key={sport}><legend>Target muscles</legend>
      <div className="muscle-chips">{groups.map(g=><label key={g}><input name={g} className="sr-only" type="checkbox"
        defaultChecked={sport==="Walking"?g==="Legs":["Cycling","Running"].includes(sport)&&["Legs","Core"].includes(g)}/><span>{g}</span></label>)}</div>
    </fieldset>
    <button className="primary">Save workout</button>
  </form>;
}
