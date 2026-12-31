import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { DoubleSide, Vector2, type ShaderMaterial } from "three";
import { useLayoutEffect, useMemo, useRef } from "react";
import gsap from "gsap";

type Props={amount:number;goal:number;paused:boolean};
const wall=[.001,.67,.735,.76,.857,.858,.851,.836,.827,.748,.718,.68,.001].map((r,i)=>
  new Vector2(r,[-1.16,-1.16,-1.14,-1.1,1.13,1.15,1.16,1.16,1.14,-.94,-.99,-1,-1][i]));
const shellVertex=`
varying vec3 N,P;
void main(){
  N=normalMatrix*normal; P=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const shellFragment=`
varying vec3 N,P;
void main(){
  vec3 n=normalize(N);
  float edge=pow(1.-abs(n.z),2.);
  float strip=exp(-abs(n.x+.69)*32.)+.76*exp(-abs(n.x-.84)*48.);
  float shine=pow(abs(n.y),8.);
  float rim=smoothstep(1.125,1.16,P.y)+1.-smoothstep(-1.16,-1.10,P.y);
  vec3 tint=mix(vec3(.57,.78,.93),vec3(1.,.91,.78),max(n.x,0.));
  float v=.026+.56*edge+.49*strip+.22*shine+.44*rim;
  gl_FragColor=vec4(tint+vec3(.28)*strip,clamp(v,0.,.93));
}`;
const waterVertex=`
uniform float level,t,kick;
varying vec3 p;
varying float top;
void main(){
  float h=position.y+.5;
  vec2 q=position.xz;
  float wave=.026*sin(q.x*6.+t*2.1)+.021*cos(q.y*5.-q.x*2.+t*1.7)
    +kick*(q.x*.14*sin(t*8.)+.058*cos(length(q)*9.-t*10.));
  float y=-.99+h*(level*2.04+wave*smoothstep(.0,.12,level));
  p=vec3(q.x*(.784+.038*y),y,q.y*(.784+.038*y));
  top=normal.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const waterFragment=`
varying vec3 p;
varying float top;
uniform float level,t;
void main(){
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  float edge=pow(1.-abs(n.z),2.);
  float h=clamp((p.y+.99)/max(.001,level*2.04),0.,1.);
  vec3 color=mix(vec3(.015,.21,.46),vec3(.11,.69,.97),h);
  float caustic=pow(.5+.5*sin(19.*p.x+3.*sin(t*1.5+p.y*4.)),5.);
  color+=vec3(.24,.53,.55)*(edge+.20*caustic*(1.-h)+.25*pow(h,12.));
  if(top>.5){
    float glint=smoothstep(.12,.4,n.z);
    color=mix(vec3(.27,.76,.99),vec3(.85,1.,1.),glint*.78+smoothstep(.72,.79,length(p.xz))*.44);
  }
  gl_FragColor=vec4(color,.89);
}`;

function Vessel({amount,goal,paused}:Props){
  const fraction=Math.min(1,amount/Math.max(goal,1));
  const prev=useRef(amount);
  const invalidate=useThree(s=>s.invalidate);
  const u=useMemo(()=>({level:{value:fraction},t:{value:0},kick:{value:0},rise:{value:1}}),[]);
  // Share the actual uniform objects across the wall, surface and bubbles.
  const bind=(material:ShaderMaterial)=>{material.uniforms=u};
  const bubbles=useMemo(()=>new Float32Array(Array.from({length:72},(_,i)=>Math.sin(i*71.71)*.5+.5)),[]);
  useLayoutEffect(()=>{
    const added=amount>prev.current;
    prev.current=amount;
    if(paused){
      u.level.value=fraction;u.kick.value=0;u.rise.value=1;invalidate();return;
    }
    const tl=gsap.timeline();
    tl.to(u.level,{value:fraction,duration:.77,ease:"power2.out"},0);
    if(added){
      tl.fromTo(u.kick,{value:1},{value:0,duration:2.5,ease:"power2.out"},0)
        .fromTo(u.rise,{value:0},{value:1,duration:1.85,ease:"none"},0);
    }
    return ()=>{tl.kill()};
  },[amount,fraction,paused,u,invalidate]);
  useFrame((_,dt)=>{if(!paused)u.t.value+=Math.min(.05,dt)});
  return <>
    <mesh renderOrder={3}>
      <latheGeometry args={[wall,80]}/>
      <shaderMaterial transparent side={DoubleSide} depthWrite={false} vertexShader={shellVertex} fragmentShader={shellFragment}/>
    </mesh>
    <mesh visible={amount>0} renderOrder={1}>
      <cylinderGeometry args={[1,1,1,80,3,true]}/>
      <shaderMaterial transparent onUpdate={bind} vertexShader={waterVertex} fragmentShader={waterFragment}/>
    </mesh>
    <mesh visible={amount>0} renderOrder={1}>
      <ringGeometry args={[0,1,80,22]}/>
      <shaderMaterial transparent onUpdate={bind} vertexShader={waterVertex.replace("position.y+.5","1.").replace("position.xz","vec2(position.x,-position.y)").replace("top=normal.y","top=1.")} fragmentShader={waterFragment}/>
    </mesh>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,1.152,0]} renderOrder={4}>
      <torusGeometry args={[.845,.012,8,96]}/><meshBasicMaterial color="#ddebff" transparent opacity={.88}/>
    </mesh>
    <points renderOrder={2}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[bubbles,3]}/></bufferGeometry>
      <shaderMaterial onUpdate={bind} transparent depthWrite={false} depthTest={false}
        vertexShader={`uniform float rise,level,t; varying float fade;
          void main(){
            float h=(rise-position.z*.32)*(1.5+.6*position.y);
            fade=smoothstep(0.,.15,h)*(1.-smoothstep(.76,.99,h));
            vec3 p=vec3((position.x-.5)*1.21+.035*sin(t*8.+position.z*42.),-.94+level*h*1.91,position.y*.33);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            gl_PointSize=2.+5.*position.z;
          }`}
        fragmentShader={`varying float fade;void main(){
          float d=length(gl_PointCoord-.5);
          gl_FragColor=vec4(.83,.97,1.,fade*(1.-smoothstep(.32,.5,d))*(.18+.82*smoothstep(.13,.31,d)));
        }`}/>
    </points>
  </>;
}
export default function Glass(props:Props){
  return <Canvas camera={{position:[0,2,8],fov:21}} frameloop={props.paused?"demand":"always"}
    dpr={[1,2]} gl={{alpha:true,antialias:true}} onCreated={({gl,invalidate})=>{
      gl.domElement.addEventListener("webglcontextlost",e=>e.preventDefault());
      gl.domElement.addEventListener("webglcontextrestored",()=>invalidate());
    }}>
    <Vessel {...props}/>
  </Canvas>;
}
