import { useRef, useState, type FormEvent } from "react";
import { X, Utensils, Dumbbell, Fuel, Receipt, ShoppingBag, Wallet, BriefcaseBusiness, Gift, Plane, House, Shield, Landmark } from "lucide-react";
import { useGlass, HeroNumber, GlassSwitch } from "../DialogGlass";
import { calendarDate, cents, inputDate, precise, type Goal, type Kind, type Transaction } from "./ledger";
import { CurrencyButtons, symbols, useCurrency } from "./Currency";

export type EditorMode = "Add transaction" | "Add goal" | "Monthly budget" | Goal;
type Props = {
  mode:EditorMode; date:Date; budget:number; remaining:number; close:()=>void;
  setBudget:(value:number)=>void; addGoal:(goal:Goal)=>void;
  record:(date:Date,transaction:Transaction)=>void;
};

const kinds=["Expense","Income","Savings"] as const;
const categories={
  Expense:[["Food",Utensils],["Gym",Dumbbell],["Fuel",Fuel],["Bills",Receipt],["Shopping",ShoppingBag]],
  Income:[["Salary",Wallet],["Freelance",BriefcaseBusiness],["Gift",Gift]],
  Savings:[["Travel",Plane],["Home",House],["Emergency",Shield],["Retirement",Landmark]],
} as const;
export function Editor({mode,date,budget,remaining,close:dismiss,setBudget,addGoal,record}:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [kind,setKind]=useState<Kind>("Expense");
  const goal=typeof mode==="object"?mode:null;
  const title=goal ? "Deposit to "+goal.name : String(mode);
  const monthly=mode==="Monthly budget";
  const {code,money,rates,display,store,quote}=useCurrency();
  const [source,setSource]=useState(code);
  const [entered,setEntered]=useState(0);
  const maximum=goal?Math.max(.01,display(remaining)):999999999.99;
  const [category,setCategory]=useState("");
  const {close,cancel}=useGlass(dialog,dismiss);
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    const value=Number(fields.get("amount"));
    const amount=goal&&value===maximum?precise(remaining):store(value,source);
    const name=String(fields.get("name")??"").trim();
    if(monthly) setBudget(amount);
    else if(mode==="Add goal") addGoal({id:crypto.randomUUID(),name,target:amount});
    else record(goal?date:calendarDate(String(fields.get("date"))),{
      id:crypto.randomUUID(),amount,kind:goal?"Savings":kind,category:goal?.name??name,goal:goal?.id,
      original:{amount:cents(value),currency:source,rate:rates[source],date:rates.date},
    });
    close();
  }
  return <dialog ref={dialog} className="f-dialog" aria-labelledby="f-title" onCancel={cancel}
    onClick={e=>{if(e.target===dialog.current)close();}}>
    <div>
      <div className="f-row"><h2 id="f-title"><Wallet size={21}/>{title}</h2>
        <button aria-label="Close" className="f-icon" onClick={close}><X size={18}/></button></div>
      <form onSubmit={submit}>
          {mode==="Add transaction" && <GlassSwitch className="f-switch" label="Transaction type" index={kinds.indexOf(kind)}>
            {kinds.map(k=><button type="button" key={k} aria-pressed={kind===k}
              onClick={()=>{if(k!==kind && categories[kind].some(([n])=>n===category))setCategory("");setKind(k)}}>{k}</button>)}
          </GlassSwitch>}
          {mode==="Add goal" && <label>Goal name<input name="name" placeholder="Travel fund" required maxLength={44} pattern=".*\S.*"/></label>}
          {mode==="Add transaction"&&<CurrencyButtons value={source} change={setSource} label="Transaction currency"/>}
          <HeroNumber label={monthly?"Monthly spending limit":mode==="Add goal"?"Target":"Amount"} unit={symbols[source]}>
            <input type="number" name="amount" inputMode="decimal" required step=".01" min={monthly?0:.01}
              max={maximum} defaultValue={monthly?display(budget):undefined} placeholder="0.00"
              onChange={e=>setEntered(e.target.valueAsNumber||0)}/>
          </HeroNumber>
          {source!==code&&<p className="fx-preview" aria-live="polite">{quote(source,code)} · {rates.date}
            {entered>0?" · ≈ "+money(store(entered,source)):""}</p>}
          {goal && <p>{money(remaining)} left to save. This deposit moves money from your balance to this goal.</p>}
          {mode==="Add transaction" && <>
            <label>Category<input name="name" required list="f-categories" maxLength={44} pattern=".*\S.*" value={category} onChange={e=>setCategory(e.target.value)}
              placeholder={kind==="Expense"?"Groceries":kind==="Income"?"Salary":"Savings account"}/></label>
            <datalist id="f-categories">
              {["Groceries","Transport","Dining","Utilities","Shopping","Salary","Freelance","Savings account"].map(n=><option key={n}>{n}</option>)}
            </datalist>
            <div className="category-chips" role="group" aria-label="Quick categories">
              {categories[kind].map(([name,Icon])=><button key={name} type="button" aria-pressed={category===name}
                onClick={()=>setCategory(name)}><Icon size={14}/>{name}</button>)}
            </div>
            <label>Date<input name="date" type="date" required max={inputDate(date)} defaultValue={inputDate(date)}/></label>
          </>}
        <button className="f-primary">{goal?"Deposit":monthly?"Save budget":title}</button>
      </form>
    </div>
  </dialog>;
}
