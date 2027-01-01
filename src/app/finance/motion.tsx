import gsap from "gsap";
import { useLayoutEffect, useRef } from "react";
import { useCurrency } from "./Currency";
import { revealCells, revealYear } from "../motion";

export function useFinanceMotion(paused:boolean,tab:string) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(paused)return;
    const ctx=gsap.context(()=>{
      gsap.from(".f-heading > *, .finance-view > .fx-picker",{duration:.78,ease:"power3.out",autoAlpha:0,y:25,stagger:.08,
        clearProps:"opacity,visibility,transform"});
    },root);
    return ()=>ctx.revert();
  },[paused]);
  useLayoutEffect(()=>{
    const el=root.current!;
    if(paused) return;
    const ctx=gsap.context(()=>{
      const tl=gsap.timeline();
      const entrance={duration:.78,ease:"power3.out",autoAlpha:0,y:25,clearProps:"opacity,visibility,transform"};
      tl.from(".f-tile",{...entrance,stagger:.075},.12);
      const blocks=revealCells(tl,el,".f-block",.82);
      const bars=revealCells(tl,el,".f-bar",.9,true);
      const pixels=revealYear(tl,el,1.05);
      if(el.querySelector(".f-track")) tl.from(".f-track",{scaleX:0,transformOrigin:"left",duration:.9,
        stagger:.13,ease:"power3.out",clearProps:"transform"},.95);
      if(el.querySelector(".f-entry")) tl.from(".f-entry",{...entrance,y:9,duration:.53,stagger:.08},1.06);
      return ()=>{blocks?.();bars?.();pixels?.();};
    },root);
    return ()=>ctx.revert();
  },[paused,tab]);
  return root;
}

export function Counter({value,days=false,paused}:{value:number;days?:boolean;paused:boolean}) {
  const {money}=useCurrency();
  const ref=useRef<HTMLSpanElement>(null);
  const count=useRef({value:0});
  const mounted=useRef(false);
  useLayoutEffect(()=>{
    const el=ref.current!;
    const target=count.current;
    function paint() {
      el.textContent=days ? String(Math.round(target.value)) : money(target.value);
    }
    const first=!mounted.current;
    if(paused || value===target.value) {
      target.value=value;
      paint();
      return;
    }
    paint();
    const tween=gsap.to(target,{value,delay:first ? .35:0,duration:first ? 1.25:.46,ease:"power3.out",
      onUpdate:paint,onComplete:()=>{mounted.current=true;}});
    return ()=>{tween.kill();};
  },[value,days,paused,money]);
  return <span ref={ref}/>;
}
