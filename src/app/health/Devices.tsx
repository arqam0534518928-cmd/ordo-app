import { LuxuryGlassModal, useGlass, GlassSwitch, HeroNumber } from "../DialogGlass";
import { useRef,useState,type ReactNode } from "react";
import { Bike, Scale, Settings2, Watch, X } from "lucide-react";
import { measurement,type BodyReading } from "../measurements";
import type { Provider, Snapshot } from "./data";

const names={whoop:"WHOOP",wahoo:"Wahoo",fitdays:"Smart Scale"};
const icons={whoop:Watch,wahoo:Bike,fitdays:Scale};
const list=["whoop","wahoo","fitdays"] as const;
export function Devices({devices,reading,open}:{devices?:Snapshot["devices"];reading:BodyReading|null;open:(p:Provider|"fitdays")=>void}){
  return <section className="card h-panel h-devices">
    <div className="h-row"><h2>Connected Devices</h2>
      <button className="mini" aria-label="Device settings" onClick={()=>open("whoop")}><Settings2 size={19}/></button>
    </div>
    {list.map(id=>{
      const Icon=icons[id];
      const status=id==="fitdays"?null:devices?.[id];
      const manual=id==="fitdays"&&reading?.source==="fitdays";
      return <div className="h-device" key={id}>
        <span className="h-icon"><Icon size={23}/></span>
        <div><b>{names[id]}</b><p>{id==="fitdays"?devices?.withings?.connected?"Withings · Connected":"Fitdays · Manual":status?.error?"Sync failed":status?.connected?"Connected":status?.configured?"Ready to link":"Not connected"}</p></div>
        <button className="h-action" onClick={()=>{
          if(status?.configured&&!status.connected) location.assign("/api/auth/"+id);
          else open(id);
        }}>{status?.connected?"Manage":manual?"Update":id==="fitdays"&&devices?.withings?.connected?"Manual":"Connect"}</button>
      </div>;
    })}
  </section>;
}

export function Modal({title,children,close:dismiss}:{title:string;children:ReactNode|((close:()=>void)=>ReactNode);close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  const {close,cancel}=useGlass(ref,dismiss);
  return <LuxuryGlassModal className="ordo-panel h-modal" ref={ref} onCancel={cancel} aria-labelledby="health-title">
    <div className="p-6">
      <div className="h-row mb-5"><h2 className="text-xl font-semibold" id="health-title">{title}</h2>
        <button className="mini" aria-label="Close" onClick={close}><X size={19}/></button></div>
      {typeof children==="function"?children(close):children}
    </div>
  </LuxuryGlassModal>;
}

export function Setup({initial,devices,refresh}:{initial:Provider;devices?:Snapshot["devices"];refresh:()=>void}){
  const [id,setId]=useState(initial);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const status=devices?.[id];
  const path="/api/auth/"+id;
  async function submit(values?:FormData){
    setBusy(true);setError(false);
    try{
      const res=await fetch(path,{method:values?"POST":"DELETE",headers:{"Content-Type":"application/json"},
        body:values?JSON.stringify(Object.fromEntries(values)):undefined});
      if(!res.ok)throw Error();
      if(values)location.assign(path);
      else refresh();
    }catch{setError(true)}
    finally{setBusy(false)}
  }
  return <>
    <GlassSwitch className="h-switch mb-4" label="Device" index={id==="whoop"?0:1}>{(["whoop","wahoo"] as const).map(p=>
      <button key={p} disabled={busy} onClick={()=>{setId(p);setError(false)}} aria-pressed={p===id}>{names[p]}</button>)}</GlassSwitch>
    <form key={id} onSubmit={e=>{e.preventDefault();void submit(new FormData(e.currentTarget))}}>
      <p>Register this exact redirect URL in your {names[id]} developer app.
        <code>{location.origin+path}</code></p>
      {status?.configured?<><p>{status.connected?"Account linked. Disconnecting clears this server session.":"API credentials configured."}</p>
        <button className="primary" type="button" onClick={()=>location.assign(path)}>{status.connected?"Reconnect":"Connect"} {names[id]}</button>
        {(status.connected||status.sessionKeys)&&<button type="button" disabled={busy} onClick={()=>submit()}>{status.connected?"Disconnect":"Clear session keys"}</button>}
      </>:<>
        <p>Use .env.local for permanent setup, or enter credentials for this local server session (up to 7 days).</p>
        <label>Client ID<input required name="client_id" autoComplete="off" maxLength={1024} placeholder={id.toUpperCase()+"_CLIENT_ID"}/></label>
        <label>Client secret<input required type="password" name="client_secret" autoComplete="new-password" maxLength={1024} placeholder={id.toUpperCase()+"_CLIENT_SECRET"}/></label>
        <button disabled={busy} className="primary">Continue to {names[id]}</button>
      </>}
      {error&&<p role="alert">Could not save settings. Check your credentials and server origin.</p>}
    </form>
  </>;
}

export function ScaleForm({reading,save}:{reading:BodyReading|null;save:(reading:BodyReading)=>void}){
  const [error,setError]=useState(false);
  const current=reading?.source==="example"?null:reading;
  return <form onSubmit={e=>{
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const weight=Number(f.get("weight")),fat=Number(f.get("fat")),muscle=Number(f.get("muscle"));
    if(muscle>weight){setError(true);return}
    save({...measurement(Number(f.get("height")),weight,new Date().toISOString()),source:"fitdays",
      profile:current?.profile,bodyFatPercent:fat,muscleMassKg:muscle,fatSource:"manual"});
  }}>
    <HeroNumber label="Weight" unit="kg"><input type="number" name="weight" min="1" max="400" step=".01" required defaultValue={current?.weightKg}/></HeroNumber>
    <p>Enter your Fitdays values to update Body and Today. For a Withings scale, connect your account in Settings.</p>
    <div className="paired-fields">
      <label>Height (cm)<input type="number" name="height" min="35" max="260" step=".1" required defaultValue={current?.heightCm}/></label>
      <label>Body fat (%)<input type="number" name="fat" min=".1" max="99.9" step=".1" required defaultValue={current?.bodyFatPercent??""}/></label>
      <label>Muscle (kg)<input type="number" name="muscle" min=".1" max="400" step=".01" required defaultValue={current?.muscleMassKg??""}/></label>
    </div>
    {error&&<p role="alert">Muscle mass cannot exceed weight.</p>}
    <button className="primary">Save reading</button>
  </form>;
}
