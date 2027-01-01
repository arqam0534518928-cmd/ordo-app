import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { Palette, Mountain, Trees } from "lucide-react";
import gsap from "gsap";
import { Bike, CalendarDays, Check, ChevronRight, Copy, Droplets, Flame, Gauge, KeyRound, Scale, Target, Wallet, Watch, Zap } from "lucide-react";
import { SampleBadge } from "./Samples";
import type { Device, Snapshot } from "./health/data";
import { loadPlan, monthKey, planKey, readHistory } from "./finance/ledger";
import { CurrencyPicker, useCurrency } from "./finance/Currency";
import { preferenceKey, read, type Preferences } from "./model";
import { CloudSettings } from "./sync/Cloud";
import { watchRecords, writeRecord } from "./sync/storage";
import { readingsKey, validReading, type BodyReading } from "./measurements";

const providers=[
  {id:"whoop",name:"WHOOP",icon:Watch,caption:"Recovery & sleep"},
  {id:"wahoo",name:"Wahoo",icon:Bike,caption:"Workouts & performance"},
  {id:"withings",name:"Smart Scale",icon:Scale,caption:"Withings · Body composition"},
] as const;
const goals=[
  {key:"waterGoal",label:"Water",unit:"ml",icon:Droplets,max:20000},
  {key:"calorieGoal",label:"Calories",unit:"kcal",icon:Flame,max:30000},
  {key:"proteinGoal",label:"Protein",unit:"g",icon:Zap,max:2000},
] as const;
type Props={date:Date;prefs:Preferences;configure:(patch:Partial<Preferences>)=>void;commands:()=>void};

const themes=[
  {id:"volcano",name:"Volcano & Ember",icon:Mountain},
  {id:"nature",name:"Apple macOS Nature",icon:Trees},
] as const;

function Appearance({prefs,configure}:Pick<Props,"prefs"|"configure">){
  const active=prefs.theme==="nature"?"nature":"volcano";
  function select(theme:typeof active){
    if(theme===active)return;
    if(prefs.paused || matchMedia("(prefers-reduced-motion: reduce)").matches){
      configure({theme});
      return;
    }
    if(document.startViewTransition){
      document.startViewTransition(()=>flushSync(()=>configure({theme})));
    }else{
      const poster=document.createElement("div");
      poster.className="theme-fade "+active+"-preview";
      const app=document.querySelector(".app")!;
      app.append(poster);
      configure({theme});
      gsap.to(poster,{opacity:0,duration:.58,ease:"sine.inOut",onComplete:()=>poster.remove()});
    }
  }
  return <div className="settings-tile appearance">
    <section className="card" aria-labelledby="theme-heading">
      <h2 id="theme-heading"><Palette size={19}/>Appearance &amp; Themes</h2>
      <div className="theme-options">
        {themes.map(({id,name,icon:Icon})=><button type="button" key={id}
          className={"theme-option "+id+"-preview"} aria-pressed={active===id} onClick={()=>select(id)}>
          <span className="theme-check">{active===id && <Check size={16} strokeWidth={3}/>}</span>
          <span className="theme-name"><Icon size={18}/>{name}</span>
        </button>)}
      </div>
    </section>
  </div>;
}

function Connection({provider,status,refresh,locking,lock}:{
  provider:typeof providers[number];status?:Device;refresh:()=>void;locking:boolean;lock:(value:boolean)=>void;
}){
  const {id,name,caption,icon:Icon}=provider;
  const [error,setError]=useState("");
  const [copied,setCopied]=useState(false);
  const path="/api/auth/"+id;
  const redirect=location.origin+path;
  async function credentials(form?:HTMLFormElement){
    setError("");lock(true);
    try{
      const result=await fetch(path,{method:form?"POST":"DELETE",headers:{"Content-Type":"application/json"},
        body:form?JSON.stringify(Object.fromEntries(new FormData(form))):undefined});
      if(!result.ok)throw Error();
      form?.reset();
      refresh();
    }catch{setError("Could not update credentials. Check your values and server origin.");}
    finally{lock(false);}
  }
  return <div className="settings-tile"><section className="card device-card">
    <div className="setting-head">
      <span className="setting-icon"><Icon size={22}/></span>
      <div><h2>{name}</h2><p>{caption}</p></div>
      <span className="connection-state" data-on={status?.configured}>{status?.connected?"Linked":status?.configured?"Ready":"Offline"}</span>
    </div>
    <div className="callback">
      <span>Redirect URL</span>
      <button title="Copy redirect URL" onClick={async()=>{
        try{await navigator.clipboard.writeText(redirect);setCopied(true);}
        catch{setError("Select the redirect URL to copy it manually.");}
      }}><code>{redirect}</code>{copied?<Check size={15}/>:<Copy size={15}/>}</button>
    </div>
    <form onSubmit={e=>{e.preventDefault();void credentials(e.currentTarget);}}>
      <label>Client ID<input required name="client_id" autoComplete="off" maxLength={1024} pattern=".*\S.*"
        placeholder={status?.configured?"Configured":id.toUpperCase()+"_CLIENT_ID"} disabled={status?.connected}/></label>
      <label>Client secret<input required type="password" name="client_secret" autoComplete="new-password" maxLength={1024}
        pattern=".*\S.*" placeholder={status?.configured?"••••••••":id.toUpperCase()+"_CLIENT_SECRET"} disabled={status?.connected}/></label>
      <div className="key-actions">
        {!status?.connected&&<button disabled={locking||!status} className="save-key"><KeyRound size={15}/>{status?.configured?"Update keys":"Save keys"}</button>}
        {status?.configured&&<button className="connect" type="button" disabled={locking}
          onClick={()=>location.assign(path)}>{status.connected?"Reconnect":"Connect"}<ChevronRight size={15}/></button>}
        {(status?.connected||status?.sessionKeys)&&<button type="button" disabled={locking}
          onClick={()=>credentials()}>{status.connected?"Disconnect":"Clear"}</button>}
      </div>
    </form>
    {error&&<p role="alert">{error}</p>}
  </section></div>;
}

