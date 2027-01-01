import { dateKey, offsetDate, storedDay, type Day } from "../model";

export type Kind = "Expense" | "Income" | "Savings";
// USD cents remain the accounting unit. Keep fractional cents on conversion,
// rounding only at display time. Original amounts are integer minor units.
export const precise=(amount:number)=>Math.round(amount*1e6)/1e6;
export type Transaction = { id: string; kind: Kind; amount: number; category: string; goal?: string;
  original?:{currency:import("./Currency").Currency;amount:number;rate:number;date:string} };
export type Entry = Transaction & { date: Date; sample?: boolean; adjustment?: boolean };
export type Goal = { id: string; name: string; target: number; sample?: boolean };
export type Plan = { goals: Goal[]; budgets: Record<string, number>; sampleDay?: string; removedSamples?: string[] };
export const planKey = "ordo:finance:v1";
export const habits = [
  "Log transactions", "Stay within daily budget", "Review bills", "Check account balance",
  "Move money to savings", "Review subscriptions", "Review spending", "No unnecessary spending",
];
export const review = 6;
export const noSpend = 7;
export const monthKey = (date: Date) => date.getFullYear() + "-" + (date.getMonth()+1);
export const cents = (amount: number) => Math.round(amount * 100);
export const shortDate = new Intl.DateTimeFormat("en-US", { month:"short", day:"numeric" });
export const fullDate = new Intl.DateTimeFormat("en-US", { month:"short", day:"numeric", year:"numeric" });
export function inputDate(date: Date) {
  return dateKey(date).split("-").map(n => n.padStart(2,"0")).join("-");
}
export function calendarDate(key: string) {
  const [y,m,d] = key.split("-").map(Number);
  return new Date(y,m-1,d,12);
}

export function readHistory() {
  const records: Record<string,Day> = {};
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith("ordo:day:")) continue;
      const id = key.slice(9);
      const day = storedDay(id);
      if (day && (day.spent || day.transactions?.length || day.financialChecks)) records[id] = day;
    }
  } catch { /* The planner reports blocked storage and keeps in-memory records. */ }
  return records;
}

export function loadPlan(date: Date, records: Record<string,Day>): Plan {
  const value = localStorage.getItem(planKey);
  if (value) {
    const plan = JSON.parse(value);
    if (!Array.isArray(plan?.goals) || !plan.budgets) throw Error("Invalid plan");
    return plan;
  }
  if (Object.values(records).some(d => d.spent || d.transactions?.length || d.financialChecks)) {
    return { goals:[], budgets:{} };
  }
  return {
    sampleDay: dateKey(date), budgets:{},
    goals: ["Emergency fund","Gym equipment","Investments"].map((name,i) => ({
      id:"example-"+i, name, target:[500000,120000,300000][i], sample:true,
    })),
  };
}

export function personalPlan(plan:Plan, records:Record<string,Day>):Plan {
  if(!plan.sampleDay)return plan;
  const keep=new Set(Object.values(records).flatMap(day=>day.transactions?.map(t=>t.goal)??[]));
  return {budgets:plan.budgets,goals:plan.goals.filter(g=>!g.sample||keep.has(g.id))
    .map(g=>({id:g.id,name:g.name,target:g.target}))};
}

type Activity = { entries: Entry[]; checks: boolean[]; spent: number; saved: number; income: number };
function empty(): Activity {
  return { entries:[], checks:habits.map(()=>false), spent:0, saved:0, income:0 };
}

// The optional examples are generated separately and never written to planner days.
function examples(end: Date, get: (date: Date)=>Activity, removed: Set<string>) {
  let seed = 479;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i=364; i>=0; i--) {
    const date = offsetDate(end,-i);
    const day = get(date);
    const add = (kind:Kind, amount:number, category:string, goal?:string) => {
      const id="sample-"+i+kind;
      if(!removed.has(id))day.entries.unshift({id, kind, amount, category, date, goal, sample:true});
    };
    if (i%30===8) add("Income",235000,"Salary");
    const cost = i<7 ? [3850,7250,2450,0,9200,5620,1900][i] : random()>.29 ? Math.round(random()*90+8)*100 : 0;
    if (cost) add("Expense",cost,["Groceries","Dining","Transport","Shopping","Utilities","Coffee"][i%6]);
    if (i===1 || i>2 && random()<.33) {
      const goal = i===1 ? 1 : Math.floor(random()*3);
      add("Savings",[8300,1400,3700][goal],["Emergency fund","Gym equipment","Investments"][goal],"example-"+goal);
    }
    const n = i<3 ? [4,8,6][i] : Math.floor(random()*9);
    day.checks = habits.map((_,j)=>j<n);
  }
}

export function summarize(records: Record<string,Day>, plan: Plan, limit: number) {
  const days = new Map<string,Activity>();
  function get(date:Date) {
    const key = dateKey(date);
    if (!days.has(key)) days.set(key,empty());
    return days.get(key)!;
  }
  if (plan.sampleDay) examples(calendarDate(plan.sampleDay),get,new Set(plan.removedSamples));
  for (const [key,record] of Object.entries(records)) {
    const date = calendarDate(key);
    const day = get(date);
    let remaining = precise((record.spent || 0)*100);
    const entries: Entry[] = (record.transactions ?? []).map(t=>{
      if (t.kind==="Expense") remaining = precise(remaining-t.amount);
      return {...t,date};
    });
    // Reflect totals entered or corrected in Today's Daily Budget without double counting.
    if (remaining) entries.push({id:"widget-"+key, kind:"Expense", category:"Daily budget adjustment",
      amount:remaining, date, adjustment:true});
    day.entries.unshift(...entries);
  }
  const totals = new Map<string,number>();
  const entries: Entry[] = [];
  let balance = 0;
  for (const [key,day] of days) {
    for (const t of day.entries) {
      entries.push(t);
      if (t.kind==="Expense") day.spent+=t.amount;
      if (t.kind==="Income") day.income+=t.amount;
      if (t.kind==="Savings") {
        day.saved+=t.amount;
        if (t.goal) totals.set(t.goal,(totals.get(t.goal)??0)+t.amount);
      }
    }
    balance+=day.income-day.spent-day.saved;
    if (day.entries.length) {
      day.checks[0]=true;
      day.checks[1]=precise(day.spent)<=limit;
      if (day.saved) day.checks[4]=true;
    }
    const manual = records[key]?.financialChecks;
    day.checks = day.checks.map((checked,i)=>manual?.[i] ?? checked);
  }
  entries.sort((a,b)=>+b.date-+a.date);
  return {balance,totals,entries,day:(date:Date)=>days.get(dateKey(date))??empty()};
}

export type Ledger = ReturnType<typeof summarize>;

export function closingBalances(date:Date,ledger:Ledger,range:number) {
  let balance=ledger.balance;
  return Array.from({length:range},(_,i)=>{
    const day=offsetDate(date,-i);
    const {income,spent,saved}=ledger.day(day);
    const point={day,value:balance};
    balance-=income-spent-saved;
    return point;
  }).reverse();
}

export function level(day: Activity) {
  const score = day.checks.filter(Boolean).length;
  return Math.min(4, Math.ceil(score/3) + (day.saved>0 ? 2 : 0));
}
