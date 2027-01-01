import { useGlass } from "./DialogGlass";
import { flushSync } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, CalendarRange, CornerDownLeft, Dumbbell, ListPlus, PersonStanding, Receipt, Search, Settings, Sun, Wallet, X } from "lucide-react";
import type { View } from "./motion";

export const menu = [
  { icon: Sun, name: "Today" }, { icon: CalendarRange, name: "Week" },
  { icon: PersonStanding, name: "Body" }, { icon: Wallet, name: "Finance" },
  { icon: Settings, name: "Settings" },
] as const;
const commands=[
  {icon:ListPlus,name:"Add task",keywords:"new todo مهمة"},
  {icon:Receipt,name:"Add expense",keywords:"money spending transaction مصروف"},
  {icon:Dumbbell,name:"Log workout",keywords:"add exercise training تمرين"},
  ...menu,
] as const;
export type Command=View|"Add task"|"Add expense"|"Log workout";

export default function Commands({run,paused,active,setActive}:{
  run:(command:Command)=>void;paused:boolean;active:boolean;setActive:(value:boolean)=>void;
}){
  const [query,setQuery]=useState("");
  const [index,setIndex]=useState(0);
  const ref=useRef<HTMLDialogElement>(null);
  const {close,cancel,exit}=useGlass(ref,()=>setActive(false),active);
  const filtered=commands.filter(c=>(c.name+" "+("keywords" in c?c.keywords:"")).toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(()=>{
    function open(e:KeyboardEvent){
      if(!(e.ctrlKey||e.metaKey)||(e.code!=="KeyK"&&e.key.toLowerCase()!=="k")||e.repeat)return;
      e.preventDefault();
      if(active)close();else setActive(true);
    }
    window.addEventListener("keydown",open);
    return ()=>window.removeEventListener("keydown",open);
  },[active,setActive]);
  useLayoutEffect(()=>{
    if(!active){setQuery("");setIndex(0);return;}
    ref.current?.querySelector("input")?.focus();
  },[active]);
  function choose(name:Command){
    exit(()=>{
      // Unmount the underlying editor before another command reuses its panel.
      flushSync(()=>{
        document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach(el=>{
          if(el!==ref.current)el.dispatchEvent(new CustomEvent("cancel",{cancelable:true,detail:"command"}));
        });
        setActive(false);
      });
      run(name);
    });
  }
  if(!active)return null;
  return <dialog className="command-bar" aria-label="Quick commands" ref={ref} onCancel={cancel}
    onClick={e=>{if(e.target===ref.current)close();}}>
    <div>
      <div className="cmd-input"><Search size={20}/>
        <input aria-label="Search commands" placeholder="Search pages or actions…" value={query} autoComplete="off"
          role="combobox" aria-controls="commands" aria-expanded aria-activedescendant={filtered.length?"cmd-"+index:undefined}
          onChange={e=>{setQuery(e.target.value);setIndex(0);}}
          onKeyDown={e=>{
            if(!filtered.length)return;
            if(e.key==="Enter"){e.preventDefault();choose(filtered[index].name);}
            if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;
            e.preventDefault();
            const next=(index+(e.key==="ArrowDown"?1:-1)+filtered.length)%filtered.length;
            setIndex(next);document.getElementById("cmd-"+next)?.scrollIntoView({block:"nearest"});
          }}/>
        <button aria-label="Close commands" onClick={close}><X size={18}/></button>
      </div>
      <div id="commands" role="listbox">
        {filtered.map(({name,icon:Icon},i)=><button role="option" id={"cmd-"+i} key={name} aria-selected={index===i}
          className="cmd-item" onPointerMove={()=>setIndex(i)} onClick={()=>choose(name)}>
          <Icon size={18}/>{name}{index===i?<CornerDownLeft size={15}/>:<ArrowRight size={15}/>}
        </button>)}
        {!filtered.length&&<p>No matching commands</p>}
      </div>
    </div>
  </dialog>;
}
