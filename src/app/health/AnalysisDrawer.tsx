import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {Activity,SlidersHorizontal, X, HeartPulse, Zap, ScanLine} from "lucide-react";
import gsap from "gsap";
import {read} from "../model";
import {watchRecords,writeRecord} from "../sync/storage";
import {duration,type Session,type Performance,type Telemetry} from "./data";
import {demoTelemetry,pace,powerStats,zoneTimes} from "./performance";
import {TelemetryChart} from "./Traces";
import {HeatMap} from "./HeatMap";

const zoneKey="ordo:training:thresholds";
type Thresholds={hr:number;ftp:number};
function MetricsStrip({w,m,ftp}:{w:Session;m:Performance;ftp:number}){
  const {intensity,tss}=powerStats(m,ftp,w.minutes);
  const volume=m.sets&&m.reps&&m.weight!=null?m.sets*m.reps*m.weight:null;
  const fields:[string,string|number|undefined,string][]=
    w.sport==="Cycling"?[
      ["NP",m.np,"W"],["IF",intensity?.toFixed(2),""],["TSS",tss?.toFixed(1),""],
      ["Avg watts",m.watts,"W"],["Max watts",m.maxWatts,"W"],
    ]:w.sport==="Strength"?[
      ["Total volume",volume?.toLocaleString("en-US"),"kg"],["Sets",m.sets,""],["Reps / set",m.reps,""],
      ["Weight",m.weight,"kg"],["Total reps",m.sets&&m.reps?m.sets*m.reps:undefined,""],
    ]:[
      ["Pace",pace(w),"/km"],["Cadence",m.cadence,w.source==="Wahoo"?"rpm":"spm"],
      ["Distance",w.km?.toFixed(1),"km"],["Avg HR",w.bpm??undefined,"bpm"],["Energy",w.kcal??undefined,"kcal"],
    ];
  return <div className="pro-stats" data-in>{fields.map(([label,value,unit])=>
    <div key={label}><span>{label}</span><b>{value??"—"} <small>{unit}</small></b></div>)}</div>;
}

function Zones({seconds,threshold,power=false}:{seconds:Record<number,number>;threshold:number;power?:boolean}){
  const counts=zoneTimes(seconds,threshold,power);
  const total=counts.reduce((a,b)=>a+b,0);
  const Icon=power?Zap:HeartPulse;
  return <div className="pro-zone" data-line={power?1:0}>
    <h4><Icon size={15}/>{power?"Power":"Heart rate"}</h4>
    {!total?<p>No samples recorded.</p>:
      !threshold?<p>Set {power?"FTP":"max HR"} to calculate zones.</p>:counts.map((v,i)=>
        <div key={i} className="pro-zone-line">
          <span>Z{i+1}</span><i><em style={{width:100*v/total+"%",opacity:.46+.135*i}}/></i>
          <b>{v>0&&v<60?v+"s":Number((v/60).toFixed(1))+"m"}</b>
        </div>)}
  </div>;
}

