import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import gsap from "gsap";

export type View = "Today" | "Week" | "Body" | "Finance" | "Settings";
const views = { Today: ".board", Week: ".week-view", Body: ".health-view", Finance: ".finance-view", Settings:".settings-view" };

// Composite the short annual reveal in one layer. The buttons remain in the
// layout and own focus, hover, tooltips and the final live state.
export function revealYear(tl:gsap.core.Timeline,root:HTMLElement,at:number){
  const grid=root.querySelector<HTMLElement>(".f-pixels");
  const canvas=grid?.querySelector("canvas");
  const ctx=canvas?.getContext("2d");
  if(!grid||!canvas||!ctx)return;
  const buttons=Array.from(grid.querySelectorAll<HTMLElement>(".f-pixel"));
  const duration=.43,stagger=.8,clock={time:0};
  const ease=gsap.parseEase("back.out(1.7)");
  const width=grid.clientWidth,height=grid.clientHeight;
  if(!width||!height)return;
  const ratio=Math.min(2,window.devicePixelRatio);
  canvas.width=Math.ceil(width*ratio);
  canvas.height=Math.ceil(height*ratio);
  ctx.scale(ratio,ratio);
  const cells=buttons.map((el,i)=>({el,x:el.offsetLeft,y:el.offsetTop,size:el.offsetWidth,
    start:i*stagger/(buttons.length-1)}));
  const colors=new Map<string,string>();
  grid.classList.add("is-building");
  function finish(){
    grid!.classList.remove("is-building");
    canvas!.width=0;
  }
  tl.to(clock,{time:duration+stagger,duration:duration+stagger,ease:"none",onUpdate:()=>{
    ctx.clearRect(0,0,width,height);
    for(const {el,x,y,size,start} of cells){
      if(start>clock.time)break;
      const scale=ease(Math.min(1,(clock.time-start)/duration));
      const side=size*scale;
      const shift=(size-side)/2;
      const key=el.dataset.level!;
      if(!colors.has(key))colors.set(key,getComputedStyle(el).backgroundColor);
      ctx.fillStyle=colors.get(key)!;
      ctx.globalAlpha=Math.min(1,scale);
      ctx.beginPath();
      ctx.roundRect(x+shift,y+shift,side,side,Math.min(3,side/3));
      ctx.fill();
    }
  },onComplete:finish},at);
  return finish;
}

// Use one GSAP playhead for a grid. Only write cells inside the moving reveal
// window, avoiding a computed-transform read and a separate tween per pixel.
export function revealCells(tl:gsap.core.Timeline,root:HTMLElement,selector:string,at:number,vertical=false) {
  const cells=Array.from(root.querySelectorAll<HTMLElement>(selector));
  if(!cells.length)return;
  const duration=.43, stagger=.8, step=stagger/Math.max(1,cells.length-1);
  const ease=gsap.parseEase("back.out(1.7)");
  const scale=vertical?"scaleY(":"scale(";
  const clock={time:0};
  for(const cell of cells){
    cell.style.opacity="0";
    cell.style.transform=scale+"0)";
  }
  function reset(cell:HTMLElement){
    cell.style.removeProperty("transform");
    cell.style.removeProperty("opacity");
  }
  let first=0;
  tl.to(clock,{time:duration+stagger,duration:duration+stagger,ease:"none",onUpdate:()=>{
    const end=Math.min(cells.length-1,Math.floor(clock.time/step));
    for(let i=first;i<=end;i++){
      const fraction=(clock.time-i*step)/duration;
      if(fraction>=1){reset(cells[i]);first=i+1;continue;}
      const value=ease(fraction);
      cells[i].style.opacity=String(Math.min(1,value));
      cells[i].style.transform=scale+value+")";
    }
  },onComplete:()=>{for(;first<cells.length;first++)reset(cells[first]);}},at);
  return ()=>cells.forEach(reset);
}

