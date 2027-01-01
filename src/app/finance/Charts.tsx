import { useMemo, useState } from "react";
import { ChartNoAxesCombined, ArrowDownUp, ChartPie } from "lucide-react";
import { offsetDate, weekDates } from "../model";
import { closingBalances, monthKey, shortDate, fullDate, type Ledger } from "./ledger";
import { useCurrency } from "./Currency";

type Props = { date:Date; ledger:Ledger };
const month = new Intl.DateTimeFormat("en-US",{month:"short"});

function Axis({min,max}:{min:number;max:number}) {
  const values=Array.from({length:5},(_,i)=>Math.round(max-(max-min)*i/4));
  const {money,compact}=useCurrency();
  const labels=values.map(compact);
  const exact=max-min<400 || new Set(labels).size!==labels.length;
  return <div className="cash-axis" aria-hidden>
    {values.map((value,i)=><span key={i}>{exact?money(value):labels[i]}</span>)}
  </div>;
}

function balanceSeries(date:Date,ledger:Ledger,range:number) {
  const points=closingBalances(date,ledger,range);
  const values=points.map(p=>p.value);
  const lowest=Math.min(...values),highest=Math.max(...values);
  const step=Math.max(1,10**Math.floor(Math.log10(Math.max(1,highest-lowest)/4)));
  const min=highest===lowest?lowest-200:Math.floor(lowest/step)*step-step;
  const max=highest===lowest?highest+200:Math.max(min+4,Math.ceil(highest/step)*step+step);
  const coords=points.map(({value})=>100*(max-value)/(max-min));
  // Horizontal tangents stop the curve overshooting real closing balances.
  const width=600/(range-1);
  let path="M0 "+coords[0];
  for(let i=1;i<range;i++) {
    const mid=width*(i-.5);
    path+=" C"+mid+" "+coords[i-1]+" "+mid+" "+coords[i]+" "+width*i+" "+coords[i];
  }
  return {points,path,coords,min,max};
}

export function BalanceChart({date,ledger}:Props) {
  const {money}=useCurrency();
  const [range,setRange]=useState(30);
  const [cursor,setCursor]=useState<number|null>(null);
  const {points,path,coords,min,max}=useMemo(()=>balanceSeries(date,ledger,range),[date,ledger,range]);
  const index=cursor??range-1;
  const detail=fullDate.format(points[index].day)+" · "+money(points[index].value);
  return <section className="f-tile"><div className="card cash-chart">
    <div className="f-row">
      <h2><ChartNoAxesCombined/>Balance over time</h2>
      <div className="f-switch">{[7,30,90].map(n=><button key={n} aria-pressed={range===n}
        onClick={()=>{setCursor(null);setRange(n);}}>{n} days</button>)}</div>
    </div>
    <div className="cash-plot">
      <Axis min={min} max={max}/>
      <div className="cash-series" onPointerLeave={()=>setCursor(null)}
        onPointerMove={e=>{
          const bounds=e.currentTarget.getBoundingClientRect();
          setCursor(Math.round(Math.max(0,Math.min(1,(e.clientX-bounds.left)/bounds.width))*(range-1)));
        }}>
        <svg key={range} viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden>
          <defs><linearGradient id="balance-fill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".4"/><stop offset="1" stopColor="currentColor" stopOpacity=".01"/>
          </linearGradient></defs>
          <path d={path+" L600 100 H0 Z"} fill="url(#balance-fill)"/>
          <path d={path} stroke="currentColor" fill="none" strokeWidth="2.6" vectorEffect="non-scaling-stroke"/>
        </svg>
        <span className="cash-marker" style={{left:100*index/(range-1)+"%",top:coords[index]+"%"}}/>
        {cursor!==null && <span className="cash-readout" style={{left:Math.max(0,Math.min(100,index*100/(range-1)))+"%",
          transform:"translateX(-"+index*100/(range-1)+"%)"}}>{detail}</span>}
        <input type="range" min={0} max={range-1} aria-label="Daily closing balance" aria-valuetext={detail}
          value={index} onChange={e=>setCursor(e.target.valueAsNumber)} onBlur={()=>setCursor(null)}
          onFocus={()=>setCursor(index)}/>
        <div className="cash-labels">{[0,1,2,3,4].map(i=>
          <span key={i}>{shortDate.format(points[Math.round(i*(range-1)/4)].day)}</span>)}</div>
      </div>
    </div>
  </div></section>;
}

