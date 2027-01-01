import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ChartColumn, ChevronLeft, ChevronRight, Grid3X3, ListChecks } from "lucide-react";
import { dateKey, offsetDate, weekDates } from "../model";
import { fullDate, habits, level, review, shortDate, type Ledger } from "./ledger";
import { useCurrency } from "./Currency";

const weekdays=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const monthNames=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const phase=(n:number)=>({"--phase":(-n*1.37%5)+"s"} as CSSProperties);
const pct=(n:number)=>Math.round(n*100)+"%";
type ChartProps={week:Date[];ledger:Ledger;today:Date};
type Toggle=(date:Date, index:number)=>void;

export function Details({root,paused}:{root:RefObject<HTMLDivElement|null>;paused:boolean}) {
  const tip=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=root.current!, box=tip.current!;
    function hide(){box.hidden=true;}
    function show(event:Event){
      const cell=(event.target as HTMLElement).closest<HTMLElement>("[data-detail]");
      if(!cell) return hide();
      box.textContent=cell.dataset.detail!;
      box.hidden=false;
      const rect=cell.getBoundingClientRect();
      const x=Math.min(innerWidth-box.offsetWidth-8,Math.max(8,rect.left+(rect.width-box.offsetWidth)/2));
      const y=rect.top>box.offsetHeight+12 ? rect.top-box.offsetHeight-9 : rect.bottom+9;
      box.style.transform="translate("+x+"px,"+y+"px)";
    }
    function wave(event:MouseEvent){
      const cell=(event.target as HTMLElement).closest<HTMLButtonElement>("[data-detail]");
      if(!cell) return;
      if(!paused)cell.querySelector("i")?.animate(
        [{transform:"scale(0)",opacity:1},{transform:"scale(1.6)",opacity:0}],{duration:540,easing:"ease-out"});
      requestAnimationFrame(()=>{if(cell.isConnected && cell.matches(":hover,:focus"))show(event);});
    }
    el.addEventListener("pointerover",show);
    el.addEventListener("focusin",show);
    el.addEventListener("focusout",hide);
    el.addEventListener("pointerleave",hide);
    el.addEventListener("click",wave);
    window.addEventListener("scroll",hide,true);
    return ()=>{
      el.removeEventListener("pointerover",show);
      el.removeEventListener("focusin",show);
      el.removeEventListener("focusout",hide);
      el.removeEventListener("pointerleave",hide);
      el.removeEventListener("click",wave);
      window.removeEventListener("scroll",hide,true);
    };
  },[paused,root]);
  return createPortal(<div ref={tip} className="f-tip" role="tooltip" hidden/>,document.body);
}

export function Habits({week,ledger,today,toggle}:ChartProps & {toggle:Toggle}){
  const count=week.reduce((n,date)=>n+ledger.day(date).checks.filter(Boolean).length,0);
  const total=habits.length*7;
  return <section className="f-tile f-habits">
    <div className="card f-chart">
      <div className="f-row">
        <div><h2><ListChecks/>Habits &amp; bills</h2>
          <p><b>{count}</b> of {total} completed</p></div>
        <div className="f-ring" style={{"--fill":pct(count/total)} as CSSProperties}>{pct(count/total)}</div>
      </div>
      <div className="f-columns">
        {week.map((date,i)=>{
          const checks=ledger.day(date).checks;
          return <div className="f-column" key={i} data-today={dateKey(today)===dateKey(date)}>
            <span>{pct(checks.filter(Boolean).length/habits.length)}</span>
            <div className="f-stack">{habits.map((name,j)=>{
              const detail=shortDate.format(date)+" · "+name+(checks[j]?" ✓":"");
              return <button key={j} className="f-cell f-block" style={phase(i*8+j)}
                data-level={checks[j]?4:0} data-detail={detail} aria-label={detail}
                aria-pressed={checks[j]} onClick={()=>toggle(date,j)}><i/></button>;
            })}</div>
            <small>{weekdays[i]}</small>
          </div>;
        })}
      </div>
    </div>
  </section>;
}

export function Weekly({week,ledger,today}:ChartProps) {
  const {money,compact,display}=useCurrency();
  const [saved,setSaved]=useState(false);
  const amounts=week.map(d=>ledger.day(d)[saved?"saved":"spent"]);
  const max=Math.max(1,...amounts);
  return <section className="f-tile f-weekly">
    <div className="card f-chart">
      <div className="f-row">
        <div><h2><ChartColumn/>Weekly flow</h2>
          <p><b>{money(amounts.reduce((a,b)=>a+b,0))}</b> {saved?"saved":"spent"}</p></div>
        <div className="f-switch">{["Spending","Savings"].map((label,i)=>
          <button key={label} aria-pressed={saved===!!i} onClick={()=>setSaved(!!i)}>{label}</button>)}</div>
      </div>
      <div className="f-columns f-bars">
        {week.map((date,i)=>{
          const value=amounts[i];
          const detail=shortDate.format(date)+" · "+money(value)+(saved?" saved":" spent");
          return <div className="f-column" key={i} data-today={dateKey(today)===dateKey(date)}>
            <div className="f-rail">
              <div className="f-bar" style={phase(i)}>
                <div className="f-height" style={{height:pct(value/max)}}>
                  <span>{display(value)>=1000 ? compact(value):money(value)}</span>
                  <button className="f-cell f-shine" data-empty={value===0} data-detail={detail} aria-label={detail}><i/></button>
                </div>
              </div>
            </div>
            <small>{weekdays[i]}</small>
          </div>;
        })}
      </div>
    </div>
  </section>;
}