export function usePageMotion(root: RefObject<HTMLElement | null>, paused: boolean) {
  const [view, setView] = useState<View>("Today");
  const exit = useRef<gsap.core.Tween | null>(null);
  const destination = useRef<"top" | "body" | null>(null);

  function position(anchor: "top" | "body", smooth = false) {
    const behavior = smooth ? "smooth" : "instant";
    if (anchor === "body") document.getElementById("muscle-tracker")?.scrollIntoView({block:"center", behavior});
    else window.scrollTo({top:0, behavior});
  }
  function navigate(next: View, anchor: "top" | "body" = "top") {
    exit.current?.revert();
    exit.current = null;
    if (next === view) {
      destination.current = null;
      position(anchor, !paused);
      return;
    }
    destination.current = anchor;
    if (paused) return setView(next);
    const outgoing = root.current!.querySelector(views[view]);
    exit.current = gsap.to(outgoing, {
      opacity:0, y:-10, duration:.21, ease:"power2.in", onComplete:() => setView(next),
    });
  }
  useLayoutEffect(() => {
    // Leave the original Today load timeline entirely in charge on first paint.
    if (!destination.current) return;
    position(destination.current);
    destination.current = null;
    document.title = "ORDO — " + view;
    if (paused) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({defaults:{
        ease:"power3.out", duration:.95, autoAlpha:0, y:30, clearProps:"transform,opacity,visibility",
      }});
      if (view === "Week") {
        tl.from(".week-heading > *", {stagger:.09}, 0)
          .from(".mode-switch",{},.09)
          .from(".week-summary", {}, .16)
          .from(".day-slot", {stagger:.1}, .29)
          .from(".week-panel", {stagger:.16}, .71)
          .from(".workout-preset", {stagger:.075, duration:.73, y:14}, .98);
      } else if(view === "Settings") {
        tl.from(".settings-view header > *",{stagger:.09},0)
          .from(".settings-tile",{stagger:.1},.22);
      } else if(view === "Today") {
        tl.from(".board", {duration:.55, y:16});
      }
    }, root);
    return () => ctx.revert();
  }, [view, root, paused]);
  useLayoutEffect(() => () => {
    exit.current?.revert();
    exit.current = null;
  }, [view]);
  return { view, navigate };
}

// The pill travels from the first button's local origin. Layout offsets exclude
// the rail's cinematic entrance transform and work on both axes of the dock.
export function useDock(active: string, ready: boolean, paused: boolean) {
  const rail = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = rail.current;
    if (!ready || !nav) return;
    const pill = nav.querySelector<HTMLElement>(".nav-pill")!;
    const origin = pill.parentElement!;
    const target = nav.querySelector<HTMLElement>("[data-active=true]")!;
    let tween: gsap.core.Tween | undefined;
    let lastX: number, lastY: number;
    function place(animate: boolean) {
      const x = target.offsetLeft - origin.offsetLeft;
      const y = target.offsetTop - origin.offsetTop;
      if (x === lastX && y === lastY) return;
      lastX = x; lastY = y;
      tween?.kill();
      if (animate) tween = gsap.to(pill, {x,y,duration:.58,ease:"back.out(.42)"});
      else gsap.set(pill,{x,y});
    }
    place(!paused);
    const observer = new ResizeObserver(()=>place(false));
    observer.observe(nav);
    observer.observe(origin);
    return () => { observer.disconnect(); tween?.kill(); };
  }, [active, ready, paused]);
  return rail;
}

export function useCardMotion(root:RefObject<HTMLElement|null>,paused:boolean) {
  useEffect(()=>{
    const el=root.current;
    if(!el || paused) return;
    let current:HTMLElement|null=null;
    let raf=0,x=0,y=0;
    function reset() {
      cancelAnimationFrame(raf);
      raf=0;
      current?.removeAttribute("data-tilt");
      current=null;
    }
    function paint(){
      raf=0;
      if(!current) return;
      const box=(current.closest(".day-slot") ?? current).getBoundingClientRect();
      const dx=(x-box.left)/box.width,dy=(y-box.top)/box.height;
      current.style.setProperty("--spot-x",dx*100+"%");
      current.style.setProperty("--spot-y",dy*100+"%");
      current.style.setProperty("--tilt-x",(0.5-dy)*5+"deg");
      current.style.setProperty("--tilt-y",(dx-0.5)*5+"deg");
      current.dataset.tilt="";
    }
    function move(e:PointerEvent){
      if(e.pointerType!=="mouse")return;
      if(e.buttons && (e.target as Element).matches('input[type="range"],canvas')) {reset();return;}
      const target=e.target as Element;
      const next=target.closest("dialog") ? null : target.closest<HTMLElement>(".card,.week-day");
      if(current!==next){reset();current=next;}
      x=e.clientX;y=e.clientY;
      if(current && !raf)raf=requestAnimationFrame(paint);
    }
    el.addEventListener("pointermove",move);
    el.addEventListener("pointerleave",reset);
    el.addEventListener("pointerdown",reset);
    window.addEventListener("blur",reset);
    return ()=>{
      reset();
      el.removeEventListener("pointermove",move);
      el.removeEventListener("pointerleave",reset);
      el.removeEventListener("pointerdown",reset);
      window.removeEventListener("blur",reset);
    };
  },[root,paused]);
}
