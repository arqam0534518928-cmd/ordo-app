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

function Traces({lines,labels}:{lines:Line[];labels:string[]}){
  const n=labels.length;
  const [position,setPosition]=useState<number|null>(null);
  const [off,toggle]=useState<number|null>(null);
  const plots=useMemo(()=>lines.map(geometry),[lines]);
  const index=Math.min(n-1,position??Math.floor(n*.5));
  const pct=(i:number)=>100*i/Math.max(n-1,1)+"%";
  const text=lines.map(l=>l.name+" "+(l.values[index]??"—")+" "+l.unit).join(", ");
  const ticks=Array.from({length:Math.min(n,5)},(_,i)=>Math.round(i*(n-1)/(Math.min(n,5)-1||1)));
  function seek(e:React.PointerEvent<HTMLDivElement>){
    const box=e.currentTarget.getBoundingClientRect();
    setPosition(Math.max(0,Math.min(n-1,Math.round((e.clientX-box.left)/box.width*(n-1)))));
  }
  return <div className="pro-chart">
    <div className="pro-legend">
      {lines.map((l,i)=><button key={l.name} data-line={i} disabled={!plots[1-i]||!plots[i]}
        aria-pressed={off!==i} onClick={()=>toggle(off===i?null:i)}>
        <i/>{l.name} <b>{l.values[index]??"—"}</b> {l.unit}</button>)}
      <span>{labels[index]}</span>
    </div>
    <div className="pro-plot" role="slider" aria-label="Workout minute" tabIndex={0}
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
        {plots.map((p,i)=>p&&off!==i&&p.ys.map((y,j)=>y!==null&&p.ys[j-1]==null&&p.ys[j+1]==null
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

// Each run closes at its own baseline so a missing night never reads as zero.
function trendPaths(values:Vital[]){
  let line="",area="",run="",start=0;
  values.forEach((y,i)=>{
    if(y==null)return;
    const x=i*100;
    if(values[i-1]==null){
      start=x;
      run="M"+x+" "+y;
    }else run+=" C"+(x-52)+" "+values[i-1]+" "+(x-48)+" "+y+" "+x+" "+y;
    if(values[i+1]==null){
      line+=run;
      area+=run+" L"+x+" 100 L"+start+" 100 Z";
    }
  });
  return {line,area};
}

export function RecoveryTrend({date,trend}:{date:Date;trend:Trend[]}){
  const [selected,select]=useState<number|null>(null);
  const ref=useRef<HTMLDivElement>(null);
  const days=Array.from({length:7},(_,i)=>offsetDate(date,i-6));
  const week=days.map(day=>trend.find(d=>dateKey(new Date(d.wake))===dateKey(day)));
  const max=Math.max(100,Math.ceil(Math.max(...week.map(d=>d?.hrv??0))/20)*20);
  const recovery=week.map(d=>d?.recovery==null?null:100-d.recovery);
  const hrv=week.map(d=>d?.hrv==null?null:100-100*d.hrv/max);
  const area=trendPaths(recovery);
  const line=trendPaths(hrv);
  const format=(value:Vital|undefined,unit:string)=>value==null?"—":value+unit;
  const label=(i:number)=>days[i].toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
  const active=selected==null?null:week[selected];
  useLayoutEffect(()=>{
    const el=ref.current;
    if(!el || el.closest(".still") || matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const ctx=gsap.context(()=>{
      gsap.timeline({defaults:{ease:"power3.out",clearProps:"transform,opacity"}})
        .from(".trend-curves",{opacity:0,y:10,duration:.6})
        .from(".trend-point",{opacity:0,scale:.4,stagger:.025,duration:.32},.1);
    },el);
    return ()=>ctx.revert();
  },[area.line,line.line]);
  return <section className="card h-panel h-trend">
    <div className="h-row trend-title"><h2>7-day recovery &amp; HRV</h2>
      <div><span>Recovery %</span><span>HRV (ms)</span></div>
    </div>
    <div className="trend-plot" ref={ref} onPointerLeave={e=>{if(e.pointerType==="mouse")select(null)}}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))select(null)}}
      onKeyDown={e=>{
        if(e.key==="Escape")select(null);
        if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
          const next=(selected??0)+(e.key==="ArrowLeft"?-1:1);
          ref.current?.querySelectorAll("button")[next]?.focus();
        }
      }}>
      {[0,25,50,75,100].map(t=><div key={t} className="trend-rule" style={{top:t+"%"}} aria-hidden>
        <span>{100-t}</span><span>{max*(100-t)/100}</span>
      </div>)}
      <svg className="trend-curves" aria-hidden viewBox="0 0 600 100" preserveAspectRatio="none">
        <defs><linearGradient id="recovery-fill" x1="0" x2="0" y1="0" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--tone-base,#ff861b)" stopOpacity=".44"/><stop offset="1" stopColor="var(--tone-base,#ff7200)" stopOpacity=".015"/>
        </linearGradient></defs>
        <path d={area.area} fill="url(#recovery-fill)"/>
        <path d={area.line} fill="none" stroke="var(--tone-soft,#ff891d)" strokeWidth="3" vectorEffect="non-scaling-stroke"/>
        <path d={line.line} fill="none" stroke="#e1d9ce" strokeWidth="1.7" strokeDasharray="5 4" vectorEffect="non-scaling-stroke"/>
      </svg>
      {!week.some(Boolean)&&<span className="trend-empty">No scored nights this week</span>}
      {days.map((d,i)=><button key={i} style={{left:i*100/6+"%"}} data-selected={selected===i}
        aria-label={label(i)+", Recovery "+format(week[i]?.recovery,"%")+", HRV "+format(week[i]?.hrv," ms")+", Resting HR "+format(week[i]?.rhr," bpm")}
        onPointerEnter={()=>select(i)} onFocus={()=>select(i)} onClick={()=>select(i)}>
        {[recovery[i],hrv[i]].map((v,k)=>v!=null&&<i key={k} className="trend-point" data-series={k} style={{top:v+"%"}}/>)}
        <span>{d.toLocaleDateString("en-US",{weekday:"short"})}</span>
      </button>)}
      {selected!==null&&<div role="tooltip" className="trend-tip"
        style={{left:"clamp(76px,"+selected*100/6+"%,100% - 76px)",top:(recovery[selected]??100)<50?"53%":"-8px"}}>
        <b>{label(selected)}</b>
        <span>Recovery <b>{format(active?.recovery,"%")}</b></span>
        <span>HRV <b>{format(active?.hrv," ms")}</b></span>
        <span>Resting HR <b>{format(active?.rhr," bpm")}</b></span>
      </div>}
    </div>
  </section>;
}
