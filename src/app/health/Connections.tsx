import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bike, CalendarDays, Scale, Watch, type LucideIcon } from "lucide-react";
import { dateKey, offsetDate, read } from "../model";
import { readingsKey, validReading, type BodyReading } from "../measurements";
import { Modal } from "./Devices";
import type { Provider, Snapshot } from "./data";

type GoogleToken={access_token:string;expires_in:number;error?:string};
type GoogleIdentity={accounts:{oauth2:{
  initTokenClient:(options:{client_id:string;scope:string;callback:(response:GoogleToken)=>void;error_callback:()=>void})=>{requestAccessToken:()=>void};
  revoke:(access:string,complete:()=>void)=>void;
}}};
const identity=()=> (window as Window & {google?:GoogleIdentity}).google?.accounts.oauth2;
const clientKey="ordo:calendar-client";
const dayCount=(dates:string[])=>new Set(dates.map(d=>dateKey(new Date(d)))).size;

// Request read-only access on demand. Neither tokens nor events go to Ordo storage.
export function useCalendar(){
  const token=useRef("");
  const expiry=useRef<ReturnType<typeof setTimeout>>(undefined);
  const request=useRef<AbortController|null>(null);
  const [status,setStatus]=useState("Not linked");
  const [days,setDays]=useState(0);
  const [busy,setBusy]=useState(false);
  const [linked,setLinked]=useState(false);
  useEffect(()=>()=>{clearTimeout(expiry.current);request.current?.abort()},[]);
  function reset(text:string){
    token.current="";clearTimeout(expiry.current);request.current?.abort();
    setDays(0);setStatus(text);setBusy(false);setLinked(false);
  }
  async function sync(){
    if(!token.current)return;
    request.current?.abort();
    const controller=request.current=new AbortController();
    setBusy(true);setStatus("Syncing");
    const now=new Date();
    const params=new URLSearchParams({timeMin:new Date(offsetDate(now,-29).setHours(0,0,0,0)).toISOString(),
      timeMax:now.toISOString(),singleEvents:"true",fields:"nextPageToken,items(start)",maxResults:"2500"});
    const dates=new Set<string>();
    try{
      do {
        const response=await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events?"+params,{
          headers:{Authorization:"Bearer "+token.current},signal:controller.signal,cache:"no-store"});
        if(response.status===401){reset("Reconnect");return}
        if(!response.ok)throw Error();
        const page:{nextPageToken?:string;items?:{start?:{date?:string;dateTime?:string}}[]}=await response.json();
        for(const {start} of page.items??[]){
          const day=start?.dateTime?new Date(start.dateTime):start?.date?new Date(start.date+"T12:00:00"):null;
          if(day&&+day>=Date.parse(params.get("timeMin")!))dates.add(dateKey(day));
        }
        if(!page.nextPageToken)break;
        params.set("pageToken",page.nextPageToken);
      }while(!controller.signal.aborted);
      if(!controller.signal.aborted){setDays(dates.size);setStatus("Live")}
    }catch{if(!controller.signal.aborted)setStatus("Sync failed")}
    finally{if(!controller.signal.aborted)setBusy(false)}
  }
  function authorize(id:string){
    const fail=()=>{setStatus("Not authorized");setBusy(false)};
    try{
      const google=identity();
      if(!google)return fail();
      setBusy(true);
      google.initTokenClient({client_id:id,scope:"https://www.googleapis.com/auth/calendar.events.readonly",
        error_callback:fail,callback:result=>{
          if(result.error||!result.access_token)return fail();
          try{localStorage.setItem(clientKey,JSON.stringify(id))}catch{}
          token.current=result.access_token;setLinked(true);
          clearTimeout(expiry.current);
          expiry.current=setTimeout(()=>reset("Reconnect"),Number(result.expires_in)*1000);
          void sync();
        }}).requestAccessToken();
    }catch{fail()}
  }
  function disconnect(){
    if(token.current)identity()?.revoke(token.current,()=>{});
    reset("Not linked");
  }
  return {status,days,linked,busy,sync,authorize,disconnect};
}