export default function Settings({date,prefs,configure,commands}:Props){
  const {code,display,store,rates}=useCurrency();
  const [devices,setDevices]=useState<Snapshot["devices"]>();
  const [revision,setRevision]=useState(0);
  const [locking,lock]=useState(false);
  const [error,setError]=useState("");
  const month=monthKey(date);
  const [monthly,setMonthly]=useState(()=>read<{budgets:Record<string,number>}>(planKey)?.budgets?.[month]);
  const [incoming,setIncoming]=useState(0);
  const height=useMemo(()=>{
    const items=read<BodyReading[]>(readingsKey);
    return prefs.scaleHeight??(Array.isArray(items)?items.find(r=>validReading(r)&&r.source!=="example")?.heightCm:undefined);
  },[prefs.scaleHeight,incoming]);
  useEffect(()=>watchRecords(key=>{
    if (key===planKey) setMonthly(read<{budgets:Record<string,number>}>(planKey)?.budgets?.[month]);
    if (key===planKey || key===preferenceKey || key===readingsKey) setIncoming(i=>i+1);
  }),[month]);
  const refresh=()=>setRevision(r=>r+1);
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/sync/health?status=1",{signal:controller.signal,cache:"no-store"}).then(res=>{
      if(!res.ok)throw Error();return res.json();
    }).then(data=>{setDevices(data);setError("");}).catch(()=>{
      if(!controller.signal.aborted)setError("Cannot reach the local device service.");
    });
    return ()=>controller.abort();
  },[revision]);
  function budget(value:number){
    try{
      const plan=loadPlan(date,readHistory());
      plan.budgets[month]=store(value);
      writeRecord(planKey,plan);
      setMonthly(plan.budgets[month]);setError("");
    }catch{setError("Unable to save the monthly budget.");}
  }
  const fallback=prefs.budget*new Date(date.getFullYear(),date.getMonth()+1,0).getDate();
  return <div className="settings-view">
    <header>
      <div className="date flex items-center gap-2"><CalendarDays size={16}/>{date.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})}</div>
      <div className="settings-title"><h1>Settings</h1><SampleBadge/></div>
    </header>
    <Appearance prefs={prefs} configure={configure}/>
    <div className="settings-grid">
      {providers.map(provider=><Connection key={provider.id} provider={provider} status={devices?.[provider.id]}
        refresh={refresh} locking={locking} lock={lock}/>)}
    </div>
    <p className="session-note">Keys stay in the local server session for up to 7 days or until restart. Use .env.local for permanent setup. Add Fitdays readings manually in Body.</p>
    {error&&<p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
    <div className="settings-grid" key={incoming}>
      <div className="settings-tile"><section className="card">
        <h2><Target/>Daily goals</h2>
        {goals.map(({key,label,unit,icon:Icon,max})=><label key={key} className="setting-value">
          <Icon/>{label}<input type="number" min={1} max={max} name={key} required defaultValue={prefs[key]}
            onChange={e=>{if(e.target.validity.valid)configure({[key]:e.target.valueAsNumber});}}/><span>{unit}</span>
        </label>)}
      </section></div>
      <div className="settings-tile"><section className="card">
        <h2><Wallet/>Budget</h2>
        <CurrencyPicker/>
        <label className="setting-value">Monthly budget<input type="number" name="monthly" min="0" max="999999999" step=".01" required
          key={month+code+rates.date} defaultValue={display(monthly??fallback*100)} onChange={e=>{if(e.target.validity.valid)budget(e.target.valueAsNumber);}}/><span>{code}</span></label>
        <label className="setting-value">Daily budget<input type="number" name="budget" min="0" max="999999999" step=".01" required
          key={code+rates.date} defaultValue={display(prefs.budget*100)} onChange={e=>{if(e.target.validity.valid)configure({budget:store(e.target.valueAsNumber)/100});}}/><span>{code}</span></label>
        <p>Monthly limit for {date.toLocaleDateString("en-US",{month:"long",year:"numeric"})}. Daily limit applies to Today.</p>
      </section></div>
      <div className="settings-tile"><section className="card">
        <h2><Gauge/>Preferences</h2>
        <label className="setting-value" title="Used to calculate BMI with Withings readings">Your height<input type="number" name="scaleHeight" min="35" max="260" step=".1" defaultValue={height} placeholder="—"
          onChange={e=>{if(e.target.validity.valid)configure({scaleHeight:e.target.value?e.target.valueAsNumber:undefined});}}/><span>cm</span></label>
        <label className="setting-value">Reduce motion<input type="checkbox" name="pause" checked={prefs.paused}
          onChange={e=>configure({paused:e.target.checked})}/></label>
        <label className="setting-value">Mute navigation sounds<input type="checkbox" name="mute" checked={!!prefs.muted}
          onChange={e=>configure({muted:e.target.checked})}/></label>
        <button className="shortcut" onClick={commands}>Quick commands <kbd>Ctrl + K</kbd></button>
      </section></div>
    </div>
    <p className="session-note">Goals, budgets and preferences save automatically on this device and sync when connected.</p>
    <CloudSettings/>
  </div>;
}
