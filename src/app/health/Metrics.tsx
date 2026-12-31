import { Activity, ArrowUpRight, HeartPulse, Moon, Scale, Wind, Zap, Sparkles, MoonStar, type LucideIcon } from "lucide-react";
import type { BodyReading } from "../measurements";
import { asleep, band, duration, type Vitals, type Vital, type Session } from "./data";
import { RecentMap } from "./HeatMap";
import { RecoveryTrend } from "./Traces";

function Gauge({value, strain=false}:{value:Vital;strain?:boolean}) {
  const pct=(value??0)/(strain?21:100);
  return <div className={"h-gauge"+(strain?" h-strain":"")}>
    <svg viewBox="0 0 140 140" fill="none" aria-hidden>
      <circle cx="70" cy="70" r="60" stroke="#ffffff14" strokeWidth="9"/>
      <circle cx="70" cy="70" r="60" stroke="var(--tone-base,#ff7a00)" strokeWidth="9" strokeLinecap="round"
        pathLength="100" strokeDasharray={pct?100*pct+" 100":"0 101"} opacity={pct?1:0} transform="rotate(-90 70 70)"/>
      <circle cx="70" cy="70" r="49" stroke="#ffffff40" strokeWidth="3" pathLength="120" strokeDasharray=".35 1.65"/>
    </svg>
    <strong>{value??"—"}<small>{strain?"/21":"%"}</small></strong>
  </div>;
}
function Stages({v}:{v:Vitals}){
  return <div className="h-stage-bar" aria-hidden>{v.stages?.map((m,i)=>m>0&&
    <i key={i} data-stage={i} style={{flex:m}}/>)}</div>;
}
function Label({icon:Icon,text}:{icon:LucideIcon;text:string}){
  return <div className="h-label"><Icon size={19}/>{text}<ArrowUpRight size={16}/></div>;
}
export function Metrics({v,reading,go,scale,activity,sessions}:{v:Vitals;reading:BodyReading|null;go:(tab:string)=>void;scale:()=>void;activity:number;sessions:Session[]}) {
  const sleep=()=>go("sleep");
  const fat=reading?.bodyFatPercent;
  return <div className="h-metrics">
    <div data-h-in><button className="card h-metric" onClick={sleep}>
      <Label icon={HeartPulse} text="Recovery Score"/>
      <Gauge value={v.recovery}/><p>{band(v.recovery)}</p>
    </button></div>
    <div data-h-in><button className="card h-metric" onClick={sleep}>
      <Label icon={Moon} text="Sleep Performance"/>
      <div className="h-sleep-value"><strong>{v.performance??"—"}<small>%</small></strong>
        <Stages v={v}/></div>
      <p>{v.stages?asleep(v)+" asleep":"Awaiting sleep"}</p>
    </button></div>
    <div data-h-in><button className="card h-metric" onClick={()=>go("workouts")}>
      <Label icon={Zap} text="Day Strain"/>
      <Gauge strain value={v.strain}/>
      <p>{v.workout!=null?"Workout strain · "+v.workout:activity?duration(activity)+" active":"Awaiting activity"}</p>
    </button></div>
    <div data-h-in><div className="card h-metric h-composition">
      <Label icon={Scale} text="Body Composition"/>
      <div className="h-mass"><strong>{reading?.weightKg.toFixed(1)??"—"}<small> kg</small></strong>
        <p>Body fat <b>{fat!=null?(reading?.fatSource==="BMI"||reading?.fatSource==="Tape"?"≈ ":"")+fat+"%":"—"}</b></p>
        <p>Muscle <b>{reading?.muscleMassKg!=null?(reading.source==="manual"?"≈ ":"")+reading.muscleMassKg+" kg":"—"}</b></p>
      </div>
      <p>{reading?.source==="example"?"Demo reading":reading?.source==="fitdays"?"Fitdays · Manual":reading?.source==="withings"?"Withings":reading?"Latest reading":"Add a reading"}</p>
      <button className="h-edit-scale" aria-label="Body Composition · Update Fitdays" onClick={scale}/>
      <RecentMap sessions={sessions}/>
    </div></div>
  </div>;
}

export function Sleep({v,demo,date,name}:{v:Vitals;demo:boolean;date:Date;name:string}){
  const score=v.recovery;
  const labels=["Awake","Light","REM","Deep Sleep"];
  const metrics:[LucideIcon,string,Vital,string][]=[
    [Activity,"HRV",v.hrv,"ms"],[HeartPulse,"Resting Heart Rate",v.rhr,"bpm"],[Wind,"Respiratory Rate",v.respiration,"breaths/min"],
  ];
  const total=v.stages?.reduce((a,b)=>a+b,0)??0;
  const [plan,suggestion]=score===null?["Waiting for recovery","A scored WHOOP night unlocks a suggestion for this day."]:score>=67?
    ["Interval ride","If you feel ready, try short, strong efforts with easy spinning between them."]:score>=34?
    ["Steady aerobic run","Choose a comfortable running pace and keep the effort conversational."]:
    ["Recovery walk","Take a rest day or go for a gentle walk if that feels comfortable."];
  return <>
    <div className="h-split">
      <div data-h-in><section className="card h-panel h-night">
        <div className="h-row"><h2>Sleep stages</h2><Moon size={22}/></div>
        <strong>{asleep(v)}</strong>
        <p>{v.performance??"—"}% sleep performance · {total?duration(total):"—"} in bed</p>
        <Stages v={v}/>
        <div className="h-stage-list">{labels.map((l,i)=><div key={l}>
          <p><i data-stage={i}/>{l}</p><b>{v.stages?duration(v.stages[i]):"—"}</b>
        </div>)}</div>
      </section></div>
      <div data-h-in><section className="card h-panel h-recommend">
        <div className="h-row"><h2>{name}’s recovery</h2><HeartPulse size={22}/></div>
        <Gauge value={score}/><b>{band(score)}</b>
      </section></div>
    </div>
    <div className="h-vitals">{metrics.map(([Icon,name,val,unit])=><div data-h-in key={name}>
      <section className="card h-panel"><div className="h-row"><h2>{name}</h2><Icon size={22}/></div>
        <strong>{val??"—"} <small>{unit}</small></strong>
      </section>
    </div>)}</div>
    <div data-h-in><RecoveryTrend key={date.toDateString()} date={date} trend={v.trend??[]}/></div>
      <div className="h-sleep-more">
        <div data-h-in><section className="card h-panel h-debt">
          <div className="h-row"><h2>Sleep debt &amp; consistency</h2><MoonStar size={20}/></div>
          <div className="h-debt-values">
            <div><b>{v.debt!=null?duration(v.debt):"—"}</b><p>Extra sleep needed</p></div>
            <div><b>{v.consistency!=null?v.consistency+"%":"—"}</b><p>Consistency</p></div>
          </div>
        </section></div>
        <div data-h-in><section className="card h-panel h-coach">
          <div><Sparkles size={16}/>{demo?"Demo · ":""}Smart coach</div>
          <h2>{plan}</h2><p>{suggestion}</p>
        </section></div>
      </div>
  </>;
}
