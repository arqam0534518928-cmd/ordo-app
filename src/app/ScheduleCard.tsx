import { useLayoutEffect, useRef, useState, type HTMLAttributes, type PointerEvent } from "react";
import gsap from "gsap";
import { clock, defaultDuration, type Task } from "./model";
import { SessionLabel } from "./Recurring";

type Placement={start:number;lane:number;count:number};

// Split each connected group of overlapping appointments into reusable lanes.
export function placeTasks(tasks:Task[]){
  const result=new Map<Task,Placement>();
  let ends:number[]=[], group:Placement[]=[];
  function finish(){
    for(const item of group)item.count=ends.length;
    ends=[];
    group=[];
  }
  for(const task of tasks.filter(t=>t.time).sort((a,b)=>a.time.localeCompare(b.time))){
    const [hours,minutes]=task.time.split(":").map(Number);
    const start=hours*60+minutes;
    if(ends.every(end=>end<=start))finish();
    let lane=ends.findIndex(end=>end<=start);
    if(lane===-1)lane=ends.length;
    ends[lane]=start+(task.durationMinutes??defaultDuration);
    const item={start,lane,count:1};
    group.push(item);
    result.set(task,item);
  }
  finish();
  return result;
}

function duration(minutes:number){
  const hours=Math.floor(minutes/60), rest=minutes%60;
  return [hours && hours+" hr",rest && rest+" min"].filter(Boolean).join(" ");
}

type Props=Pick<HTMLAttributes<HTMLElement>,"onDragStart"|"onDragEnd"|"children"> & {
  task:Task; placement?:Placement; paused:boolean; edit:()=>void; save:(minutes:number)=>void;
};

export function ScheduleCard({task,placement,paused,edit,save,children,...drag}:Props){
  const initial=task.durationMinutes??defaultDuration;
  const [preview,setPreview]=useState<number|null>(null);
  const resizing=preview!==null;
  const minutes=preview??initial;
  const session=useRef<{id:number;update:(y:number)=>number;stop:()=>void}|null>(null);
  const grip=useRef<HTMLDivElement>(null);
  const maximum=placement?Math.max(initial,1440-placement.start):1440;
  const clamp=(value:number)=>Math.max(1,Math.min(maximum,value));

  useLayoutEffect(()=>()=>{
    session.current?.stop();
    session.current=null;
  },[]);
  useLayoutEffect(()=>{
    if(paused || !resizing)return;
    const ctx=gsap.context(()=>{
      gsap.timeline().fromTo(grip.current!.firstElementChild,{scaleX:1},{scaleX:1.55,duration:.18,ease:"power2.out"})
        .from(".resize-value",{opacity:0,y:5,duration:.15},0);
    },grip);
    return ()=>ctx.revert();
  },[resizing,paused]);

  function begin(e:PointerEvent<HTMLDivElement>){
    if(e.button!==0 || !e.isPrimary || session.current)return;
    e.preventDefault();
    const handle=e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const scroll=handle.closest<HTMLElement>(".hour-scroll")!;
    const pixels=handle.closest<HTMLElement>(".hour-row")!.offsetHeight/60;
    const origin=e.clientY+scroll.scrollTop;
    let y=e.clientY, frame=0, moved=false;
    function update(next:number){
      y=next;
      const delta=(y+scroll.scrollTop-origin)/pixels;
      const value=Math.abs(delta)<2.5?initial:clamp(Math.round((initial+delta)/5)*5);
      setPreview(value);
      return value;
    }
    function tick(){
      if(moved){
        const box=scroll.getBoundingClientRect();
        const step=Math.max(0,y-box.bottom+28)-Math.max(0,box.top+78-y);
        if(step){
          scroll.scrollTop+=Math.max(-12,Math.min(12,step*.3));
          update(y);
        }
      }
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    session.current={id:e.pointerId,update(next){moved ||= Math.abs(next-e.clientY)>3;return update(next)},stop:()=>cancelAnimationFrame(frame)};
    setPreview(initial);
  }
  function finish(e:PointerEvent<HTMLDivElement>){
    const current=session.current;
    if(!current || current.id!==e.pointerId)return;
    current.stop();
    session.current=null;
    const value=e.type==="pointerup"?current.update(e.clientY):initial;
    setPreview(null);
    if(value!==initial)save(value);
  }
  const style=placement?{
    top:(placement.start%60)/60*100+"%",height:minutes/60*100+"%",
    left:"calc("+placement.lane/placement.count*100+"% + 2px)",
    width:"calc("+100/placement.count+"% - 4px)",
  }:undefined;
  return <article className="scheduled" data-done={task.done} data-resizing={resizing}
    data-session={task.series?task.area:undefined} data-skipped={task.skipped}
    style={style} draggable={!resizing} {...drag}>
    {children}
    <button className="slot-edit" aria-label={"Edit "+task.title}
      title={task.title+" · "+clock(task.time)+" · "+duration(minutes)} onClick={edit}>
      <strong dir="auto">{task.title}</strong>
      {task.series&&<SessionLabel task={task}/>}
      <span className="time-detail">{clock(task.time)} <small>{duration(minutes)}</small></span>
    </button>
    {placement && <div ref={grip} className="duration-grip" role="slider" tabIndex={0}
      aria-label={"Duration of "+task.title} aria-orientation="vertical"
      aria-valuemin={1} aria-valuemax={maximum} aria-valuenow={minutes} aria-valuetext={duration(minutes)}
      onPointerDown={begin} onPointerMove={e=>{if(session.current?.id===e.pointerId)session.current.update(e.clientY)}}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
      onKeyDown={e=>{
        if(resizing || !["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key))return;
        e.preventDefault();
        const step=e.shiftKey?1:5;
        save(clamp(initial+(["ArrowDown","ArrowRight"].includes(e.key)?step:-step)));
      }}>
      <i/>{resizing && <output className="resize-value">{duration(minutes)}</output>}
    </div>}
  </article>;
}
