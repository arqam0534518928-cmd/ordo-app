import { useGlass, HeroNumber } from "./DialogGlass";
import { useRef, useState } from "react";
import { X } from "lucide-react";
import Anatomy, { type Muscle } from "./Anatomy";
import { composition, estimate, measurement, validReading, type BodyReading, type Profile } from "./measurements";

type Props = {
  latest: BodyReading; active: Muscle[]; readings: BodyReading[];
  save: (reading: BodyReading) => void; close: () => void;
  auto: boolean; blank?:boolean;
};
export default function MeasureEditor({latest, active, readings, save, close:dismiss, auto,blank}:Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [cm,setCm]=useState(blank?"":String(latest.heightCm));
  const [kg,setKg]=useState(blank?"":String(latest.weightKg));
  const [profile,setProfile]=useState<Profile>(blank?{}:latest.profile ?? {});
  const estimated = latest.fatSource==="BMI" || latest.fatSource==="Tape";
  const [manual,setManual]=useState(auto || estimated ? "" : String(latest.bodyFatPercent ?? ""));
  const draft=measurement(+cm,+kg,null);
  const [bmi,setBmi]=useState(latest.bmiSource==="manual"?String(latest.bmi):"");
  const validBmi=!bmi || (Number.isFinite(+bmi) && +bmi>=.01);
  const result=estimate(+cm,+kg,profile,bmi && validBmi?+bmi:undefined);
  const pct=manual!=="" ? Number(manual) : result?.percent;
  const age=profile.age;
  const valid=validReading(draft);
  const ok=valid && validBmi && (age===undefined || (Number.isInteger(age) && age>=0 && age<=120))
    && (!manual || (+manual>0 && +manual<100));
  const {muscleMassKg,waterPercent}=composition(+kg,valid?pct??null:null,profile);
  const preview=validReading(draft)?draft:latest;
  const tape=!!(profile.waist || profile.neck || profile.hips);

  function field(key:"age"|"waist"|"neck"|"hips",label:string) {
    return <label>{label}<input type="number" name={key} min={key==="age"?0:1}
      max={key==="age"?120:400} step={key==="age"?1:.1} placeholder="—"
      value={profile[key]??""} onChange={e=>setProfile({...profile,[key]:e.target.value?Number(e.target.value):undefined})}/></label>;
  }
  const {close,cancel}=useGlass(ref,dismiss);
  return <dialog className="measurements" ref={ref} aria-label="Body measurements" onCancel={cancel}
    onClick={e=>{if(e.target===ref.current) close()}}>
    <div className="p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-xl">Body measurements</h2>
        <button className="mini" aria-label="Close" onClick={close}><X size={18}/></button>
      </div>
      <form onSubmit={e=>{
        e.preventDefault();
        if(ok){save({...measurement(+cm,+kg,new Date().toISOString()),profile,
          bmi:bmi?+bmi:draft.bmi,bmiSource:bmi?"manual":"auto",
          bodyFatPercent:pct??null, muscleMassKg,waterPercent, fatSource:manual!==""?"manual":result?.method});close();}
      }}>
        <HeroNumber label="Weight" unit="kg"><input type="number" name="weight" min="1" max="400" step=".1" required value={kg} onChange={e=>setKg(e.target.value)}/></HeroNumber>
        <div className="editor-figure">
          <Anatomy height={preview.heightCm} weight={preview.weightKg} fat={valid?pct:latest.bodyFatPercent} active={active} rear={false}/>
          <div className="grid gap-3">
            <label>Height (cm)<input type="number" name="height" min="35" max="260" step=".1" required value={cm} onChange={e=>setCm(e.target.value)}/></label>
            <div><div className="flex items-center justify-between"><label htmlFor="fat">Body fat (%)</label>
              <button className="auto-fat" aria-pressed={!manual} type="button" onClick={()=>setManual("")}>Auto</button></div>
              <input id="fat" type="number" name="fat" min=".1" max="99.9" step=".1" value={manual}
                placeholder={result ? "≈ "+result.percent+"%" : "Auto"} onChange={e=>setManual(e.target.value)}/></div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {field("age","Age (years)")}
          <label>Sex for estimate<select name="sex" value={profile.sex??""}
            onChange={e=>setProfile({...profile,sex:(e.target.value||undefined) as Profile["sex"],hips:undefined})}>
            <option value="">Select</option><option value="male">Male</option><option value="female">Female</option>
          </select></label>
        </div>
        {latest.source==="example" && !blank && <p className="explain">Example profile. Use your own age and sex for an estimate.</p>}
        <details open={tape||undefined}>
          <summary>Optional tape measurements (cm)</summary>
          <div className="flex gap-2 mt-3">
            {field("waist",profile.sex==="female"?"Waist":"Waist at navel")}
            {field("neck","Neck")}
            {profile.sex==="female" && field("hips","Hips")}
          </div>
        </details>
        <div className="metrics">
          <div className="bmi-field">
            <label htmlFor="bmi">BMI{bmi && " · Manual"}</label>
            <div className="flex items-center gap-2">
              <input id="bmi" name="bmi" type="number" inputMode="decimal" min="0.01" step="any"
                placeholder={valid?draft.bmi.toFixed(1):"—"} value={bmi}
                onChange={e=>setBmi(e.target.value)} aria-invalid={!validBmi}/>
              <button className="auto-fat" type="button" aria-label="Auto BMI"
                aria-pressed={!bmi} onClick={()=>setBmi("")}>Auto</button>
            </div>
          </div>
          <div><span>Body fat · {manual?"Manual":result?.method==="Tape"?"Navy estimate":"BMI estimate"}</span>
            <b>{valid && pct!=null?(manual?"":"≈ ")+pct+"%":"—"}</b></div>
          <div><span>Muscle mass</span><b>{muscleMassKg!=null?"≈ "+muscleMassKg+" kg":"—"}</b></div>
          <div><span>Body water</span><b>{waterPercent!=null?"≈ "+waterPercent+"%":"—"}</b></div>
        </div>
        <p className="explain" aria-live="polite">{!validBmi?"Enter a positive BMI or select Auto."
          : !ok?"Check height, weight and optional values."
          : age===undefined || !profile.sex?"Illustrative estimates only. Missing age defaults to 25 and missing sex to male. Enter your details to refine them."
          : !pct?"Check measurements or enter body fat manually."
          : !manual && tape && result?.method==="BMI"?"Using BMI until all tape fields are filled."
          : "Muscle is a population estimate by weight, age and sex. Water is estimated from fat-free mass."}
          {age!==undefined && (age<7 || age>83)?" Outside the studied age range. Illustrative only.":
            age!==undefined && age<18?" Growth can affect estimates. Navy is an adult model.":""}</p>
        {readings.length>0 && <details>
          <summary>Measurement history ({readings.length})</summary>
          <ul className="mt-3 max-h-28 overflow-y-auto grid gap-2 text-xs">
            {readings.map((r,i)=><li key={i} className="flex justify-between gap-3">
              <span>{new Date(r.measuredAt!).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</span>
              <span>{r.heightCm} cm · {r.weightKg.toFixed(1)} kg · BMI {r.bmi}{r.bmiSource==="manual" && " (manual)"} {r.bodyFatPercent!=null && "· "+(r.fatSource==="BMI"||r.fatSource==="Tape"?"≈":"")+r.bodyFatPercent+"%"}</span>
            </li>)}
          </ul>
        </details>}
        <button className="primary" disabled={!ok}>Save measurements</button>
      </form>
    </div>
  </dialog>;
}
