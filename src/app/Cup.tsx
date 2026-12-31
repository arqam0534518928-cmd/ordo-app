"use client";

import { useId, useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import {useState} from "react";
import {supportsWebGL} from "./webgl";
import Glass from "./Glass";

type CupProps = { amount: number; goal: number; paused: boolean };

export default function Cup(props:CupProps) {
  const [gpu,setGpu]=useState(false);
  useLayoutEffect(()=>setGpu(supportsWebGL()),[]);
  return gpu?<Glass {...props}/>:<FlatCup {...props}/>;
}
function FlatCup({ amount, goal, paused }: CupProps) {
  const id = useId().replace(/[^\w-]/g, "_");
  const paint = (name: string) => `url(#${id}-${name})`;
  const fraction = goal > 0 ? Math.min(1, Math.max(0, amount / goal)) : 0;
  const water = useRef<SVGGElement>(null);
  const surface = useRef<SVGGElement>(null);
  const body = useRef<SVGRectElement>(null);
  const ripple = useRef<SVGPathElement>(null);
  const motion = useRef({ fill: fraction, angle: 0, phase:0 });

  useLayoutEffect(() => {
    const state = motion.current;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const draw = () => {
      const y = 95 - state.fill * 80;
      // Match the ellipse to the width of the tapered glass at this height.
      water.current!.setAttribute("transform", `translate(43 ${y}) rotate(${state.angle})`);
      water.current!.setAttribute("opacity", String(Math.min(1, state.fill * 20)));
      surface.current!.setAttribute("transform", `scale(${.82 + .18 * state.fill} 1)`);
      const a=4.5*Math.sin(state.phase), b=2.5*Math.cos(state.phase);
      ripple.current!.setAttribute("d",`M-33 0 C-30 ${-9+a} -14 ${-7+b} 0 -6 C14 ${-5-b} 31 ${-8-a} 33 0 C31 ${9-a} 16 ${7-b} 0 6 C-16 ${5+b} -31 ${8+a} -33 0Z`);
      body.current!.setAttribute("height", String(9 + state.fill * 80));
    };
    const timeline = gsap.timeline({ onUpdate: draw });
    function play() {
      timeline.clear();
      if (paused || media.matches) {
        state.fill = fraction;
        state.angle = 0;
        draw();
        return;
      }
      draw();
      if (state.fill !== fraction) {
        timeline.to(state, { fill: fraction, duration: .75, ease: "power3.out" }, 0)
          .to(state, { angle: state.fill < fraction ? -5 : 5, duration: .14, ease: "sine.out" }, 0)
          .to(state, { angle: 0, duration: 1, ease: "elastic.out(1, .42)" }, .14);
      }
      if (fraction > 0) {
        const start=timeline.duration();
        timeline.to(state, { angle: 1.6, duration: 1.7, ease: "sine.inOut" })
          .to(state, { angle: -1.6, duration: 3.4, ease: "sine.inOut", repeat: -1, yoyo: true });
        timeline.to(state,{phase:state.phase+Math.PI*2,duration:4.6,ease:"none",repeat:-1},start);
      }
      timeline.restart();
    }
    play();
    media.addEventListener("change", play);
    return () => {
      timeline.kill();
      media.removeEventListener("change", play);
    };
  }, [fraction, paused]);

  return (
    <svg viewBox="0 0 86 114" width="100%" height="100%" fill="none" aria-hidden="true">
      <defs>
        <clipPath id={`${id}-inside`}>
          <path d="M10 12C10 3 76 3 76 12L70 95C70 104 16 104 16 95Z" />
        </clipPath>
        <linearGradient id={`${id}-glass`}>
          <stop stopColor="#c3eaff" stopOpacity=".62" />
          <stop offset=".055" stopColor="#dff8ff" stopOpacity=".13" />
          <stop offset=".12" stopColor="#fff" stopOpacity=".29" />
          <stop offset=".21" stopColor="#b3ddff" stopOpacity=".05" />
          <stop offset=".57" stopColor="#b3ddff" stopOpacity=".015" />
          <stop offset=".81" stopColor="#fff" stopOpacity=".09" />
          <stop offset=".9" stopColor="#a4e2ff" stopOpacity=".24" />
          <stop offset=".96" stopColor="#5b8bbb" stopOpacity=".08" />
          <stop offset="1" stopColor="#c4f1ff" stopOpacity=".65" />
        </linearGradient>
        <linearGradient id={`${id}-water`} x2="0" y2="1">
          <stop stopColor="#84e7ff" />
          <stop offset=".2" stopColor="#2fb6ff" />
          <stop offset=".66" stopColor="#127add" />
          <stop offset="1" stopColor="#075097" />
        </linearGradient>
        <linearGradient id={`${id}-surface`} x2=".13" y2="1">
          <stop stopColor="#55cbff" />
          <stop offset=".6" stopColor="#8ee7ff" />
          <stop offset="1" stopColor="#d4faff" />
        </linearGradient>
        <linearGradient id={`${id}-base`} x2="0" y2="1">
          <stop stopColor="#92dfff" stopOpacity=".72" />
          <stop offset=".48" stopColor="#4074ac" stopOpacity=".36" />
          <stop offset=".82" stopColor="#88cfff" stopOpacity=".22" />
          <stop offset="1" stopColor="#d8f6ff" stopOpacity=".75" />
        </linearGradient>
        <radialGradient id={`${id}-shine`}>
          <stop stopColor="#b1faff" stopOpacity=".6" />
          <stop offset="1" stopColor="#5ae4ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="43" cy="104" rx="43" ry="10" fill={paint("shine")} opacity=".38" />
      <ellipse cx="43" cy="11" rx="36" ry="7.5" fill="#b5deff" fillOpacity=".06" stroke="#eafaff" strokeOpacity=".62" />
      <path d="M13 96C13 106 73 106 73 96L72 101C72 111 14 111 14 101Z" fill={paint("base")} />
      <g clipPath={paint("inside")}>
        <g ref={water} opacity="0">
          <rect ref={body} x="-42" width="84" height="89" fill={paint("water")} />
          <ellipse cx="-12" cy="11" rx="30" ry="29" fill={paint("shine")} />
          <g fill="#c9f9ff" opacity=".7">
            <circle cx="-20" cy="13" r=".8" />
            <circle cx="-17" cy="17" r=".5" />
            <circle cx="16" cy="23" r=".7" />
            <circle cx="19" cy="12" r=".55" />
            <circle cx="8" cy="38" r="1" opacity=".5" />
          </g>
          <g ref={surface}>
            <path ref={ripple} fill={paint("surface")} stroke="#d2f5ff" strokeWidth=".8" />
            <path d="M-25 -1C-22 -4 -13 -5 -7 -5" stroke="#efffff" strokeLinecap="round" />
          </g>
        </g>
      </g>
      <path d="M7 11L14 100C14 111 72 111 72 100L79 11" fill={paint("glass")} stroke="#e1f5ff" strokeOpacity=".55" />
      <path d="M11 16L16 84M75 18L70 87" stroke="#fff" strokeOpacity=".44" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M7 11C7 21 79 21 79 11M16 98C19 104 66 105 70 98" stroke="#dcf5ff" strokeWidth="1.25" strokeOpacity=".9" />
      <path d="M9 9Q14 5 32 4M72 7Q77 8 78 10M17 102Q19 105 32 106" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
