import { ArrowLeftRight, Check, Droplets, Dumbbell, Ellipsis, Flame, MoonStar, NotebookPen, Pencil, Plus, Undo2, Wallet, X } from "lucide-react";
import Cup from "./Cup";
import type { Day, Module, Preferences } from "./model";
import type { useHealth } from "./health/useHealth";
import { asleep } from "./health/data";
import "./modules.css";

const modules = [
  { name: "Sleep", label: "Sleep & Recovery", compact: "Sleep", icon: MoonStar, details: "Hours asleep and recovery score" },
  { name: "Nutrition", label: "Calories & Protein", compact: "Nutrition", icon: Flame, details: "Daily intake and goals" },
  { name: "Notes", label: "Quick Note / Focus", compact: "Quick Note", icon: NotebookPen, details: "A thought or a goal for today" },
  { name: "Budget", label: "Daily Budget", compact: "Budget", icon: Wallet, details: "Spending and remaining balance" },
  { name: "Workout", label: "Workout", compact: "Workout", icon: Dumbbell, details: "Today’s Body tasks" },
  { name: "Water", label: "Water", compact: "Water", icon: Droplets, details: "Drinks and hydration goal" },
] as const;

type PickerProps = {
  slot: number; prefs: Preferences;
  configure: (patch: Partial<Preferences>) => void; onClose: () => void;
};

export function ModulePicker({slot, prefs, configure, onClose}: PickerProps) {
  const { slots } = prefs;
  function choose(name: Module | null) {
    const next = slots.slice();
    const previous = name ? slots.indexOf(name) : -1;
    if (previous >= 0) next[previous] = slots[slot];
    next[slot] = name;
    configure({slots: next});
    onClose();
  }
  return <div className="module-picker">
    {modules.map(({name, label, details, icon: Icon}) => {
      const previous = slots.indexOf(name);
      const selected = previous === slot;
      const Action = selected ? Check : previous < 0 ? Plus : ArrowLeftRight;
      const source = previous===0?"main card":"slot "+previous;
      const description = selected ? "In this slot" : previous < 0 ? details
        : slots[slot] ? "Swap with "+source : "Move from "+source;
      return <button key={name} data-reveal className="module-choice" aria-pressed={selected} onClick={() => choose(name)}>
        <span className="module-symbol"><Icon size={19} strokeWidth={1.8}/></span>
        <span>{label}<small>{description}</small></span>
        <Action size={17}/>
      </button>;
    })}
    {slots[slot] && <button data-reveal className="module-clear" onClick={() => choose(null)}>
      <X size={15}/>Clear slot
    </button>}
  </div>;
}

type Props = {
  health:ReturnType<typeof useHealth>;sleepDetails:()=>void;
  module: Module | null; day: Day; prefs: Preferences;
  change: (patch: Partial<Day>) => void; paused: boolean;
  customize: () => void; remove: () => void;
  navigate: (to: "Sleep" | "Nutrition" | "Finance") => void;
};

