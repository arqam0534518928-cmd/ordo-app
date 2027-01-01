import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { writeRecord } from "../sync/storage";
import {
  ArrowDownLeft, ArrowUpRight, CalendarCheck, CalendarDays, Check, ChevronLeft, ChevronRight,
  CircleDollarSign, Dumbbell, Goal as GoalIcon, History, Pencil, PiggyBank, Plus,
  ShieldCheck, Target, Trash2, TrendingUp, Wallet,
} from "lucide-react";
import { dateKey, offsetDate, weekDates, type Day } from "../model";
import { Details, Discipline, Habits, Weekly } from "./Grids";
import { Editor, type EditorMode } from "./Editor";
import { Counter, useFinanceMotion } from "./motion";
import { useDock } from "../motion";
import { CurrencyPicker, formatMoney, useCurrency } from "./Currency";
import { CardSummary, VirtualCard } from "./VirtualCard";
import { BalanceChart, FlowChart, Spending } from "./Charts";
import {
  precise, closingBalances, loadPlan, monthKey, noSpend, planKey, readHistory, shortDate, summarize,
  type Entry, type Goal, type Ledger, type Plan, type Transaction,
} from "./ledger";
import "./finance.css";
import "./wallet.css";
import { SampleBadge } from "../Samples";

const label=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric"});
const monthLabel=new Intl.DateTimeFormat("en-US",{month:"long"});
const tabs=["Overview","Cards","Insights","Budgets"] as const;
type Props={
  date:Date; paused:boolean; dailyBudget:number; days:Record<string,Day>;
  changeDay:(date:Date,patch:Partial<Day>)=>void;
  quick:boolean; consumed:()=>void;
};

function Trend({ledger,date}:{ledger:Ledger;date:Date}) {
  const values=closingBalances(date,ledger,30).map(point=>point.value);
  const min=Math.min(...values),range=Math.max(1,Math.max(...values)-min);
  const line=values.map((v,i)=>i*4+","+(37-31*(v-min)/range)).join(" ");
  return <svg viewBox="0 0 116 46" className="f-trend" aria-label="Balance over the past 30 days">
    <defs><linearGradient id="f-area" x1="0" x2="0" y1="0" y2="1">
      <stop stopColor="var(--tone-base,#FF7A00)" stopOpacity=".36"/><stop offset="1" stopColor="var(--tone-base,#FF7A00)" stopOpacity="0"/>
    </linearGradient></defs>
    <polygon points={"0,46 "+line+" 116,46"} fill="url(#f-area)"/>
    <polyline points={line} stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" fill="none"/>
  </svg>;
}

function Goals({goals,ledger,open}:{goals:Goal[];ledger:Ledger;open:(mode:EditorMode)=>void}) {
  const {money}=useCurrency();
  return <section className="f-tile f-goals"><div className="card">
    <div className="f-row"><h2><Target/>Financial goals</h2>
      <button className="f-link" onClick={()=>open("Add goal")}><Plus/>Add goal</button></div>
    <div className="f-list">
      {!goals.length && <button className="f-empty" onClick={()=>open("Add goal")}><GoalIcon/>Set your first savings goal</button>}
      {goals.map(goal=>{
        const saved=ledger.totals.get(goal.id)??0;
        const percent=Math.min(precise(saved)/goal.target*100,100);
        const Icon=goal.id==="example-0"?ShieldCheck:goal.id==="example-1"?Dumbbell:goal.id==="example-2"?TrendingUp:PiggyBank;
        return <div key={goal.id} className="f-goal">
          <span className="f-symbol"><Icon/></span>
          <div>
            <div className="f-row"><b dir="auto">{goal.name}</b><em>{Math.floor(percent)}%</em></div>
            <div className="f-track"><div className="f-shine" style={{width:percent+"%"}}/></div>
            <small>{money(saved)} <span>/ {money(goal.target)}</span></small>
          </div>
          <button className="f-icon" disabled={percent>=100} title={"Deposit to "+goal.name}
            aria-label={"Deposit to "+goal.name} onClick={()=>open(goal)}>{percent>=100?<Check/>:<Plus/>}</button>
        </div>;
      })}
    </div>
  </div></section>;
}

