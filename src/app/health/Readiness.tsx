import { Activity, ArrowUpRight, Info } from "lucide-react";
import { dateKey, offsetDate } from "../model";
import { band, duration, type Session, type Vitals, type Vital } from "./data";

function average(values:(Vital|undefined)[]){
  const valid=values.filter((v):v is number=>v!=null&&Number.isFinite(v));
  return valid.length?valid.reduce((a,b)=>a+b,0)/valid.length:null;
}

// Form compares yesterday's chronic and acute loads. Keep the input unit
// consistent across the entire window when some sessions lack a TSS.
function trainingLoad(date:Date,sessions:Session[]) {
  const start=offsetDate(date,-179);
  start.setHours(0,0,0,0);
  const end=offsetDate(date,1).setHours(0,0,0,0);
  const history=sessions.filter(w=>Date.parse(w.start)>=+start&&Date.parse(w.start)<end);
  const proxy=history.some(w=>w.metrics?.tss==null);
  const totals=new Map<string,number>();
  for(const w of history){
    const key=dateKey(new Date(w.start));
    totals.set(key,(totals.get(key)??0)+(proxy?w.minutes:w.metrics!.tss!));
  }
  const loads=Array.from({length:180},(_,i)=>totals.get(dateKey(offsetDate(start,i)))??0);
  let chronic=0,acute=0,seen=0;
  const form:Vital[]=[],ratio:Vital[]=[];
  for(const load of loads){
    form.push(seen?chronic-acute:null);
    if(load&&!seen) {
      chronic=acute=load/7;
    }
    if(load||seen)seen++;
    chronic+=(load-chronic)/42;
    acute+=(load-acute)/7;
    ratio.push(chronic>0?acute/chronic:null);
  }
  return {form:form.slice(-14),ratio:ratio.slice(-14),proxy};
}

export function Readiness({date,v,sessions,open,demo}:{date:Date;v:Vitals;sessions:Session[];open:()=>void;demo:boolean}) {
  const days=Array.from({length:14},(_,i)=>offsetDate(date,i-13));
  const rows=days.map(d=>v.trend?.find(t=>dateKey(new Date(t.wake))===dateKey(d)));
  const baseline=(key:"hrv"|"rhr"|"sleep"|"debt")=>average(rows.slice(0,-1).map(r=>r?.[key]));
  const {form,ratio,proxy}=trainingLoad(date,sessions);
  const number=(n:Vital,unit="")=>n==null?"—":Math.round(n)+unit;
  const time=(n:Vital)=>n==null?"—":duration(Math.round(n));
  const decimal=(n:Vital)=>n==null?"—":n.toFixed(2);
  const metrics=[
    ["HRV",number(v.hrv," ms"),number(baseline("hrv")," ms")],
    ["Resting HR",number(v.rhr," bpm"),number(baseline("rhr")," bpm")],
    ["Sleep",time(v.asleepMinutes??(v.stages?v.stages.slice(1).reduce((a,b)=>a+b,0):null)),time(baseline("sleep"))],
    ["Sleep debt",time(v.debt??null),time(baseline("debt"))],
    ["Form (TSB)",number(form[13]),number(average(form.slice(0,-1)))],
    ["Load ratio",decimal(ratio[13]),decimal(average(ratio.slice(0,-1)))]
  ];
  const note="Baseline averages available days before today in this 14-day window. Form uses yesterday’s 42-day minus 7-day weighted load. Ratio compares current 7-day to 42-day load. "+(proxy?"Estimated from active minutes because TSS is incomplete.":"Based on recorded TSS.");
  const value=v.recovery;
  return <div data-h-in><section className="card athlete-card readiness">
    <div className="h-row"><h2><Activity/>Readiness &amp; recovery</h2>
      <button className="ath-link" onClick={open}>Sleep <ArrowUpRight/></button></div>
    <div className="ath-vitals">
      <div className="ath-score">
        <div className="ath-ring">
          <svg viewBox="0 0 160 160" fill="none" aria-hidden>
            <circle cx="80" cy="80" r="74" stroke="currentColor" opacity=".42" pathLength="120" strokeWidth="4" strokeDasharray=".42 1.58"/>
            <circle cx="80" cy="80" r="64" stroke="#ffffff18" strokeWidth="10"/>
            <circle cx="80" cy="80" r="64" stroke="currentColor" strokeWidth="10" strokeLinecap="round" pathLength="100"
              transform="rotate(-90 80 80)" strokeDasharray={(value??0)+" 100"} opacity={value?1:0}/>
          </svg>
          <strong>{value??"—"}<small>/ 100</small></strong>
        </div>
        <b>{band(value)}</b><small>{demo?"Sample data":v.wake?"WHOOP":"Awaiting WHOOP"}</small>
      </div>
      <div className="ath-table">
        <div><span>Metric</span><span>Today</span><span>Baseline</span></div>
        {metrics.map(([key,now,base])=><div key={key}><span>{key}</span><b>{now}</b><span>{base}</span></div>)}
      </div>
    </div>
    <div className="ath-baseline" data-detail={note} tabIndex={0}><Info size={14}/>{proxy?"Estimated load from active minutes":"Load from recorded TSS"} · Baseline details</div>
    <div className="h-row ath-caption"><b>Last 14 days</b><span>Recovery / 100</span></div>
    <div className="ath-bars">{days.map((day,i)=>{
      const score=i===13?value:rows[i]?.recovery;
      const detail=day.toLocaleDateString("en-US",{month:"short",day:"numeric"})+" · "+(score==null?"No recovery score":score+" / 100");
      return <div tabIndex={0} key={i} data-detail={detail} aria-label={detail}>
        <div><i data-blank={score==null} style={{height:(score??0)+"%"}}/></div>
        <span>{day.getDate()}</span></div>;
    })}</div>
  </section></div>;
}