function CalendarSetup({connect,close}:{connect:(id:string)=>void;close:()=>void}){
  const [state,setState]=useState(identity()?"Ready":"Loading Google…");
  useEffect(()=>{
    if(identity())return;
    const script=document.createElement("script");
    script.src="https://accounts.google.com/gsi/client";
    script.async=true;script.onload=()=>setState("Ready");
    script.onerror=()=>setState("Unable to load Google. Reopen to retry.");
    document.head.appendChild(script);
    return ()=>script.remove();
  },[]);
  return <Modal title="Google Calendar" close={close}>{finish=><form onSubmit={e=>{
    e.preventDefault();connect(String(new FormData(e.currentTarget).get("client")).trim());finish();
  }}>
    <p>Enable Calendar API for a Google web OAuth client. Add this authorized JavaScript origin <code>{location.origin}</code></p>
    <label>OAuth client ID<input name="client" required pattern=".+\.apps\.googleusercontent\.com"
      defaultValue={read<string>(clientKey)??process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID??""} placeholder="….apps.googleusercontent.com"/></label>
    <p>Read-only access to count days with events on your primary calendar. Reconnect when the session expires.</p>
    <button className="primary" disabled={state!=="Ready"}>{state==="Ready"?"Continue with Google":state}</button>
  </form>}</Modal>;
}

function Source({icon:Icon,name,status,days,detail,children}:{icon:LucideIcon;name:string;status:string;days:number;detail:string;children:ReactNode}){
  return <div data-h-in><section className="card athlete-card ath-source">
    <div className="h-row"><h2><Icon/>{name}</h2><span className="ath-status" data-live={status==="Live"}>{status}</span></div>
    <div className="h-row"><div><strong>{days}</strong> {days===1?"day":"days"}<p>{detail}</p></div>{children}</div>
  </section></div>;
}

export function Connections({snapshot,failed,busy,calendar,open,settings}:{
  snapshot:Snapshot|null;failed:boolean;busy:boolean;calendar:ReturnType<typeof useCalendar>;
  open:(p:Provider|"fitdays")=>void;settings:()=>void;
}){
  const [setup,setSetup]=useState(false);
  const records=read<BodyReading[]>(readingsKey);
  const dates=Array.isArray(records)?records.filter(r=>validReading(r)&&r.measuredAt&&r.source!=="example").map(r=>r.measuredAt!):[];
  const devices=snapshot?.devices;
  const status=(id:keyof Snapshot["devices"])=>{
    const device=devices?.[id];
    if(busy)return "Syncing";
    if(failed||device?.error)return "Sync failed";
    return device?.connected?"Live":id==="withings"?"Manual":device?.configured?"Ready":"Not linked";
  };
  const whoop=snapshot?.demo?[]:[...(snapshot?.vitals.trend??[]).map(d=>d.wake),...(snapshot?.vitals.activities??[]).map(a=>a.start)];
  const wahoo=snapshot?.sessions.filter(s=>s.source==="Wahoo").map(s=>s.start)??[];
  return <>
    <div className="ath-sources">
      <Source icon={Watch} name="WHOOP" status={status("whoop")} days={dayCount(whoop)} detail="Sleep, recovery & activity · Last 14 days">
        <button className="h-action" onClick={()=>open("whoop")}>{devices?.whoop.connected?"Manage":"Connect"}</button></Source>
      <Source icon={Bike} name="Wahoo" status={status("wahoo")} days={dayCount(wahoo)} detail="Workout days in loaded history">
        <button className="h-action" onClick={()=>open("wahoo")}>{devices?.wahoo.connected?"Manage":"Connect"}</button></Source>
      <Source icon={Scale} name="Smart Scale / Fitdays" status={status("withings")} days={dayCount(dates)} detail="Saved scale & manual readings">
        <div><button className="h-action" onClick={()=>open("fitdays")}>Add reading</button>
        <button className="ath-link" onClick={settings}>Withings settings</button></div></Source>
      <Source icon={CalendarDays} name="Google Calendar" status={calendar.busy?"Syncing":calendar.status} days={calendar.days} detail="Event days · Last 30 days">
        <button className="h-action" disabled={calendar.busy} onClick={()=>calendar.linked?calendar.disconnect():setSetup(true)}>{calendar.linked?"Disconnect":"Connect"}</button></Source>
    </div>
    {setup&&<CalendarSetup close={()=>setSetup(false)} connect={calendar.authorize}/>}
  </>;
}
