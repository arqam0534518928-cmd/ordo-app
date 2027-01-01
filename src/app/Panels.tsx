import { LuxuryGlassModal, useGlass, GlassSwitch, HeroNumber } from "./DialogGlass";
import { useLayoutEffect, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import { defaultDuration, parseTask, type Day, type Preferences, type Task } from "./model";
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
const categories = ["Work","Body","Mind","Finance"] as const;
const labels: Partial<Record<Panel, string>> = {
  "Choose module": "Choose a card", Sleep: "Sleep & Recovery", Nutrition: "Calories & Protein",
};

export default function Panels({panel,slot,date,day,prefs,task,change,configure,onClose:dismiss,onSave,onDelete,paused}: Props) {
  const {display,code,store}=useCurrency();
  const ref = useRef<HTMLDialogElement>(null);
  const [area,setArea]=useState(task.area);
  const [minutes,setMinutes]=useState(String(task.durationMinutes ?? defaultDuration));
  const picker = panel === "Choose module";
  const [fullDay, setFullDay] = useState(day.sleepMinutes === 1440);
  const {close:onClose,cancel,exit}=useGlass(ref,dismiss);
  useLayoutEffect(()=>{ref.current?.querySelector<HTMLInputElement>("input[name=title]")?.focus()},[]);
  const isEdit = panel === "Edit task";
  const adding = panel === "Add task";
  return <LuxuryGlassModal ref={ref} className={picker ? "ordo-panel choose-card" : "ordo-panel"} aria-labelledby="panel" onCancel={cancel}>
    <div className="p-6 sm:p-7">
      <div className="flex justify-between items-center mb-6">
        <div>
          {(isEdit || adding) && <p className="panel-day">{date.toLocaleDateString("en-US", {weekday:"long", month:"short", day:"numeric"})}</p>}
          <h2 className="text-xl font-semibold" id="panel">{labels[panel] ?? panel}</h2>
        </div>
        <button aria-label="Close" onClick={onClose} className="mini"><X size={20}/></button>
      </div>
      {picker && <ModulePicker slot={slot} prefs={prefs} configure={configure} onClose={onClose}/>}
      {(panel === "Task options" || isEdit || adding) && <form className="task-form" onSubmit={e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const title = String(data.get("title") ?? "").trim();
        if ((isEdit || adding) && !title) return;
        const next = {...task, title, area, time:String(data.get("time")),
          durationMinutes:Number(data.get("durationMinutes"))};
        onSave(adding ? parseTask(title, next) : next);
        onClose();
      }}>
        {(isEdit || adding) && <label className="task-title"><span className="sr-only">Task</span><input placeholder="What needs doing?" name="title" dir="auto" required pattern=".*\S.*" maxLength={100} defaultValue={task.title}/></label>}
        <GlassSwitch className="editor-switch" label="Category" index={categories.indexOf(area)}>
          {categories.map(a=><button type="button" key={a} aria-pressed={a===area} onClick={()=>setArea(a)}>{a}</button>)}
        </GlassSwitch>
        <div className="paired-fields">
          <label>Time<input name="time" type="time" defaultValue={task.time}/></label>
          <label>Duration (min)<input name="durationMinutes" type="number" inputMode="numeric" min={1} max={1440}
            required value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
        </div>
        <button className="any-time" type="button" onClick={e=>{
          const time=e.currentTarget.form!.elements.namedItem("time") as HTMLInputElement;
          time.value="";
        }}>Clear time · Any time</button>
        <div role="group" aria-label="Quick duration" className="category-chips duration-chips">
          {[15,30,45,60,90].map(m=><button type="button" key={m} aria-pressed={Number(minutes)===m}
            onClick={()=>setMinutes(String(m))}>{m<60?m+"m":m/60+"h"}</button>)}
        </div>
        {!isEdit && <p className="text-sm text-zinc-400">You can also type “Evening run at 6 pm #Body” {adding ? "as the task name" : "in the quick entry bar"}.</p>}
        <div className="flex gap-3">
          {isEdit && <button type="button" aria-label="Delete task" className="mini" onClick={() => { exit(()=>{onDelete();dismiss()}); }}><Trash2 size={18}/></button>}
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
        <HeroNumber label="Daily budget" unit={symbols[code]}><input name="budget" type="number" step=".01" min="0" required defaultValue={display(prefs.budget*100)}/></HeroNumber>
        <label>Spent today ({symbols[code]})<input name="spent" type="number" step=".01" min="0" required defaultValue={display(day.spent*100)}/></label>
        <button className="primary">Save changes</button>
      </form>}
    </div>
  </LuxuryGlassModal>;
}
