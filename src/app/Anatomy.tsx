import { useState, useMemo, useLayoutEffect } from "react";

import Physique, { FlatFigure, physique } from "./Physique";
import { supportsWebGL } from "./webgl";

// Half-contours in the original 1254px anatomy atlas. Mirroring each contour
// binds the two sides to one target and keeps hit testing in model coordinates.
export const front = {
  Neck:"M277 139 Q296 156 321 156 L321 227 306 215 285 214 272 190Z",
  Traps:"M276 165 Q266 178 206 213 L260 214 277 195Z",
  Shoulders:"M241 223 Q210 200 165 228 Q117 257 130 313 L144 336 Q159 305 191 295 Q214 245 241 223Z",
  Chest:"M321 244 Q310 207 243 224 Q211 245 191 293 Q226 363 304 326 Q324 315 321 282Z",
  Biceps:"M190 299 Q169 302 145 336 Q120 388 129 429 Q155 427 183 377 Q207 327 190 299Z",
  Triceps:"M128 313 Q109 327 105 390 L125 407 Q133 359 144 338Z",
  Forearms:"M106 385 Q79 410 62 475 L54 544 43 585 84 595 Q89 565 123 527 Q149 508 161 425 L175 399 Q151 432 128 431 L119 380Z",
  Abs:"M320 318 Q300 335 268 339 L264 365 270 376 Q263 393 271 408 Q265 428 272 452 Q266 487 291 540 L321 541Z",
  Obliques:"M205 316 Q235 344 261 339 L269 459 Q269 500 287 538 L217 526 225 491 Q216 464 224 431 L217 396 192 364Z",
  Quads:"M186 658 Q257 652 319 674 Q318 716 298 762 L277 841 261 843 229 800 204 822 Q161 762 186 658Z",
  Calves:"M198 814 L218 833 217 855 268 852 Q252 882 271 925 Q285 961 249 1053 L238 1139 189 1139 Q190 1074 170 978 Q161 927 196 870Z",
};
export const back = {
  Traps:"M892 123 Q914 100 937 114 L937 395 Q912 309 892 255 L852 218 822 211 Q846 189 887 165Z",
  Shoulders:"M858 222 Q810 192 763 245 Q739 270 744 313 Q750 306 804 284 Q867 255 858 222Z",
  "Upper back":"M858 221 Q906 233 905 319 L884 304 Q849 328 810 314 L803 284 Q867 263 858 221Z",
  Lats:"M809 311 Q845 335 886 305 Q912 311 935 395 L903 440 Q895 423 854 383 L838 411 811 363Z",
  "Lower back":"M830 389 L904 439 937 393 937 522 831 526 Q846 456 830 389Z",
  Triceps:"M805 285 Q755 302 742 316 Q721 330 723 389 L754 430 Q810 383 805 285Z",
  Forearms:"M721 383 Q693 412 682 468 L661 580 701 596 Q714 549 742 524 Q771 490 776 418 L767 415 750 429Z",
  Glutes:"M830 531 Q848 516 937 526 L937 652 Q899 676 800 664 Q812 609 830 531Z",
  Hamstrings:"M798 672 L936 679 Q929 712 906 787 L894 853 880 874 Q852 848 811 870 Q816 833 801 783 Q788 743 798 672Z",
  Calves:"M811 873 Q850 850 884 876 Q911 968 866 1033 L854 1141 802 1134 Q815 1069 788 994 Q766 947 811 873Z",
};
export type Muscle = keyof typeof front | keyof typeof back;
export function visibleMuscles(rear:boolean) {
  return Object.keys(rear ? back : front) as Muscle[];
}
export const workouts: Record<string, Muscle[]> = {
  "Push Day": ["Chest","Shoulders","Triceps"],
  "Pull Day": ["Lats","Upper back","Biceps","Traps"],
  "Leg Day": ["Quads","Hamstrings","Glutes","Calves"],
  "Core": ["Abs","Obliques","Lower back"],
  "Rest Day": [],
};

// Static crops reuse the same atlas and muscle contours without extra WebGL canvases.
export function WorkoutPreview({name}: {name: "Push" | "Pull" | "Legs" | "Cardio"}) {
  const rear = name === "Pull";
  const center = rear ? 937 : 321;
  const paths = rear ? [back.Traps, back.Lats, back["Upper back"]]
    : name === "Push" ? [front.Chest, front.Shoulders, front.Triceps]
    : name === "Legs" ? [front.Quads, front.Calves] : [];
  return <svg className="workout-art" viewBox={`${center-300} ${name === "Legs" ? 505 : 0} 600 600`} aria-hidden>
    <image href="/anatomy.webp" width="1254" height="1254"/>
    {paths.map(d=><g key={d} fill="var(--tone-base,#ff7200c7)">
      <path d={d}/><path d={d} transform={`translate(${2*center} 0) scale(-1 1)`}/>
    </g>)}
    {name === "Cardio" && <path d="M65 315H193L241 233L308 413L368 169L422 315H577"
      stroke="var(--tone-base,#ff7a00)" strokeWidth="22" strokeLinejoin="round" strokeLinecap="round" fill="none"/>}
  </svg>;
}

type Props = {
  fat?:number|null; height: number; weight: number; rear: boolean; active: Muscle[];
  toggle?: (muscle:Muscle)=>void;
};

export default function Anatomy({height, weight, fat, rear, active, toggle}: Props) {
  const [hover, setHover] = useState<Muscle|null>(null);
  const center = rear ? 937 : 321;
  const [gpu,setGpu]=useState<boolean|null>(null);
  useLayoutEffect(()=>{
    setGpu(supportsWebGL());
  },[]);
  const shape=useMemo(()=>physique(height,weight,fat??20),[height,weight,fat]);
  const regions = Object.entries(rear ? back : front) as [Muscle, string][];
  const scaleY=Math.min(1.05,Math.max(.9,1+(height-180)/500));
  const sides = (path:string) => <>
    <path d={path}/><path d={path} transform={`translate(${center*2} 0) scale(-1 1)`}/>
  </>;
  return <div className="avatar">
    <div className="anatomy-view" style={{transform:`scaleY(${scaleY})`}}>
    {gpu && <Physique shape={shape} center={center}/>}
    {gpu===false && <FlatFigure shape={shape} center={center}/>}
    <svg viewBox={`${center-390} 0 780 1254`} className="figure" aria-label={rear?"Back muscles":"Front muscles"}
      onPointerLeave={()=>setHover(null)}>
      {regions.map(([key,d])=>
        <g key={key} className="region" role={toggle?"button":undefined} tabIndex={toggle?0:undefined}
          aria-label={key} aria-pressed={active.includes(key)}
          onFocus={()=>setHover(key)} onBlur={()=>setHover(null)}
          onPointerEnter={()=>setHover(key)} onPointerLeave={()=>setHover(null)}
          onClick={()=>toggle?.(key)}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggle?.(key);}}}>
          {sides(shape.mapPath(d,center))}
        </g>)}
    </svg></div>
    {toggle && hover && <span className="muscle-hint">{hover}</span>}
  </div>;
}
