import { useLayoutEffect, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import gsap from "gsap";
import { areas, defaultDuration, parseTask, type Day, type Preferences, type Task } from "./model";
import { ModulePicker } from "./Modules";
import { useCurrency, symbols } from "./finance/Currency";
import "./panels.css";

export type Panel = "Finance" | "Choose module" | "Edit task" | "Task options"
  | "Add task" | "Sleep" | "Nutrition";
type Props = {
  panel: Panel; slot:number; date:Date; day:Day; prefs:Preferences; task: Task;
  change: (patch: Partial<Day>) => void; configure: (patch: Partial<Preferences>) => void;
  onClose: () => void; onSave: (task:Task) => void; onDelete: () => void;
  paused: boolean;
};
const labels: Partial<Record<Panel, string>> = {
  "Choose module": "Choose a card", Sleep: "Sleep & Recovery", Nutrition: "Calories & Protein",
};

export default function Panels({panel,slot,date,day,prefs,task,change,configure,onClose,onSave,onDelete,paused}: Props) {
  const {display,code,store}=useCurrency();
  const ref = useRef<HTMLDialogElement>(null);
  const picker = panel === "Choose module";
  const [fullDay, setFullDay] = useState(day.sleepMinutes === 1440);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLInputElement>("input[name=title]")?.focus();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    if (paused || !picker) return;
    const el = ref.current!;
    const ctx = gsap.context(() => {
      gsap.timeline({defaults:{ease:"power3.out", clearProps:"opacity,transform"}})
        .from(el, {opacity:0, y:18, scale:.975, duration:.45})
        .from("[data-reveal]", {opacity:0, y:12, stagger:.045, duration:.38}, .08);
    }, el);
    return () => ctx.revert();
  }, [paused, picker]);
  const isEdit = panel === "Edit task";
  const adding = panel === "Add task";
  return <dialog ref={ref} className={picker ? "ordo-panel choose-card" : "ordo-panel"} aria-labelledby="panel" onCancel={onClose}
    onClick={e => { if (e.target === ref.current) onClose(); }}>
    <div className="p-6 sm:p-7">
      <div className="flex justify-between items-center mb-6">
        <div>
          {(isEdit || adding) && <p className="panel-day">{date.toLocaleDateString("en-US", {weekday:"long", month:"short", day:"numeric"})}</p>}
          <h2 className="text-xl font-semibold" id="panel">{labels[panel] ?? panel}</h2>
        </div>
        <button aria-label="Close" onClick={onClose} className="mini"><X size={20}/></button>
      </div>
      {picker && <ModulePicker slot={slot} prefs={prefs} configure={configure} onClose={onClose}/>}
      {(panel === "Task options" || isEdit || adding) && <form onSubmit={e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const title = String(data.get("title") ?? "").trim();
        if ((isEdit || adding) && !title) return;
        const next = {...task, title, area:data.get("area") as Task["area"], time:String(data.get("time")),
          durationMinutes:Number(data.get("durationMinutes"))};
        onSave(adding ? parseTask(title, next) : next);
        onClose();
      }}>
        {(isEdit || adding) && <label>Task<input name="title" dir="auto" required pattern=".*\S.*" maxLength={100} defaultValue={task.title}/></label>}
        <div className="paired-fields">
          <label>Time<input name="time" type="time" defaultValue={task.time}/></label>
          <label>Duration (min)<input name="durationMinutes" type="number" inputMode="numeric" min={1} max={1440}
            required defaultValue={task.durationMinutes ?? defaultDuration}/></label>
        </div>
        <button className="any-time" type="button" onClick={e=>{
          const time=e.currentTarget.form!.elements.namedItem("time") as HTMLInputElement;
          time.value="";
        }}>Clear time · Any time</button>
        <label>Category<select name="area" defaultValue={task.area}>{areas.map(a=><option key={a}>{a}</option>)}</select></label>
        {!isEdit && <p className="text-sm text-zinc-400">You can also type “Evening run at 6 pm #Body” {adding ? "as the task name" : "in the quick entry bar"}.</p>}
        <div className="flex gap-3">
          {isEdit && <button type="button" aria-label="Delete task" className="mini" onClick={() => { onDelete(); onClose(); }}><Trash2 size={18}/></button>}
          <button className="primary grow">{isEdit ? "Save changes" : adding ? "Add task" : "Apply"}</button>
        </div>
      </form>}
      {panel === "Sleep" && <form onSubmit={e=>{
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const minutes = Number(data.get("hours")) * 60 + Number(data.get("minutes"));
        change({
          sleepMinutes: data.get("hours") || data.get("minutes") ? minutes : undefined,
          recovery: data.get("recovery") ? Number(data.get("recovery")) : undefined,
        });
        onClose();
      }}>
        <div className="paired-fields">
          <label>Hours asleep<input name="hours" type="number" min="0" max="24" placeholder="0"
            defaultValue={day.sleepMinutes == null ? "" : Math.floor(day.sleepMinutes/60)}
            onChange={e=>setFullDay(e.currentTarget.valueAsNumber === 24)}/></label>
          <label>Minutes<input name="minutes" type="number" min="0" max={fullDay ? 0 : 59}
            placeholder="0" defaultValue={day.sleepMinutes == null ? "" : day.sleepMinutes%60}/></label>
        </div>
        <label>Recovery (%)<input name="recovery" type="number" min="0" max="100" placeholder="0–100" defaultValue={day.recovery}/></label>
        <p className="text-sm text-zinc-400">Manual entry · WHOOP is not connected.</p>
        <button className="primary">Save changes</button>
      </form>}
      {panel === "Nutrition" && <form onSubmit={e=>{
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        change({calories:Number(data.get("calories")), protein:Number(data.get("protein"))});
        configure({calorieGoal:Number(data.get("calorieGoal")), proteinGoal:Number(data.get("proteinGoal"))});
        onClose();
      }}>
        <div className="paired-fields">
          <label>Calories (kcal)<input name="calories" type="number" min="0" required defaultValue={day.calories ?? 0}/></label>
          <label>Daily goal (kcal)<input name="calorieGoal" type="number" min="1" required defaultValue={prefs.calorieGoal}/></label>
          <label>Protein (g)<input name="protein" type="number" min="0" step=".1" required defaultValue={day.protein ?? 0}/></label>
          <label>Daily goal (g)<input name="proteinGoal" type="number" min=".1" step=".1" required defaultValue={prefs.proteinGoal}/></label>
        </div>
        <button className="primary">Save changes</button>
      </form>}
      {panel === "Finance" && <form onSubmit={e=>{
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const spent=Number(data.get("spent")),limit=Number(data.get("budget"));
        if(spent!==display(day.spent*100))change({spent:store(spent)/100});
        if(limit!==display(prefs.budget*100))configure({budget:store(limit)/100});
        onClose();
      }}>
        <label>Daily budget ({symbols[code]})<input name="budget" type="number" step=".01" min="0" required defaultValue={display(prefs.budget*100)}/></label>
        <label>Spent today ({symbols[code]})<input name="spent" type="number" step=".01" min="0" required defaultValue={display(day.spent*100)}/></label>
        <button className="primary">Save changes</button>
      </form>}
    </div>
  </dialog>;
}
