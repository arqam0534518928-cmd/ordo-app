import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Check, Trash2 } from "lucide-react";
import gsap from "gsap";
import { clock, toggleSkip, type Task } from "./model";
import { SessionLabel, SessionActions } from "./Recurring";
import { flyTask, type TaskFlight } from "./taskFlight";

type Props = {
  tasks: Task[]; paused: boolean; empty: ReactNode;
  flight?: RefObject<TaskFlight | null>;
  onChange: (tasks: Task[]) => void; onEdit: (index: number,remove?:boolean) => void;
};

export default function TaskList({tasks, flight, paused, empty, onChange, onEdit}: Props) {
  const [spark, setSpark] = useState<Task | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const previous = useRef(tasks.length);
  const lastId = tasks.at(-1)?.id;

  useLayoutEffect(() => {
    const added = tasks.length > previous.current;
    previous.current = tasks.length;
    const pending = flight?.current;
    if (flight) flight.current = null;
    const el = list.current;
    if (!added || !el || el.closest("[inert]")) return;
    if (!paused && pending && pending.id === lastId) return flyTask(el, pending);
    el.scrollTo({top:el.scrollHeight,behavior:paused?"instant":"smooth"});
    if (paused) return;
    const tween = gsap.fromTo(el.lastElementChild,{opacity:0,y:9},{opacity:1,y:0,duration:.45,clearProps:"opacity,transform"});
    return () => { tween.revert(); };
  }, [tasks.length, lastId, paused, flight]);

  function deleteTask(i:number) {
    const row=list.current?.children[i];
    if(row && !paused && tasks.length>1) {
      const moving=Array.from(row.parentElement!.children).slice(i,-1);
      if(moving.length) gsap.fromTo(moving,{y:row.clientHeight},{y:0,duration:.24,ease:"power3.out",overwrite:"auto",clearProps:"transform"});
    }
    if(spark===tasks[i]) setSpark(null);
    onChange(tasks.filter((_,j)=>i!==j));
  }
  return <div className="task-list" ref={list}>
    {tasks.map((task,i)=><div key={task.id??i} className="task-line" data-session={task.series?task.area:undefined} data-skipped={task.skipped}>
      <button className="complete" disabled={task.skipped} onClick={()=>{
        const next={...task,done:!task.done};
        setSpark(next.done && !paused?next:null);
        onChange(tasks.map((t,j)=>i===j?next:t));
      }} aria-pressed={task.done}
        title={task.title+" · "+task.area}>
        <span className="check">{task.done && <><Check size={14} strokeWidth={3.2}/>
          {spark && spark.id===task.id && <span className="burst" aria-hidden>{Array.from({length:9},(_,k)=>
            <i key={k} onAnimationEnd={k===8?()=>setSpark(null):undefined}
              style={{rotate:k*40+"deg",animationDelay:k%3*.036+"s"}}/>)}</span>}</>}</span>
        {task.series?<span className="session-copy"><span className="truncate" dir="auto">{task.title}</span>
          <SessionLabel task={task}/></span>:<span className="truncate" dir="auto">{task.title}</span>}
        {!task.series&&<span className="task-area" title={task.area} aria-label={task.area} style={{animationDelay:-i*.48+"s"}}>
          <i/>{task.area}
        </span>}
      </button>
      {task.series?<SessionActions task={task} remove={()=>onEdit(i,true)}
        change={()=>onChange(tasks.map(t=>t===task?toggleSkip(t):t))}/>:<button type="button" className="delete-task" aria-label={"Delete task: "+task.title}
        title="Delete task" onClick={()=>deleteTask(i)}>
        <Trash2 size={15} strokeWidth={1.8}/>
      </button>}
      <button className="time" aria-label={"Edit "+task.title} title={task.series?"Edit time or delete series":"Edit task"} onClick={()=>onEdit(i)}>
        {clock(task.time)}
      </button>
    </div>)}
    {!tasks.length && empty}
  </div>;
}