function Transactions({ledger,date,add,remove}:{ledger:Ledger;date:Date;add:()=>void;remove:(entry:Entry)=>void}) {
  const {money,code}=useCurrency();
  const [full,setFull]=useState(false);
  const exits=useRef(new Set<gsap.Context>());
  useEffect(()=>{
    const active=exits.current;
    return ()=>{active.forEach(ctx=>ctx.revert());active.clear()};
  },[]);
  function erase(row:HTMLElement,entry:Entry){
    // Animate a visual copy so the ledger and charts update on the click itself.
    if(!row.closest(".still")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
      const copy=row.cloneNode(true) as HTMLElement;
      copy.inert=true;
      copy.setAttribute("aria-hidden","true");
      const following:Element[]=[];
      for(let item=row.nextElementSibling;item && following.length<4;item=item.nextElementSibling){
        if(!item.hasAttribute("inert"))following.push(item);
      }
      const height=row.offsetHeight;
      const ctx=gsap.context(()=>{
        gsap.set(copy,{position:"absolute",top:row.offsetTop,left:row.offsetLeft,width:row.offsetWidth,
          height,pointerEvents:"none",x:0,opacity:1});
        row.parentElement!.append(copy);
        const tl=gsap.timeline({onComplete:()=>{copy.remove();exits.current.delete(ctx)}});
        tl.to(copy,{x:-28,opacity:0,duration:.19,ease:"power2.in"});
        if(following.length)tl.fromTo(following,{y:height},{y:0,duration:.28,ease:"power3.out",overwrite:"auto",clearProps:"transform"},.1);
        return ()=>copy.remove();
      });
      exits.current.add(ctx);
    }
    remove(entry);
  }
  return <section className="f-tile f-transactions"><div className="card">
    <div className="f-row"><h2><History/>Transactions</h2>
      <div className="f-row">
        {ledger.entries.length>3 && <button className="f-link f-expand" aria-expanded={full}
          onClick={()=>setFull(!full)}>{full?"Recent":"View all"}</button>}
        <button className="f-link" onClick={add}><Plus/>Add</button>
      </div>
    </div>
    <div className="f-list" key={String(full)}>
      {!ledger.entries.length && <button className="f-empty" onClick={add}><Plus/>Add your first transaction</button>}
      {ledger.entries.slice(0,full?undefined:3).map(t=>{
        const Icon=t.kind==="Savings"?PiggyBank:t.kind==="Income"?ArrowDownLeft:ArrowUpRight;
        const amount=t.kind==="Income"?t.amount:-t.amount;
        return <div className="f-entry" key={t.id} title={t.sample?"Sample transaction":t.category}>
          <span className="f-symbol"><Icon/></span>
          <div><b dir="auto">{t.category}</b><small>{t.kind} · {dateKey(date)===dateKey(t.date)?"Today":shortDate.format(t.date)}
            {t.original && (t.original.currency!==code||formatMoney(t.original.amount,code)!==money(t.amount)) &&
              " · "+formatMoney(t.original.amount,t.original.currency)}</small></div>
          <strong data-in={amount>0}>{amount>0?"+":""}{money(amount)}</strong>
          <button className="f-delete" type="button" aria-label={"Delete "+t.category+" · "+money(amount)}
            title="Delete transaction" onClick={e=>erase(e.currentTarget.parentElement!,t)}><Trash2 size={16}/></button>
        </div>;
      })}
    </div>
  </div></section>;
}

