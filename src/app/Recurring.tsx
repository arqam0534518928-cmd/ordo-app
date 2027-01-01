import { useRef, useState } from "react";
import { Languages, Swords, SkipForward, RotateCcw, Trash2 } from "lucide-react";
import { GlassSwitch, LuxuryGlassModal, useGlass } from "./DialogGlass";
import { toggleSkip, type Task } from "./model";
import "./recurring.css";

export function SessionLabel({task}:{task:Task}){
  const Icon=task.area==="Mind"?Languages:Swords;
  return <span className="session-label"><Icon size={13} aria-hidden/>{task.skipped?"Skipped":"Recurring"}</span>;
}
export function SessionActions({task,change,remove}:{task:Task;change:()=>void;remove:()=>void}){
  const Icon=task.skipped?RotateCcw:SkipForward;
  const label=task.skipped?"Restore session":"Skip Today";
  return <div className="session-tools">
    <button type="button" className="session-skip" title={label} aria-label={label+": "+task.title} onClick={change}>
      <Icon size={15}/>
    </button>
    <button type="button" className="session-delete" title="Delete series" aria-label={"Delete series: "+task.title} onClick={remove}>
      <Trash2 size={14}/>
    </button>
  </div>;
}

type Props={task:Task;date:Date;confirmDelete:boolean;close:()=>void;save:(task:Task,scope:"once"|"future"|"delete")=>void};
export function SessionEditor({task,date,close,save,confirmDelete}:Props){
  const ref=useRef<HTMLDialogElement>(null);
  const glass=useGlass(ref,close);
  const [future,setFuture]=useState(false);
  const [deleting,setDeleting]=useState(confirmDelete);
  const [minutes,setMinutes]=useState(String(task.durationMinutes));
  const [time,setTime]=useState(task.time);
  const day=date.toLocaleDateString("en-US",{weekday:"long"});
  function finish(next:Task,scope:Parameters<Props["save"]>[1]){
    glass.exit(()=>{save(next,scope);close()});
  }
  return <LuxuryGlassModal ref={ref} onCancel={glass.cancel} className="ordo-panel session-dialog" aria-labelledby="session-title">
    <div className="p-6" data-session={task.area}>
      <div className="flex justify-between mb-5">
        <div><SessionLabel task={task}/><h2 id="session-title" className="text-2xl font-semibold">{task.title}</h2>
          <p className="text-sm text-zinc-400">{date.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"})} · {task.area}</p></div>
        <button className="mini" aria-label="Close" onClick={glass.close}>×</button>
      </div>
      {deleting?<div className="grid gap-4">
        <p>Delete this and all future {day} sessions? Earlier dates and other weekdays will stay unchanged.</p>
        <button className="primary" onClick={()=>finish(task,"delete")}>Delete series</button>
        <button onClick={()=>setDeleting(false)}>Cancel</button>
      </div>:<form className="task-form" onSubmit={e=>{
        e.preventDefault();finish({...task,time,durationMinutes:Number(minutes)},future?"future":"once");
      }}>
        <GlassSwitch className="editor-switch" label="Apply changes" index={Number(future)}>
          {["This date only","This & future weeks"].map((label,i)=><button key={label} type="button"
            aria-pressed={future===!!i} onClick={()=>setFuture(!!i)}>{label}</button>)}
        </GlassSwitch>
        <div className="paired-fields">
          <label>Time<input name="time" type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label>
          <label>Duration (min)<input name="durationMinutes" type="number" inputMode="numeric" min={1} max={1440}
            required value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
        </div>
        <div className="category-chips duration-chips">
          {[15,30,45,60,90].map(m=><button type="button" key={m} aria-pressed={Number(minutes)===m}
            onClick={()=>setMinutes(String(m))}>{m<60?m+"m":m/60+"h"}</button>)}
        </div>
        <button className="primary">Save changes</button>
        <div className="session-actions">
          <button type="button" onClick={()=>finish(toggleSkip(task),"once")}>{task.skipped?"Restore session":"Skip Today"}</button>
          <button type="button" onClick={()=>setDeleting(true)}><Trash2 size={14}/>Delete series</button>
        </div>
      </form>}
    </div>
  </LuxuryGlassModal>;
}
