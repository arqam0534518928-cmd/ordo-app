import {useEffect,useId,useState} from "react";
import {Rotate3D} from "lucide-react";
import {back,front,type Muscle} from "../Anatomy";
import type {Group,Session} from "./data";

const muscles:Record<Group,Muscle[]>={
  Legs:["Quads","Hamstrings","Calves","Glutes"],Core:["Abs","Obliques","Lower back"],
  Back:["Upper back","Lats","Traps"],Chest:["Chest"],Arms:["Biceps","Triceps","Forearms"],Shoulders:["Shoulders"],
};
export function HeatMap({targets,rear=false}:{targets:Group[];rear?:boolean}){
  const center=rear?937:321;
  const clip=useId();
  const active=new Set(targets.flatMap(g=>muscles[g]??[]));
  return <svg className="pro-figure" aria-hidden viewBox={center-306+" 0 612 1254"}>
    <defs><clipPath id={clip}><rect x={center-306} y="0" width="612" height="1254"/></clipPath></defs>
    <image href="/anatomy.webp" crossOrigin="anonymous" width="1254" height="1254" clipPath={"url(#"+clip+")"}/>
    <g className="pro-heat">
      {Object.entries(rear?back:front).map(([key,path])=>active.has(key as Muscle)&&<g key={key}>
        <path d={path}/><path d={path} transform={"translate("+center*2+" 0) scale(-1 1)"}/>
      </g>)}
    </g>
  </svg>;
}
export function RecentMap({sessions}:{sessions:Session[]}){
  const [now,setNow]=useState(Date.now);
  const [rear,setRear]=useState<boolean|null>(null);
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),60000);
    return ()=>clearInterval(timer);
  },[]);
  const targets=[...new Set(sessions.filter(s=>{
    const age=now-Date.parse(s.start);
    return age>=0&&age<48*3600000;
  }).flatMap(s=>s.targets))];
  const visible=rear ?? (targets.length===1&&targets[0]==="Back");
  return <button type="button" className="h-recent" onClick={()=>setRear(!visible)}
    title={targets.join(", ")||"No recent targets"} aria-label={"Last 48 hours, "+(targets.join(", ")||"no targets")+". Show "+(visible?"front":"back")}>
    <HeatMap targets={targets} rear={visible}/>
    <span><Rotate3D size={13}/>48h</span>
  </button>;
}
