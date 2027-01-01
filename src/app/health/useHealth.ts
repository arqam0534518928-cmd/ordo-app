import { useEffect, useState } from "react";
import { offsetDate } from "../model";
import type { Snapshot } from "./data";

// One dated snapshot for the dashboard, Body and Sleep. A new date never
// displays a previous day's readings, even during fast back/forward clicks.
export function useHealth(date:Date|null, enabled:boolean) {
  const since=date ? new Date(date).setHours(0,0,0,0) : null;
  const [result,setResult]=useState<{since:number;data:Snapshot}|null>(null);
  const [revision,setRevision]=useState(0);
  const [loading,setLoading]=useState(false);
  const [failed,setFailed]=useState(false);
  const refresh=()=>setRevision(n=>n+1);

  useEffect(()=>{
    if(!enabled || since===null)return;
    const reload=()=>{if(!document.hidden)refresh()};
    const timer=setInterval(reload,5*60*1000);
    document.addEventListener("visibilitychange",reload);
    window.addEventListener("online",reload);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener("visibilitychange",reload);
      window.removeEventListener("online",reload);
    };
  },[enabled,since]);

  useEffect(()=>{
    if(!enabled || since===null)return;
    const controller=new AbortController();
    const midnight=(n:number)=>String(offsetDate(new Date(since),n).setHours(0,0,0,0));
    const params=new URLSearchParams({since:String(since),until:midnight(1),weekStart:midnight(-13)});
    setLoading(true);
    setFailed(false);
    fetch("/api/sync/health?"+params,{cache:"no-store",signal:controller.signal})
      .then(res=>{if(!res.ok)throw Error();return res.json()})
      .then((data:Snapshot)=>{if(!controller.signal.aborted)setResult({since,data})})
      .catch(()=>{if(!controller.signal.aborted)setFailed(true)})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    return ()=>controller.abort();
  },[since,revision,enabled]);

  const snapshot=result?.since===since?result.data:null;
  function append(page:Pick<Snapshot,"sessions"|"nextPage">) {
    setResult(prev=>{
      if(!prev || prev.data!==snapshot)return prev;
      const ids=new Set(snapshot.sessions.map(s=>s.id));
      return {...prev,data:{...snapshot,nextPage:page.nextPage,
        sessions:[...snapshot.sessions,...page.sessions.filter(s=>!ids.has(s.id))]}};
    });
  }
  return {snapshot,refresh,revision,failed,busy:loading||(!snapshot&&!failed),append};
}
