import { useLayoutEffect, useRef } from "react";
import { Brain, BriefcaseBusiness, Dumbbell, Wallet } from "lucide-react";
import gsap from "gsap";
import { areas, progress, type Task } from "./model";

const glyphs = [Dumbbell, Brain, BriefcaseBusiness, Wallet];
const arc = "M62.59 44.4 A123 123 0 0 1 217.41 44.4";

// A single interpolant drives both the light and the counter on every frame.
// Interruptions start from the currently displayed values, including during entry.
export default function Ring({ tasks, paused, ready, today }: { tasks: Task[]; paused: boolean; ready:boolean; today:boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const displayed = useRef([0,0,0,0,0]);
  const first = useRef(true);
  const total = progress(tasks);
  const completed=tasks.filter(t=>t.done).length;
  const previous=useRef(completed);
  useLayoutEffect(()=>{
    if(paused || !ready) return;
    // Measure the stationary wrapper so the tilt never feeds back into hit testing.
    const bounds=root.current!.querySelector<HTMLElement>(".ring-inner")!;
    const face=bounds.querySelector<HTMLElement>(".ring-face")!;
    const options={duration:.56,ease:"power3.out"};
    const pitch=gsap.quickTo(face,"rotationX",options);
    const yaw=gsap.quickTo(face,"rotationY",options);
    let tracking=false, frame=0, x=0, y=0;
    function reset(){
      cancelAnimationFrame(frame);
      frame=0;
      if(!tracking)return;
      tracking=false;
      pitch.tween.timeScale(.55);
      yaw.tween.timeScale(.55);
      pitch(0);yaw(0);
    }
    function update(){
      frame=0;
      const box=bounds.getBoundingClientRect();
      const radius=box.width/2;
      if(!radius)return reset();
      const dx=(x-box.left-radius)/radius;
      const dy=(y-box.top-radius)/radius;
      const distance=Math.hypot(dx,dy);
      if(distance>=1.65)return reset();
      if(!tracking){
        tracking=true;
        pitch.tween.timeScale(1);
        yaw.tween.timeScale(1);
      }
      const tilt=12*Math.min(1,(1.65-distance)/.65)/Math.max(1,distance);
      pitch(-dy*tilt);
      yaw(dx*tilt);
    }
    function move(e:PointerEvent){
      if(e.pointerType!=="mouse")return reset();
      x=e.clientX;y=e.clientY;
      if(!frame)frame=requestAnimationFrame(update);
    }
    const listeners=new AbortController();
    const opts={signal:listeners.signal,passive:true};
    window.addEventListener("pointermove",move,opts);
    document.documentElement.addEventListener("pointerleave",reset,opts);
    window.addEventListener("pointercancel",reset,opts);
    window.addEventListener("blur",reset,opts);
    window.addEventListener("resize",reset,opts);
    window.addEventListener("scroll",reset,opts);
    return ()=>{
      listeners.abort();
      cancelAnimationFrame(frame);
      pitch.tween.kill();yaw.tween.kill();
      gsap.set(face,{clearProps:"transform"});
    };
  },[ready,paused]);
  useLayoutEffect(()=>{
    const el=root.current!;
    if(paused||!ready) return;
    const spin=gsap.to(el.querySelectorAll(".orbit"),{rotation:360,duration:80,repeat:-1,ease:"none"});
    const speed=gsap.quickTo(spin,"timeScale",{duration:.8,ease:"power2.out"});
    const enter=()=>speed(2.4);
    const leave=()=>speed(1);
    el.addEventListener("pointerenter",enter);
    el.addEventListener("pointerleave",leave);
    return ()=>{
      speed.tween.kill(); spin.revert();
      el.removeEventListener("pointerenter",enter);
      el.removeEventListener("pointerleave",leave);
    };
  },[ready,paused]);
  useLayoutEffect(()=>{
    const increased=completed>previous.current;
    previous.current=completed;
    if(!increased||paused||!ready) return;
    const ctx=gsap.context(()=>{
      gsap.timeline()
        .fromTo(".surge",{scale:.18,opacity:0},{scale:1.06,opacity:1,duration:.4,ease:"power2.out"})
        .to(".surge",{opacity:0,scale:1.22,duration:.42},"-=.12")
        .fromTo(".readout > div",{scale:.91},{scale:1.12,duration:.22,ease:"power2.out"},0)
        .to(".readout > div",{scale:1,ease:"elastic.out(1.1,.32)",duration:1},.22);
    },root);
    return ()=>ctx.revert();
  },[completed,paused,ready]);

  useLayoutEffect(() => {
    if (!ready) return;
    const current = displayed.current;
    const start = [...current];
    const target = [...areas.map(a => progress(tasks.filter(t => t.area === a))), progress(tasks)];
    const el = root.current!;
    const lights = el.querySelectorAll<SVGGElement>(".arc-lit");
    const labels = [...el.querySelectorAll<HTMLElement>(".ring-label [data-score]"),
      el.querySelector<HTMLElement>(".readout [data-score]")!];
    const value = { t: 0 };
    const draw = () => {
      for (let i=0; i<target.length; i++) {
        const v = Math.max(0, Math.min(100, start[i] + (target[i] - start[i]) * value.t));
        current[i] = v;
        if (i < lights.length) {
          lights[i].style.strokeDashoffset = String(100-v);
          lights[i].style.opacity = String(Math.min(1, v / 5));
        }
        const text = String(Math.round(v));
        if (labels[i].textContent !== text) labels[i].textContent = text;
      }
    };
    const intro = first.current;
    if (paused) {
      value.t = 1; draw(); first.current = false;
      return;
    }
    const tween = gsap.to(value, {
      t: 1, duration: intro ? 1.4 : .85, delay: intro ? 1.8 : 0,
      ease: intro ? "power2.inOut" : "back.out(1.1)", onUpdate: draw,
    });
    const frame = requestAnimationFrame(() => { first.current = false; });
    return () => { tween.kill(); cancelAnimationFrame(frame); };
  }, [tasks, paused, ready]);

  return <section ref={root} className="ring-panel" aria-label="Daily progress">
    <div className="ring-inner">
      <div className="ring-face">
      <div className="surge" aria-hidden/>
      <svg className="orbit" viewBox="0 0 280 280" fill="none" aria-hidden>
        <circle cx="140" cy="140" r="138" stroke="var(--tone-base,#ff853052)" strokeWidth=".8" strokeDasharray="58 12 3 17"/>
        <circle cx="140" cy="140" r="138" stroke="var(--tone-pale,#ffc175)" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="1 288"/>
      </svg>
      <div className="ring-ticks">
      <svg className="orbit" viewBox="0 0 280 280" fill="none" aria-hidden>
        <circle cx="140" cy="140" r="104" stroke="#ffffff25" strokeWidth=".75"/>
        {Array.from({length: 100}, (_, i) => <path key={i} d={i%5 ? "M140 40v3" : "M140 40v6"}
          transform={`rotate(${i*3.6} 140 140)`} stroke={i%5 ? "#ffffff40" : "#ffffff84"} strokeWidth="1.15"/>)}
      </svg>
      </div>
      <svg className="meter" viewBox="0 0 280 280" fill="none" aria-hidden>
        <defs>
          <linearGradient id="heat" x1="0" y1="0" x2="1" y2=".65">
            <stop stopColor="var(--tone-deep,#ff5c00)"/><stop offset=".48" stopColor="var(--tone-base,#ff8200)"/>
            <stop offset="1" stopColor="var(--tone-light,#ffab44)"/>
          </linearGradient>
          <linearGradient id="filament">
            <stop stopColor="var(--tone-base,#ff8626)"/><stop offset=".6" stopColor="var(--tone-pale,#ffc772)"/>
            <stop offset="1" stopColor="#fff0bc"/>
          </linearGradient>
        </defs>
        {areas.map((area,i) => <g key={area} transform={`rotate(${90*i} 140 140)`} strokeLinecap="round">
          <path className="track" d={arc} stroke="#6e5243" strokeWidth="16" opacity=".48"/>
          <path d={arc} stroke="#171316" strokeWidth="13" opacity=".52"/>
          <g className="arc-lit" strokeDasharray="100 101" strokeDashoffset="100" opacity="0">
            <path d={arc} pathLength="100" stroke="var(--tone-deep,#ff5c00)" strokeWidth="19" className="arc-aura"/>
            <path d={arc} pathLength="100" stroke="url(#heat)" strokeWidth="15"/>
            <path d={arc} pathLength="100" stroke="url(#filament)" strokeWidth="3.5"/>
          </g>
        </g>)}
      </svg>
      <div className="readout" role="progressbar" aria-valuenow={Math.round(total)} aria-label="Tasks completed">
        <div><span data-score="">0</span><sup>%</sup></div>
        <p>{today?"of today done":"of tasks done"}</p>
      </div>
      </div>
      {areas.map((area,i) => {
        const Icon = glyphs[i];
        return <div className={`ring-label side-${i}`} key={area}>
          <div className="flex items-center gap-1.5"><Icon size={15}/>{area}</div>
          <span><span data-score="">0</span>%</span>
        </div>;
      })}
    </div>
  </section>;
}