export default function Finance({date,paused,dailyBudget,days,changeDay,quick,consumed}:Props) {
  const {money}=useCurrency();
  const [tab,setTab]=useState<typeof tabs[number]>("Overview");
  const root=useFinanceMotion(paused,tab);
  const navigation=useDock(tab,true,paused);
  const [history,setHistory]=useState(readHistory);
  const records=useMemo(()=>({...history,...days}),[history,days]);
  const [notice,setNotice]=useState("");
  const [plan,setPlan]=useState<Plan>(()=>{
    try{return loadPlan(date,records);}
    catch{return {goals:[],budgets:{}};}
  });
  const [mode,open]=useState<EditorMode|null>(null);
  useEffect(()=>{if(quick){open("Add transaction");consumed();}},[quick,consumed]);
  const [offset,setOffset]=useState(0);
  useEffect(()=>{
    // Keep a personal ledger empty after its last transaction is removed.
    try {
      if(!localStorage.getItem(planKey))writeRecord(planKey,plan);
    } catch {setNotice("Storage unavailable. Changes to goals and budgets are temporary.");}
  },[plan]);
  useEffect(()=>{
    function sync(event:StorageEvent){
      if(event.key===planKey) {
        try {setPlan(loadPlan(date,records));} catch {setNotice("Could not read your saved goals.");}
      }
      if(event.key?.startsWith("ordo:day:"))setHistory(readHistory());
    }
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[date,records]);
  function update(next:Plan) {
    setPlan(next);
    try{writeRecord(planKey,next);setNotice("");}
    catch{setNotice("Storage unavailable. Changes to goals and budgets are temporary.");}
  }
  const ledger=useMemo(()=>summarize(records,plan,precise(dailyBudget*100)),[records,plan,dailyBudget]);
  const week=weekDates(offsetDate(date,offset*7));
  const chart={week,ledger,today:date};
  const weekSpend=weekDates(date).map(d=>ledger.day(d).spent);
  const monthly=monthKey(date);
  const monthDates=Array.from({length:new Date(date.getFullYear(),date.getMonth()+1,0).getDate()},(_,i)=>
    new Date(date.getFullYear(),date.getMonth(),i+1,12));
  const budget=plan.budgets[monthly]??precise(dailyBudget*100)*monthDates.length;
  const activity=monthDates.map(ledger.day);
  const card={balance:ledger.balance,budget,month:monthLabel.format(date),
    spent:activity.reduce((sum,d)=>sum+d.spent,0),
    saved:activity.reduce((sum,d)=>sum+d.saved,0),
    income:activity.reduce((sum,d)=>sum+d.income,0)};
  const left=budget-card.spent;
  const monthDays=monthDates.map(d=>d.getDate()<=date.getDate() && ledger.day(d).checks[noSpend]);
  const stats=[
    {title:"Total balance",icon:Wallet,value:ledger.balance,sub:"Available after savings",
      art:<Trend ledger={ledger} date={date}/>},
    {title:"Monthly budget left",icon:CircleDollarSign,value:left,sub:"of "+money(budget)+" · "+monthLabel.format(date),
      art:<div className="f-ring" style={{"--fill":Math.max(0,budget?left/budget*100:0)+"%"} as CSSProperties}><Pencil size={15}/></div>},
    {title:"Spent this week",icon:ArrowUpRight,value:weekSpend.reduce((a,b)=>a+b,0),
      sub:money(ledger.day(date).spent)+" today",
      art:<div className="f-spark">{weekSpend.map((v,i)=><i key={i} style={{height:Math.max(10,v/Math.max(1,...weekSpend)*100)+"%"}} data-on={!!v}/>)}</div>},
    {title:"No-spend days",icon:CalendarCheck,value:monthDays.filter(Boolean).length,sub:ledger.day(date).checks[noSpend]?"Today marked ✓":"Mark today",
      art:<div className="f-mini">{monthDays.map((v,i)=><i key={i} data-on={v}/>)}</div>},
  ];
  function toggle(d:Date,i:number){
    const old=records[dateKey(d)]?.financialChecks;
    changeDay(d,{financialChecks:{...old,[i]:!ledger.day(d).checks[i]}});
  }
  function remove(entry:Entry){
    if(entry.sample){
      update({...plan,removedSamples:[...(plan.removedSamples??[]),entry.id]});
      return;
    }
    const day=records[dateKey(entry.date)];
    if(!day)return;
    const patch:Partial<Day>={};
    if(!entry.adjustment)patch.transactions=day.transactions?.filter(t=>t.id!==entry.id);
    if(entry.kind==="Expense")patch.spent=Math.max(0,precise(day.spent*100-entry.amount))/100;
    changeDay(entry.date,patch);
  }
  function record(d:Date,t:Transaction){
    const day=records[dateKey(d)];
    changeDay(d,{transactions:[t,...(day?.transactions??[])],
      spent:precise((day?.spent??0)*100+(t.kind==="Expense"?t.amount:0))/100});
    setOffset(Math.round((+weekDates(d)[0]-+weekDates(date)[0])/604800000));
  }
  return <div className="finance-view" ref={root}>
    <header className="f-heading">
      <div>
        <div className="date flex items-center gap-2"><CalendarDays size={16}/>{label.format(date)}</div>
        <div className="f-name"><h1>Finance</h1>
          <SampleBadge/>
        </div>
      </div>
      <nav ref={navigation} className="wallet-tabs" aria-label="Finance sections">
        <span className="nav-pill" aria-hidden/>
        {tabs.map(name=><button key={name} data-active={tab===name} aria-current={tab===name?"page":undefined}
          onClick={()=>setTab(name)}>{name}</button>)}
      </nav>
      <div className="f-tools">
        <button className="f-primary" onClick={()=>open("Add transaction")}><Plus size={18}/>Add Transaction</button>
      </div>
    </header>
    <CurrencyPicker/>
    {notice && <p role="status">{notice}</p>}
    {tab==="Budgets" && <div className="f-stats">
      {stats.map(({title,icon:Icon,value,sub,art},i)=>{
        const Tag=i===1||i===3?"button":"div";
        const action=i===1 ? {"aria-label":"Edit monthly budget",onClick:()=>open("Monthly budget")} :
          i===3 ? {"aria-label":"Mark today as a no-spend day","aria-pressed":ledger.day(date).checks[noSpend],onClick:()=>toggle(date,noSpend)} : {};
        return <div className="f-tile" key={i}>
          <Tag className="card f-stat" data-long={money(value).length>10} {...action}>
            <div className="f-label"><Icon/>{title}</div>
            <strong title={i===3?undefined:money(value)}><Counter value={value} days={i===3} paused={paused}/></strong>
            <small>{sub}</small>
            <div className="f-art" aria-hidden>{art}</div>
          </Tag>
        </div>;
      })}
    </div>}
    <div className="wallet-grid" key={tab} data-section={tab}>
      {(tab==="Overview" || tab==="Cards") && <>
        <VirtualCard data={card} paused={paused}/>
        {tab==="Overview"?<BalanceChart date={date} ledger={ledger}/>:<CardSummary data={card} edit={()=>open("Monthly budget")}/>}
        <Transactions ledger={ledger} date={date} add={()=>open("Add transaction")} remove={remove}/>
        {tab==="Overview"?<FlowChart date={date} ledger={ledger}/>:<Goals goals={plan.goals} ledger={ledger} open={open}/>}
      </>}
      {tab==="Insights" && <>
        <Discipline today={date} ledger={ledger} toggle={toggle}/>
        <div className="f-navigate f-tile">
          <button aria-label="Previous week" onClick={()=>setOffset(offset-1)}><ChevronLeft/></button>
          <button title="Return to this week" onClick={()=>setOffset(0)}>{shortDate.format(week[0])} – {shortDate.format(week[6])}</button>
          <button aria-label="Next week" disabled={!offset} onClick={()=>setOffset(offset+1)}><ChevronRight/></button>
        </div>
        <Habits {...chart} toggle={toggle}/>
        <Weekly {...chart}/>
      </>}
      {tab==="Budgets" && <>
        <Goals goals={plan.goals} ledger={ledger} open={open}/>
        <Spending date={date} ledger={ledger}/>
      </>}
    </div>
    <Details root={root} paused={paused}/>
    {mode && <Editor mode={mode} date={date} close={()=>open(null)} budget={budget}
      setBudget={value=>update({...plan,budgets:{...plan.budgets,[monthly]:value}})}
      addGoal={goal=>update({...plan,goals:[goal,...plan.goals]})}
      remaining={typeof mode==="object"?mode.target-(ledger.totals.get(mode.id)??0):0}
      record={record}/>}
  </div>;
}