export function AnalysisDrawer({workout:w,paused,close}:{workout:Session;paused:boolean;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  const [details,setDetails]=useState<Telemetry|null>(()=>w.source==="Demo"?demoTelemetry(w):null);
  const [status,setStatus]=useState(w.source==="Wahoo"?"Loading Wahoo recording…":"");
  const [thresholds,setThresholds]=useState<Thresholds>(()=>read<Thresholds>(zoneKey)??{hr:0,ftp:0});
  useEffect(()=>watchRecords(key=>{
    if(key===zoneKey)setThresholds(read<Thresholds>(zoneKey)??{hr:0,ftp:0});
  }),[]);
  const [editing,setEditing]=useState(false);
  const [temporary,setTemporary]=useState(false);
  const [retry,setRetry]=useState(0);
  const m=useMemo(()=>({...w.metrics,...details?.metrics}),[w,details]);
  const hr=thresholds.hr||(w.source==="Demo"?190:0);
  const ftp=thresholds.ftp||m.ftp||(w.source==="Demo"?255:0);
  const recorded=details?.minutes.some(p=>p.hr!=null||p.power!=null);
  useEffect(()=>{
    if(w.source!=="Wahoo")return;
    const controller=new AbortController();
    fetch("/api/sync/workout?id="+encodeURIComponent(w.id.slice(6)),{cache:"no-store",signal:controller.signal})
      .then(async res=>{
        if(!res.ok)throw Error();
        const data=res.status===204?null:await res.json();
        if(controller.signal.aborted)return;
        setDetails(data);setStatus("");
      }).catch(()=>{if(!controller.signal.aborted)setStatus("Wahoo recording unavailable.")});
    return ()=>controller.abort();
  },[w,retry]);
  useLayoutEffect(()=>{
    const el=ref.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  useLayoutEffect(()=>{
    if(paused)return;
    const ctx=gsap.context(()=>{
      gsap.timeline({defaults:{ease:"power3.out",clearProps:"transform,opacity,visibility"}})
        .from(ref.current,{xPercent:100,duration:.56})
        .from("[data-in]",{autoAlpha:0,y:18,duration:.55,stagger:.075},.15);
    },ref);
    return ()=>ctx.revert();
  },[paused]);
  useLayoutEffect(()=>{
    if(paused||!details)return;
    const ctx=gsap.context(()=>{
      const bars=ref.current!.querySelectorAll(".pro-zone em");
      if(bars.length)gsap.from(bars,{scaleX:0,duration:.68,ease:"power3.out",stagger:.036,delay:.24,clearProps:"transform"});
    },ref);
    return ()=>ctx.revert();
  },[details,paused,hr,ftp]);
  return <dialog ref={ref} className="pro-drawer" onCancel={close} onClick={e=>{if(e.target===ref.current)close()}} aria-labelledby="analysis-name">
    <div className="pro-inner">
      <div className="pro-top" data-in>
        <span><Activity size={17}/>Workout analysis</span>
        <button className="mini" onClick={close} aria-label="Close analysis"><X size={20}/></button>
      </div>
      <div className="pro-intro" data-in>
        <h2 id="analysis-name">{w.name}</h2>
        <p>{new Date(w.start).toLocaleString("en-US",{weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}
          {" · "}{w.sport} · {duration(w.minutes)}{w.km!=null?" · "+w.km.toFixed(1)+" km":""} · {w.source}</p>
      </div>
      <MetricsStrip w={w} m={m} ftp={ftp}/>
      <section className="pro-panel pro-live" data-in>
        <div className="h-row"><h3>Performance</h3><small>{recorded?"1 min averages":"Session summary"}</small></div>
        {recorded&&details?<TelemetryChart minutes={details.minutes}/>:<>
          <p role="status">{status||"No minute samples in this workout. Only recorded totals are available."}</p>
          <p>Avg HR {w.bpm??"—"} bpm · {w.kcal??"—"} kcal · {duration(w.minutes)}</p>
          {status.includes("unavailable")&&<button className="h-action" onClick={()=>{setStatus("Loading Wahoo recording…");setRetry(r=>r+1)}}>Retry</button>}
        </>}
      </section>
      <div className="pro-bottom" data-in>
        <section className="pro-panel pro-zones">
          <div className="h-row"><h3>Time in zones</h3>
            <button className="mini" aria-expanded={editing} aria-label="Zone settings" onClick={()=>setEditing(!editing)}><SlidersHorizontal size={17}/></button>
          </div>
          {editing&&<form className="pro-edit" onSubmit={e=>{
            e.preventDefault();
            const data=new FormData(e.currentTarget);
            const next={hr:Number(data.get("hr")),ftp:Number(data.get("ftp"))};
            try{writeRecord(zoneKey,next)}catch{setTemporary(true)}
            setThresholds(next);setEditing(false);
          }}>
            <label>Max HR<input type="number" min="60" max="300" name="hr" defaultValue={thresholds.hr||""} placeholder="bpm"/></label>
            <label>FTP<input type="number" min="1" max="1500" name="ftp" defaultValue={thresholds.ftp||""} placeholder="W"/></label>
            <button className="h-action">Save</button>
            <p>HR cutoffs 60 / 70 / 80 / 90% of maximum. Power cutoffs 55 / 75 / 90 / 105% of FTP. Recorded IF and TSS take priority.</p>
          </form>}
          <div className="pro-bars">
            <Zones seconds={details?.hrSeconds??{}} threshold={hr}/>
            <Zones seconds={details?.powerSeconds??{}} threshold={ftp} power/>
          </div>
          <p>{temporary?"Temporary · ":""}Max HR {hr||"—"} bpm · FTP {ftp||"—"} W</p>
        </section>
        <section className="pro-panel pro-targets">
          <div className="h-row"><h3>Muscle focus</h3><ScanLine size={17}/></div>
          <div><HeatMap targets={w.targets}/><HeatMap targets={w.targets} rear/></div>
          <p>{w.targets.length?(w.source==="Wahoo"?"Estimated · ":"")+w.targets.join(" · "):"No targets logged"}</p>
        </section>
      </div>
    </div>
  </dialog>;
}
