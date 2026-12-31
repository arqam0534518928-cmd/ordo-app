import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";
import { dateKey,offsetDate } from "../model";
import type { Minute,Trend,Vital } from "./data";

export function ChartReveal({children,className}:{children:ReactNode;className:string}){
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current!;
    if(el.closest(".still") || matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const ctx=gsap.context(()=>{
      const tl=gsap.timeline({defaults:{ease:"power2.out"}});
      tl.fromTo(el,{clipPath:"inset(-40px 105% -40px -32px)"},{clipPath:"inset(-40px -32px -40px -32px)",duration:1.25,delay:.22,
        clearProps:"clipPath",immediateRender:true})
        .from(el,{y:8,opacity:.3,duration:.85,clearProps:"opacity,transform"},.22);
    },el);
    return ()=>ctx.revert();
  },[]);
  return <div className={className} ref={ref}>{children}</div>;
}

type Line={values:Vital[];name:string;unit:string};
function geometry({values}:Line){
  const valid=values.filter((v):v is number=>v!=null);
  if(!valid.length)return null;
  const step=Math.max(1,Math.ceil((Math.max(...valid)-Math.min(...valid))/4));
  const low=Math.max(0,Math.floor(Math.min(...valid)/step)*step-step);
  const high=low+step*6;
  const ys=values.map(v=>v===null?null:100-100*(v-low)/(high-low));
  const gap=600/Math.max(1,values.length-1);
  const path=ys.map((y,i)=>{
    if(y===null)return "";
    const prev=ys[i-1],x=i*gap;
    if(prev==null)return "M"+x+" "+y;
    return "C"+(x-.55*gap)+" "+prev+" "+(x-.45*gap)+" "+y+" "+x+" "+y;
  }).join(" ");
  return {ys,path,axis:[high,high-2*step,high-4*step,low]};
}

function Traces({lines,labels,recovery}:{lines:Line[];labels:string[];recovery?:Vital[]}){
  const n=labels.length;
  const [position,setPosition]=useState<number|null>(null);
  const [off,toggle]=useState<number|null>(null);
  const plots=useMemo(()=>lines.map(geometry),[lines]);
  const index=Math.min(n-1,position??(recovery?n-1:Math.floor(n*.5)));
  const pct=(i:number)=>100*i/Math.max(n-1,1)+"%";
  const text=lines.map(l=>l.name+" "+(l.values[index]??"—")+" "+l.unit).join(", ");
  const ticks=Array.from({length:Math.min(n,recovery?7:5)},(_,i)=>Math.round(i*(n-1)/(Math.min(n,recovery?7:5)-1||1)));
  function seek(e:React.PointerEvent<HTMLDivElement>){
    const box=e.currentTarget.getBoundingClientRect();
    setPosition(Math.max(0,Math.min(n-1,Math.round((e.clientX-box.left)/box.width*(n-1)))));
  }
  return <div className="pro-chart">
    <div className="pro-legend">
      {lines.map((l,i)=><button key={l.name} data-line={i} disabled={!plots[1-i]||!plots[i]}
        aria-pressed={off!==i} onClick={()=>toggle(off===i?null:i)}>
        <i/>{l.name} <b>{l.values[index]??"—"}</b> {l.unit}</button>)}
      <span>{recovery?"Recovery "+(recovery[index]??"—")+"%":labels[index]}</span>
    </div>
    <div className="pro-plot" role="slider" aria-label={recovery?"Day of week":"Workout minute"} tabIndex={0}
      aria-valuenow={index+1} aria-valuemin={1} aria-valuemax={n} aria-valuetext={labels[index]+", "+text}
      onPointerDown={seek} onPointerMove={seek}
      onKeyDown={e=>{
        const keys:Record<string,number>={ArrowRight:index+1,ArrowLeft:index-1,Home:0,End:n-1};
        if(e.key in keys){e.preventDefault();setPosition(Math.max(0,Math.min(n-1,keys[e.key])))}
      }}>
      {[0,1,2,3].map(j=><div className="pro-grid" key={j} style={{top:j*100/3+"%"}}>
        {plots.map((p,i)=>p&&off!==i&&<span key={i} data-line={i}>{p.axis[j]}</span>)}
      </div>)}
      <ChartReveal className="pro-paths">
        <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden>
          {plots.map((p,i)=>p&&off!==i&&<path key={i} d={p.path} data-line={i} stroke="currentColor" strokeWidth={i?1.8:2.6}
            vectorEffect="non-scaling-stroke" strokeLinecap="round" fill="none"/>)}
        </svg>
        {plots.map((p,i)=>p&&off!==i&&p.ys.map((y,j)=>y!==null&&(recovery||p.ys[j-1]==null&&p.ys[j+1]==null)
          ?<i key={i+"-"+j} data-line={i} style={{left:pct(j),top:y+"%"}}/>:null))}
      </ChartReveal>
      <div className="pro-cursor" style={{left:pct(index)}} aria-hidden>
        {plots.map((p,i)=>p&&p.ys[index]!=null&&off!==i&&<i key={i} data-line={i} style={{top:p.ys[index]+"%"}}/>)}
      </div>
      {ticks.map(i=><span key={i} className="pro-tick" style={{left:pct(i)}} data-lit={index===i}>{labels[i]}</span>)}
    </div>
  </div>;
}

export function TelemetryChart({minutes}:{minutes:Minute[]}){
  return <Traces lines={[
    {name:"Heart rate",unit:"bpm",values:minutes.map(p=>p.hr)},
    {name:"Power",unit:"W",values:minutes.map(p=>p.power)},
  ]} labels={minutes.map((_,i)=>(i+1)+"m")}/>;
}

export function RecoveryTrend({date,trend}:{date:Date;trend:Trend[]}){
  const days=Array.from({length:7},(_,i)=>offsetDate(date,i-6));
  const week=days.map(day=>trend.find(d=>dateKey(new Date(d.wake))===dateKey(day)));
  return <section className="card h-panel h-trend">
    <h2>7-day recovery &amp; HRV</h2>
    {week.some(Boolean)?<Traces lines={[
      {name:"HRV",unit:"ms",values:week.map(d=>d?.hrv??null)},
      {name:"Resting HR",unit:"bpm",values:week.map(d=>d?.rhr??null)},
    ]} recovery={week.map(d=>d?.recovery??null)}
      labels={days.map(day=>day.toLocaleDateString("en-US",{weekday:"short"}))}/>:
      <p>Waiting for scored WHOOP nights this week.</p>}
  </section>;
}
