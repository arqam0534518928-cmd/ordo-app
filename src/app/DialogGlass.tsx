import { Children, type ComponentPropsWithRef, type CSSProperties, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import gsap from "gsap";

function still(el:HTMLElement){
  return !!el.closest(".still") || matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function LuxuryGlassModal({onCancel,...props}:Omit<ComponentPropsWithRef<"dialog">,"onClick">){
  return <dialog {...props} onCancel={onCancel} onClick={event=>{
    if(event.target===event.currentTarget)onCancel?.(event);
  }}/>;
}

// Keep the native top layer, focus trap and scroll container for every editor.
export function useGlass(ref:RefObject<HTMLDialogElement|null>,dismiss?:()=>void,active=true){
  const dispose=useRef<()=>void>(()=>{});
  function show(){
    const el=ref.current!;
    dispose.current();
    el.showModal();
    el.scrollTop=0;
    delete el.dataset.closing;
    const events=new AbortController();
    el.addEventListener("submit",e=>{
      if(el.dataset.closing){e.preventDefault();e.stopPropagation()}
    },{capture:true,signal:events.signal});
    const ctx=gsap.context(()=>{
      if(still(el))return;
      const rows=el.querySelectorAll(":scope > form > *, :scope > div > :not(form, #commands), :scope > div > form > :not(datalist), .cmd-item, [data-reveal]");
      const tl=gsap.timeline({defaults:{ease:"power3.out",clearProps:"opacity,transform,filter"}});
      tl.fromTo(el,{scale:.92,opacity:0,filter:"blur(12px)"},{scale:1,opacity:1,filter:"blur(0px)",duration:.38,clearProps:"opacity,filter"});
      if(rows.length)tl.from(rows,{opacity:0,y:10,duration:.32,stagger:.05},.07);
      const x=gsap.quickTo(el,"rotationX",{duration:.45,ease:"power3.out"});
      const y=gsap.quickTo(el,"rotationY",{duration:.45,ease:"power3.out"});
      gsap.set(el,{transformPerspective:1400});
      let frame=0;
      el.addEventListener("pointermove",e=>{
        if(e.pointerType!=="mouse" || e.buttons || e.target===el || el.dataset.closing)return;
        cancelAnimationFrame(frame);
        frame=requestAnimationFrame(()=>{
          const rect=el.getBoundingClientRect();
          const dx=(e.clientX-rect.left)/rect.width,dy=(e.clientY-rect.top)/rect.height;
          x((.5-dy)*2.6);y((dx-.5)*3.1);
          el.style.setProperty("--shine-x",dx*100+"%");
          el.style.setProperty("--shine-y",dy*100+"%");
        });
      },{signal:events.signal});
      el.addEventListener("pointerleave",()=>{cancelAnimationFrame(frame);x(0);y(0)},{signal:events.signal});
      events.signal.addEventListener("abort",()=>cancelAnimationFrame(frame));
    },el);
    dispose.current=()=>{
      events.abort();
      gsap.killTweensOf(el);
      ctx.revert();
      el.style.removeProperty("--shine-x");
      el.style.removeProperty("--shine-y");
      dispose.current=()=>{};
    };
  }
  useLayoutEffect(()=>{
    if(!active)return;
    const el=ref.current!;
    if(dismiss)show();
    return ()=>{dispose.current();el.close()};
  },[active,ref,!!dismiss]);

  function exit(done=dismiss,immediate=false){
    const el=ref.current;
    if(!el || el.dataset.closing)return;
    el.dataset.closing="true";
    function finish(){
      dispose.current();
      el!.close();
      done?.();
    }
    if(immediate || still(el))finish();
    else gsap.to(el,{opacity:0,scale:.94,rotationX:0,rotationY:0,duration:.19,ease:"power2.in",onComplete:finish});
  }
  return {show,exit,close:()=>exit(),cancel:(e:{preventDefault:()=>void;nativeEvent:Event})=>{
    e.preventDefault();
    exit(dismiss,e.nativeEvent instanceof CustomEvent && e.nativeEvent.detail==="command");
  }};
}

export function GlassSwitch({index,className,label,children}:{index:number;className:string;label:string;children:ReactNode}){
  const pill=useRef<HTMLSpanElement>(null);
  const last=useRef(index);
  useLayoutEffect(()=>{
    const el=pill.current!;
    const from=last.current;
    last.current=index;
    const ctx=gsap.context(()=>{
      if(from<0||index<0||from===index||still(el)){gsap.set(el,{xPercent:100*index});return}
      gsap.timeline().fromTo(el,{xPercent:100*from},{xPercent:index*100,duration:.57,ease:"elastic.out(1,.55)"})
        .to(el,{scaleX:1.18,scaleY:.91,duration:.105,repeat:1,yoyo:true},0);
    },el);
    return ()=>ctx.revert();
  },[index]);
  return <div role="group" aria-label={label} className={className+" glass-switch"}
    style={{"--segments":Children.count(children)} as CSSProperties}><span aria-hidden hidden={index<0} ref={pill}/>{children}</div>;
}

export function HeroNumber({unit,label,children}:{unit:string;label:string;children:ReactNode}){
  const field=useRef<HTMLSpanElement>(null);
  useLayoutEffect(()=>{
    const el=field.current!;
    return ()=>{gsap.killTweensOf(el)};
  },[]);
  return <label className="hero-number">{label}
    <span ref={field} onInput={e=>{
      if(!still(e.currentTarget))gsap.fromTo(e.currentTarget,{scale:1.035},{scale:1,duration:.28,ease:"power3.out",overwrite:true,clearProps:"transform"});
    }}><b aria-hidden>{unit}</b>{children}</span>
  </label>;
}
