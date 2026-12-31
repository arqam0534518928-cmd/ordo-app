"use client";

import { Suspense, memo, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { AdditiveBlending, MathUtils, TextureLoader } from "three";
import { supportsWebGL } from "./webgl";
import Nature from "./Nature";

// Reconstruct the mountain as a cone on a depth grid. Projected texture coordinates
// stay locked to each vertex as the camera shifts. The sky sits far behind the rim.
const terrainVertex = `
  uniform vec3 frame;
  uniform vec2 focus;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    float fall = max(.405 - uv.y,0.);
    float radius = .035 + .94*fall + 1.4*fall*fall;
    float x = uv.x-.5;
    float inside = 1. - smoothstep(radius-.02,radius+.02,abs(x));
    float rock = sin(uv.x*459. + 30.*fall) * cos(uv.y * 178.);
    float rise = sqrt(max(0.,radius*radius-x*x));
    float z = -3.8 + smoothstep(.0,.055,fall+.018)*inside*(3.65 + 4.6*rise + .04*rock);
    vec2 point = focus + (uv - vec2(.5,.405))*vec2(max(1.18,1.45/frame.y), max(1.18,focus.y*2.6));
    vec2 span = (6.-z)*vec2(frame.y,1.)*0.9326153;
    gl_Position = projectionMatrix * modelViewMatrix * vec4((point-.5)*span,z,1.);
  }
`;

const terrainFragment = `
  uniform sampler2D surfaceMap;
  uniform vec2 resolution;
  uniform vec2 cursor;
  uniform vec3 frame;
  varying vec2 vUv;
  void main(){
    vec3 texel = texture2D(surfaceMap,vUv).rgb;
    float t = frame.x;
    vec2 dist = (vUv - vec2(.5,.405))*vec2(1.65,1.);
    float hot = smoothstep(.09,.7,texel.r-texel.b);
    // Advect light down the existing hot channels, leaving the rock fixed.
    float pulse = sin(t*1.45 + 26.*vUv.y + 4.*sin(43.*vUv.x));
    float sky = smoothstep(.404,.515,vUv.y);
    vec3 color = mix(texel*1.02,vec3(.024,.024,.032),sky);
    if(vUv.y<.421 && hot>.01){
      float run=length(dist);
      float vein=dist.x/(.04+run);
      float flow=run*104.-t*3.3+sin(vein*24.+run*40.)*1.3;
      float front=pow(.5+.5*cos(flow),4.);
      float wave=.5+.5*sin(flow*.44+vein*12.-t*.72);
      color*=1.+hot*(.17*pulse+.23*wave-.18);
      color+=vec3(1.,.43,.035)*hot*(.08+.44*front+.15*wave);
    }
    // A short, tapered streak every 12 seconds, with a different origin each pass.
    float cycle=floor((t+7.)/12.);
    float phase=mod(t+7.,12.);
    if(phase<1.25 && sky>.0){
      float pick=fract(.618034*cycle+.55);
      vec2 origin=vec2(.34+.46*pick,.97-.11*fract(pick*7.));
      vec2 dir=normalize(vec2(-1.,-.44-.33*pick));
      vec2 delta=(gl_FragCoord.xy/resolution-origin)*vec2(frame.y,1.)-dir*phase*.49;
      float tail=dot(delta,dir);
      float width=abs(dot(delta,vec2(-dir.y,dir.x)));
      float fade=smoothstep(-.18,0.,tail)*(1.-smoothstep(.0,.003,tail));
      color+=vec3(1.,.83,.68)*fade*sky*(exp(-width*900.)+.12*exp(-width*180.))
             *smoothstep(0.,.25,phase)*(1.-smoothstep(.75,1.25,phase));
    }
    float glow = exp(-dot(dist,dist)*23.);
    color += vec3(1.,.22,.027)*glow*(.27+.035*sin(t*1.1));
    color += vec3(1.,.37,.06)*exp(-dot(dist,dist)*580.)*(.48+.16*sin(t*1.8));
    vec2 mouse = (gl_FragCoord.xy / resolution - .5 - cursor*.5)*vec2(frame.y,1.);
    color += vec3(1.,.32,.07)*exp(-dot(mouse,mouse)*12.)*(.035+hot*.22);
    gl_FragColor = vec4(color,1.);
  }
`;

// Rotate in aspect-correct camera space so the stars follow circular arcs.
const starVertex = `
  uniform vec3 frame;
  uniform vec2 focus;
  uniform vec2 cursor;
  varying float light;
  varying float gold;
  void main(){
    float seed=position.z;
    float angle=position.y+frame.x*.008;
    vec2 p=vec2(.52,.77)+position.x*vec2(cos(angle)/frame.y,sin(angle));
    p-=cursor*(.003+.009*seed);
    float phase=seed*127.;
    float flicker=.68+.24*sin(frame.x*(.8+seed*2.)+phase)+.08*cos(phase*7.+frame.x*4.);
    gold=smoothstep(.67,.95,fract(seed*71.));
    light=flicker*(.55+.86*seed)*smoothstep(focus.y+.005,focus.y+.19,p.y);
    gl_Position=vec4(2.*p-1.,.99,1.);
    gl_PointSize=(3.6+9.*pow(seed,6.))*frame.z;
  }
`;
const starFragment = `
  varying float light;
  varying float gold;
  void main(){
    vec2 d=gl_PointCoord-.5;
    float r=dot(d,d);
    vec3 tint=mix(vec3(.89,.94,1.),vec3(1.,.79,.5),gold);
    gl_FragColor=vec4(tint,light*(1.6*exp(-r*62.)+.25*exp(-r*14.)));
  }
`;

const emberVertex = `
  uniform vec3 frame;
  uniform vec2 focus;
  uniform vec2 cursor;
  varying float brightness;
  void main() {
    float seed = position.x*3.7 + position.z;
    float life = fract(position.y+frame.x*(.082+.035*sin(seed)));
    float size = .52 + .48*cos(seed*19.);
    float z = position.z;
    vec2 p = focus + vec2(
      position.x*(.075+life*.8) + sin(seed*32.+life*6.)*.026*life,
      life*(.23+size*.24)-.014
    );
    p+=vec2(.017*sin(life*12.+seed*8.+frame.x*.6),.01*cos(seed*9.+frame.x))*life;
    p-=cursor*(z+1.)*.009*life;
    vec2 delta = p - (.5 + cursor*.5);
    float nearMouse = exp(-dot(delta,delta)*47.);
    p += delta*nearMouse*.65;
    vec2 xy = (p-.5)*vec2(frame.y,1.)*(6.-z)*.9326153;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(xy,z,1.);
    brightness = (fract(seed*9.)<.28?.24:1.)*sin(life*3.14159)*(.8+.2*cos(frame.x*3.+seed*55.))*(1.+nearMouse);
    gl_PointSize = (3.+size*12.)*frame.z*5./(6.-z);
  }
`;
const emberFragment = `
  varying float brightness;
  void main() {
    vec2 d=gl_PointCoord-.5;
    float r=dot(d,d);
    vec3 fire = vec3(1.,.22,.01)*(.39*exp(-r*28.)+exp(-r*145.));
    gl_FragColor=vec4(fire + vec3(1.,.56,.14)*(1.-smoothstep(.001,.006,r)),brightness);
  }
`;

function Landscape() {
  const texture = useLoader(TextureLoader,"/volcano.webp");
  const target = useRef([0,0]);
  const uniforms = useMemo(() => ({
    surfaceMap: { value:texture }, cursor: {value:[0,0]}, focus: {value:[.54,.45]},
    resolution: {value:[1,1]}, frame: {value:[0,1,1]},
  }), [texture]);
  const stars=useMemo(()=>{
    let seed=73;
    const rand=()=> (seed=seed*16807%2147483647)/2147483647;
    const data=new Float32Array(5400*3);
    for(let i=0;i<data.length;i+=3){
      data[i]=Math.sqrt(rand())*1.65; data[i+1]=rand()*Math.PI*2; data[i+2]=rand();
    }
    return data;
  },[]);
  const sparks = useMemo(() => {
    let seed = 43;
    const random = () => (seed = seed*16807%2147483647)/2147483647;
    const data = new Float32Array(260*3);
    for (let n=0; n<data.length; n+=3) {
      data[n] = random() - .5;
      data[n+1] = random();
      data[n+2] = random()*3.5 - 1;
    }
    return data;
  }, []);

  useEffect(() => {
    const panel = document.querySelector<HTMLElement>(".ring-panel");
    if (!panel) return;
    // Measure layout coordinates, ignoring GSAP transforms during entrance.
    function locate() {
      let x=0, y=0;
      for (let node: HTMLElement|null = panel; node; node=node.offsetParent as HTMLElement|null) {
        x+=node.offsetLeft; y+=node.offsetTop;
      }
      const center = (x + panel!.offsetWidth/2)/innerWidth;
      const rim = (y + panel!.offsetHeight + 20)/innerHeight;
      const focus = uniforms.focus.value;
      focus[0] = MathUtils.clamp(center,.45,.56);
      focus[1] = 1-MathUtils.clamp(rim,.48,.69);
    }
    locate();
    const observer = new ResizeObserver(locate);
    observer.observe(panel);
    window.addEventListener("resize",locate);
    return () => {observer.disconnect();window.removeEventListener("resize",locate)};
  }, [uniforms]);

  useEffect(() => {
    function move(e: PointerEvent) {
      target.current[0] = e.clientX / innerWidth * 2 - 1;
      target.current[1] = 1 - e.clientY / innerHeight * 2;
    }
    const reset = () => { target.current[0] = target.current[1] = 0; };
    window.addEventListener("pointermove", move);
    document.documentElement.addEventListener("pointerleave", reset);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", reset);
    };
  }, []);

  const get = useThree(s => s.get);
  const performanceSample = useRef({ count: 0, seconds: 0 });
  useEffect(() => {
    const timer = window.setInterval(() => {
      const sample = performanceSample.current;
      const { gl, setDpr } = get();
      if (sample.seconds > 1 && sample.count / sample.seconds < 57 && gl.getPixelRatio() > 1) {
        setDpr(1);
      }
      sample.count = sample.seconds = 0;
    }, 2400);
    return () => clearInterval(timer);
  }, [get]);
  useFrame(({ camera, gl, size }, dt) => {
    const delta = Math.min(dt, .06);
    const cursor = uniforms.cursor.value;
    for (let i = 0; i < 2; i++)
      cursor[i] = MathUtils.damp(cursor[i], target.current[i], 4.2, delta);
    camera.position.x = cursor[0] * .084;
    uniforms.resolution.value[0] = gl.domElement.width;
    uniforms.resolution.value[1] = gl.domElement.height;
    camera.position.y = cursor[1] * .045;
    const frame = uniforms.frame.value;
    frame[0] += delta;
    frame[1] = size.width / size.height;
    frame[2] = gl.getPixelRatio();
    const sample = performanceSample.current;
    if (dt < .2) {
      sample.count++;
      sample.seconds += dt;
    }
  });

  return <>
    <mesh frustumCulled={false}>
      <planeGeometry args={[1, 1, 220, 120]} />
      <shaderMaterial uniforms={uniforms} fragmentShader={terrainFragment} vertexShader={terrainVertex} />
    </mesh>
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[stars,3]}/>
      </bufferGeometry>
      <shaderMaterial uniforms={uniforms} transparent blending={AdditiveBlending}
        vertexShader={starVertex} fragmentShader={starFragment} depthWrite={false} depthTest={false}/>
    </points>
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[sparks, 3]} />
      </bufferGeometry>
      <shaderMaterial uniforms={uniforms} transparent blending={AdditiveBlending}
        vertexShader={emberVertex} fragmentShader={emberFragment} depthWrite={false} />
    </points>
  </>;
}

function Volcano({ paused, nature=false }: { paused: boolean; nature?: boolean }) {
  const [supported, setSupported] = useState(false);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (paused || supported || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Keep the static poster usable on devices that cannot initialize WebGL.
    setSupported(supportsWebGL());
  }, [paused, supported]);
  return <div className={(nature?"nature-scene":"volcano")+" fixed inset-0 pointer-events-none"} aria-hidden>
    {supported && !paused &&
      <Canvas dpr={nature?1:[1, 1.5]} camera={{ position: [0, 0, 6], fov: 50 }}
        frameloop={lost ? "never" : "always"}
        gl={{ alpha: true, antialias: false, powerPreference: "high-performance" }}
        style={{ opacity: lost ? 0 : 1 }}
        onCreated={(state) => {
          const dom = state.gl.domElement;
          setLost(false);
          dom.addEventListener("webglcontextlost", (event) => {
            event.preventDefault();
            if(dom.isConnected) setLost(true);
          });
          dom.addEventListener("webglcontextrestored", () => setLost(false));
        }}>
        <Suspense fallback={null}>{nature?<Nature/>:<Landscape />}</Suspense>
      </Canvas>}
  </div>;
}
export default memo(Volcano);