export function Workout({day, change}: Pick<Props, "day"|"change">) {
  const tasks = day.tasks.filter(t => t.area === "Body");
  return <div className="workout-list grid gap-2">
    {tasks.map((task,i) => <button key={i} aria-pressed={task.done}
      className="truncate text-left text-sm" onClick={() =>
        change({tasks: day.tasks.map(t => task === t ? {...t, done:!t.done} : t)})}>
      <span className="mr-2">{task.done ? "✓" : "○"}</span>{task.title}</button>)}
    {!tasks.length && <p className="text-sm text-zinc-400">Add a task with #Body to track it here.</p>}
  </div>;
}

function Meter({value, goal}: {value: number; goal: number}) {
  const ratio = goal > 0 ? Math.min(1, value / goal) : value > 0 ? 1 : 0;
  return <span className="module-track" aria-hidden>
    <span style={{transform: `scaleX(${ratio})`}}/>
  </span>;
}

function Sleep({day,health}:Pick<Props,"day"|"health">) {
  const {snapshot,busy,failed}=health;
  const linked=snapshot?.devices.whoop.connected;
  const v=linked?snapshot.vitals:null;
  const manual=linked===false && !failed;
  const minutes=manual?day.sleepMinutes:null;
  const recovery=manual?day.recovery:v?.recovery;
  const logged = minutes != null || recovery != null;
  return <>
    <span className="sleep-stats">
      <span><strong>{v?asleep(v):minutes==null?"—":<>{Math.floor(minutes/60)}<small>h</small> {minutes%60}<small>m</small></>}</strong>Asleep</span>
      <span><strong>{recovery == null ? "—" : <>{recovery}<small>%</small></>}</strong>Recovery</span>
    </span>
    {v?.stages&&<span className="sleep-extra">
      <span>Sleep performance <b>{v.performance==null?"—":v.performance+"%"}</b></span>
      <Meter value={v.performance??0} goal={100}/>
    </span>}
    <span className="sleep-action">{manual?(logged ? <><Pencil size={13}/>Edit sleep</> : <><Plus size={15}/>Log sleep</>):
      failed||snapshot?.devices.whoop.error?"Check sync":busy?"Syncing…":v?.wake?"WHOOP · Details":"WHOOP · No data"}</span>
  </>;
}

function Nutrient({label, value, goal, unit}: {label: string; value: number; goal: number; unit: string}) {
  return <span>
    <span className="nutrient-line">
      <span>{label}</span>
      <span><strong>{value.toLocaleString("en-US")}</strong> / {goal.toLocaleString("en-US")} <span className={unit}>{unit}</span></span>
    </span>
    <Meter value={value} goal={goal}/>
  </span>;
}

const money = new Intl.NumberFormat("en-US", {style:"currency", currency:"USD", minimumFractionDigits:0, maximumFractionDigits:2});
function Budget({spent, limit}: {spent: number; limit: number}) {
  const left = Math.round((limit - spent) * 100) / 100;
  return <>
    <span className="budget-left"><strong>{money.format(Math.abs(left))}</strong> {left < 0 ? "over budget" : "left"}</span>
    <span>{money.format(spent)} of {money.format(limit)} spent<Meter value={spent} goal={limit}/></span>
  </>;
}

export default function Slot({module, day, change, prefs, customize, paused, navigate, remove,health,sleepDetails}: Props) {
  const automatic=module==="Sleep" && (health.snapshot?.devices.whoop.connected!==false || health.failed);
  const amount = day.water.reduce((sum, n) => sum+n, 0);
  function log(ml:number) { change({water:[...day.water, ml]}); }
  const item = modules.find(m => m.name === module);
  if (!item) return <button className="card empty" onClick={customize} aria-haspopup="dialog">
    <span className="plus"><Plus size={19} strokeWidth={1.75}/></span>
    Add Module
  </button>;
  if (module === "Water") return <section className="card widget widget-Water">
    <button className="customize" aria-label="Customize Water" aria-haspopup="dialog" onClick={customize}><Ellipsis size={19}/></button>
    <div className="water-content">
      <button className="glass" onClick={() => log(250)} aria-label="Drink 250 ml">
        <Cup amount={amount} goal={prefs.waterGoal} paused={paused}/>
      </button>
      <div className="water-info">
        <h2>Water</h2>
        <div className="water-level"><strong>{amount.toLocaleString("en-US")}</strong> / {prefs.waterGoal.toLocaleString("en-US")} ml</div>
        <div className="water-actions">
          {[250,500].map(n => <button key={n} onClick={() => log(n)}>+{n}ml</button>)}
          <button disabled={!day.water.length} onClick={() => change({water: day.water.slice(0,-1)})}
            aria-label="Undo last drink"><Undo2 size={14}/></button>
        </div>
      </div>
    </div>
  </section>;
  const {label, compact, icon: Icon} = item;
  return <section className={`card widget module-card widget-${module}`} aria-label={label}>
    <div className="module-head">
      <h2><Icon strokeWidth={1.9}/><span>{label}</span><span>{compact}</span></h2>
      <button className="mini" aria-label={`Remove ${label}`} title="Remove card" onClick={remove}><X size={16}/></button>
    </div>
    {module === "Notes" && <textarea className="note" aria-label="Daily note" placeholder="What’s your focus today?" dir="auto"
      value={day.note} onChange={e=>change({note:e.target.value})}/>}
    {module === "Workout" && <Workout day={day} change={change}/>}
    {(module === "Sleep" || module === "Nutrition" || module === "Budget") &&
      <button className="module-edit" aria-haspopup={automatic?undefined:"dialog"} title={(automatic?"View ":"Edit ")+label}
        onClick={() => automatic?sleepDetails():navigate(module === "Budget" ? "Finance" : module)}>
        <span className="sr-only">{automatic?"View":"Edit"} {label}</span>
        {module === "Sleep" && <Sleep day={day} health={health}/>}
        {module === "Nutrition" && <>
          <Nutrient label="Calories" value={day.calories ?? 0} goal={prefs.calorieGoal} unit="kcal"/>
          <Nutrient label="Protein" value={day.protein ?? 0} goal={prefs.proteinGoal} unit="g"/>
        </>}
        {module === "Budget" && <Budget spent={day.spent} limit={prefs.budget}/>}
      </button>}
  </section>;
}
