import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { counted, dateKey, offsetDate, type Day } from "./model";
import { calendarDate, inputDate } from "./finance/ledger";

type Props={date:Date;today:Date;select:(day:Date)=>void};
const label=new Intl.DateTimeFormat("en-US",{weekday:"short",month:"short",day:"numeric",year:"numeric"});
export function dayName(date:Date,today:Date){
  if(dateKey(date)===dateKey(today))return "Today";
  if(dateKey(date)===dateKey(offsetDate(today,-1)))return "Yesterday";
  if(dateKey(date)===dateKey(offsetDate(today,1)))return "Tomorrow";
  return date.toLocaleDateString("en-US",{weekday:"long"});
}

export function DayNavigation({date,today,select}:Props){
  return <div className="date day-nav">
    <label className="day-picker" title="Choose date">
      <CalendarDays size={16}/><time dateTime={inputDate(date)} aria-live="polite">{label.format(date)}</time>
      <input type="date" aria-label="Choose date" min="1000-01-01" max="9999-12-31" value={inputDate(date)}
        onClick={event=>{try{event.currentTarget.showPicker?.()}catch{/* Native picker on touch devices. */}}}
        onChange={event=>{if(event.target.value && event.target.validity.valid)select(calendarDate(event.target.value))}}/>
    </label>
    <div className="day-step">
      <button aria-label="Previous day" onClick={()=>select(offsetDate(date,-1))}><ChevronLeft size={17}/></button>
      <button onClick={()=>select(today)} aria-label="Jump to today">Today</button>
      <button aria-label="Next day" onClick={()=>select(offsetDate(date,1))}><ChevronRight size={17}/></button>
    </div>
  </div>;
}

export function WeekStrip({date,today,select,week,days,open}:Props & {
  week:Date[];days:Record<string,Day>;open:()=>void;
}){
  return <section className="card day-strip">
    <div className="flex items-center justify-between">
      <h2>{week.some(d=>dateKey(d)===dateKey(today))?"This week":"Week overview"}</h2>
      <button className="strip-open" onClick={open}>Planner <ChevronRight size={14}/></button>
    </div>
    <div className="strip-days">{week.map(d=>{
      const key=dateKey(d);
      const tasks=days[key]?.tasks.filter(counted)??[];
      const done=tasks.filter(t=>t.done).length;
      const title=label.format(d)+" · "+done+" of "+tasks.length+" tasks done";
      return <button key={key} title={title} aria-label={title} aria-pressed={key===dateKey(date)}
        aria-current={key===dateKey(today)?"date":undefined} onClick={()=>select(d)}>
        <span>{d.toLocaleDateString("en-US",{weekday:"narrow"})}</span>
        <b>{d.getDate()}</b>
        <i data-busy={tasks.length>0}><em style={{transform:"scaleX("+(done/(tasks.length||1))+")"}}/></i>
      </button>;
    })}</div>
  </section>;
}