export function Discipline({today,ledger,toggle}:{today:Date;ledger:Ledger;toggle:Toggle}) {
  const {money}=useCurrency();
  return <YearGrid today={today} title="Financial discipline" unit="of saving" describe={d=>{
    const day=ledger.day(d);
    const detail=money(day.saved)+" saved · "+day.checks.filter(Boolean).length+
      "/"+habits.length+" habits · "+(day.checks[review]?"Reviewed ✓":"Mark reviewed");
    return {detail,intensity:level(day),pressed:day.checks[review],count:day.saved>0};
  }} select={d=>toggle(d,review)}/>;
}

export function YearGrid({today,title,unit,describe,select,yearChanged}:{
  today:Date;title:string;unit:string;
  describe:(date:Date)=>{detail:string;intensity:number;pressed?:boolean;count:boolean};
  select?:(date:Date)=>void;
  yearChanged?:(year:number)=>void;
}) {
  const [offset,setOffset]=useState(0);
  const year=today.getFullYear()+offset;
  useEffect(()=>yearChanged?.(year),[year,yearChanged]);
  const start=new Date(year,0,1,12);
  const first=weekDates(start)[0];
  const lead=(start.getDay()+6)%7;
  const n=new Date(year,1,29).getMonth()===1?366:365;
  const columns=Math.ceil((n+lead)/7);
  const scroll=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=scroll.current!;
    function centerMonth(){
      el.scrollLeft=(el.scrollWidth-el.clientWidth)*(offset===0?today.getMonth()/11:0);
    }
    centerMonth();
    const observer=new ResizeObserver(centerMonth);
    observer.observe(el);
    return ()=>observer.disconnect();
  },[offset,today]);
  const dates=Array.from({length:n},(_,i)=>offsetDate(first,i+lead));
  const cells=dates.map(describe);
  const count=cells.filter(c=>c.count).length;
  return <section className="f-tile f-discipline">
    <div className="card">
      <div className="f-row">
        <h2><Grid3X3/>{title}</h2>
        <div className="f-navigate">
          <button onClick={()=>setOffset(offset-1)} aria-label="Previous year"><ChevronLeft/></button>
          {year}
          <button disabled={!offset} onClick={()=>setOffset(offset+1)} aria-label="Next year"><ChevronRight/></button>
        </div>
      </div>
      <div className="f-calendar" ref={scroll}>
        <div className="f-year" style={{"--columns":columns} as CSSProperties}>
          <div className="f-months">{monthNames.map((m,i)=><span key={m}
            style={{gridColumn:Math.floor((lead+dates.findIndex(d=>d.getMonth()===i))/7)+1}}>{m}</span>)}</div>
          <div className="f-weekdays">{weekdays.map((d,i)=><span key={d}>{i%2===0?d:""}</span>)}</div>
          <div className="f-pixels" onKeyDown={event=>{
            const move:Record<string,number>={ArrowRight:7,ArrowLeft:-7,ArrowUp:-1,ArrowDown:1};
            if(!move[event.key])return;
            event.preventDefault();
            const buttons=event.currentTarget.children;
            const current=Array.prototype.indexOf.call(buttons,event.target);
            (buttons[current+move[event.key]] as HTMLButtonElement|undefined)?.focus();
          }}>
            {dates.map((d,i)=>{
              const cell=cells[i];
              const detail=fullDate.format(d)+" · "+cell.detail;
              return <button className="f-cell f-pixel" key={i} data-level={cell.intensity}
                tabIndex={(offset===0 ? dateKey(d)===dateKey(today) : i===0) ? 0 : -1}
                data-today={dateKey(d)===dateKey(today)} aria-label={detail} data-detail={detail}
                aria-pressed={cell.pressed} onClick={()=>select?.(d)}
                style={{...phase(i),gridRow:i===0?lead+1:undefined}}><i/></button>;
            })}
            <canvas aria-hidden/>
          </div>
        </div>
      </div>
      <div className="f-row f-legend">
        <span>{count} {count===1?"day":"days"} {unit}</span>
        <div>Less {[0,1,2,3,4].map(n=><i data-level={n} key={n}/>)} More</div>
      </div>
    </div>
  </section>;
}
