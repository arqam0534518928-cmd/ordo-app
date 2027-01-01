import { useGlass } from "./DialogGlass";
import { useRef, useState } from "react";
import { ChevronDown, ChevronUp, Clock3, X } from "lucide-react";
import { clock } from "./model";
import "./workout-time.css";

function digits(value: number) {
  return String(value).padStart(2,"0");
}

type FieldProps = {
  label: string; min: number; max: number; value: string;
  change: (value: string) => void;
};

function TimeField({label,min,max,value,change}: FieldProps) {
  function step(delta: number) {
    const size = max - min + 1;
    const current = Number(value || min);
    change(digits(min + ((current - min + delta + size) % size)));
  }
  return <div className="time-field">
    <button type="button" aria-label={"Increase "+label} onClick={()=>step(1)}><ChevronUp size={20}/></button>
    <input aria-label={label} inputMode="numeric" value={value} autoComplete="off"
      required maxLength={2} pattern={min ? "0?[1-9]|1[0-2]" : "[0-5]?[0-9]"}
      title={min ? "1–12" : "0–59"} onFocus={e=>e.target.select()}
      onChange={e=>{ if (/^[0-9]{0,2}$/.test(e.target.value)) change(e.target.value); }}
      onBlur={()=>{if(value) change(digits(+value));}}
      onKeyDown={e=>{
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          step(e.key === "ArrowUp" ? 1 : -1);
        }
      }}/>
    <button type="button" aria-label={"Decrease "+label} onClick={()=>step(-1)}><ChevronDown size={20}/></button>
  </div>;
}

export default function WorkoutTime({time,onChange}:{time:string; onChange:(value:string)=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const glass=useGlass(dialog);
  const [hours,setHours] = useState("");
  const [minutes,setMinutes] = useState("");
  const [pm,setPm] = useState(true);
  function open() {
    const [h,m] = time.split(":");
    setHours(digits(+h % 12 || 12));
    setMinutes(m);
    setPm(+h >= 12);
    glass.show();
  }
  return <>
    <button type="button" aria-label={"Workout time, "+clock(time)} aria-haspopup="dialog"
      className="workout-time" onClick={open}><Clock3 size={14}/>{clock(time).padStart(8,"0")}<ChevronDown size={14}/></button>
    <dialog className="ordo-panel time-picker" ref={dialog} onCancel={glass.cancel} aria-labelledby="time-title"
      onClick={e=>{if (e.target === e.currentTarget) glass.close();}}>
      <form onSubmit={e=>{
        e.preventDefault();
        onChange(digits(+hours % 12 + (pm ? 12 : 0))+":"+digits(+minutes));
        glass.close();
      }}>
        <div className="flex items-center justify-between">
          <h2 id="time-title">Workout time</h2>
          <button type="button" className="mini" aria-label="Close" onClick={()=>glass.close()}><X size={19}/></button>
        </div>
        <div className="time-fields">
          <TimeField label="Hours" min={1} max={12} value={hours} change={setHours}/>
          <span aria-hidden>:</span>
          <TimeField label="Minutes" min={0} max={59} value={minutes} change={setMinutes}/>
          <div className="time-period">
            <button type="button" aria-pressed={!pm} onClick={()=>setPm(false)}>AM</button>
            <button type="button" aria-pressed={pm} onClick={()=>setPm(true)}>PM</button>
          </div>
        </div>
        <button className="primary">Set time</button>
      </form>
    </dialog>
  </>;
}