function cashFlow(date:Date,ledger:Ledger,weekly:boolean,money:(value:number)=>string) {
  const monday=weekDates(date)[0];
  return Array.from({length:6},(_,i)=>{
    const start=weekly?offsetDate(monday,(i-5)*7):new Date(date.getFullYear(),date.getMonth()+i-5,1,12);
    const length=weekly?7:new Date(start.getFullYear(),start.getMonth()+1,0).getDate();
    let income=0,spent=0;
    for(let j=0;j<length;j++){
      const day=ledger.day(offsetDate(start,j));
      income+=day.income;
      spent+=day.spent;
    }
    return {label:weekly?shortDate.format(start):month.format(start),income,spent,
      detail:fullDate.format(start)+" – "+fullDate.format(offsetDate(start,length-1))+" · In "+money(income)+" · Out "+money(spent)};
  });
}

export function FlowChart({date,ledger}:Props) {
  const [weekly,setWeekly]=useState(false);
  const {money}=useCurrency();
  const groups=useMemo(()=>cashFlow(date,ledger,weekly,money),[date,ledger,weekly,money]);
  const peak=Math.max(1,...groups.flatMap(g=>[g.income,g.spent]));
  const unit=Math.max(1,10**Math.floor(Math.log10(peak/4)));
  const max=Math.ceil(peak/(4*unit))*4*unit;
  return <section className="f-tile"><div className="card cash-chart">
    <div className="f-row">
      <h2><ArrowDownUp/>Money In &amp; Out</h2>
      <div className="f-switch">{["Weekly","Monthly"].map((period,i)=><button key={period}
        aria-pressed={weekly===(i===0)} onClick={()=>setWeekly(i===0)}>{period}</button>)}</div>
    </div>
    <div className="cash-key"><span>Income</span><span>Expenses</span></div>
    <div className="cash-plot">
      <Axis min={0} max={max}/>
      <div className="cash-bars" key={String(weekly)}>
        {groups.map(({label,income,spent,detail})=><div key={label} tabIndex={0} role="img" aria-label={detail} data-detail={detail}>
          {[income,spent].map((amount,i)=><span key={i} data-zero={!amount} style={{height:amount/max*100+"%"}}/>)}
          <small>{label}</small>
        </div>)}
      </div>
    </div>
  </div></section>;
}

export function Spending({date,ledger}:Props) {
  const {money}=useCurrency();
  const amounts=new Map<string,number>();
  for(const entry of ledger.entries) {
    if(entry.kind==="Expense" && monthKey(entry.date)===monthKey(date)){
      amounts.set(entry.category,(amounts.get(entry.category)??0)+entry.amount);
    }
  }
  const sorted=[...amounts].sort((a,b)=>b[1]-a[1]);
  const total=sorted.reduce((sum,[,amount])=>sum+Math.max(0,amount),0);
  return <section className="f-tile"><div className="card">
    <h2><ChartPie/>Monthly spending by category</h2>
    <div className="f-list">
      {!sorted.length && <p className="f-empty">No expenses this month</p>}
      {sorted.map(([category,amount])=><div className="cash-category" key={category}>
        <div className="f-row"><span dir="auto">{category}</span><b>{money(amount)}</b></div>
        <div className="f-track"><div className="f-shine" style={{width:(total?Math.max(0,amount)/total*100:0)+"%"}}/></div>
      </div>)}
    </div>
  </div></section>;
}
