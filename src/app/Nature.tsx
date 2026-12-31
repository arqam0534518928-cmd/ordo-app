import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, MathUtils, type BufferGeometry } from "three";
import { riverbank } from "./riverbank";

// R3F copies uniform descriptors. Share their vector values between all passes.
const clock = `
  uniform vec2 frame;
  #define time frame.x
  #define aspect frame.y
`;
const bankVertex = clock + `
  varying vec3 shade;
  varying float height;
  void main(){
    height=position.y;
    vec4 world=modelMatrix*vec4(position,1.);
    float depth=6.-world.z;
    bool reflection=world.y < -1.7;
    vec3 mist=mix(vec3(.29,.62,.56),vec3(1.,.92,.62),smoothstep(10.,48.,depth));
    float sun=smoothstep(-1.,9.,position.y) + .19*sin(world.z*2.7+world.x);
    vec3 lit=color*vec3(.79,1.,.98)+vec3(.23,.18,.03)*max(0.,sun);
    shade=mix(lit,mist,1.-exp(-.032*max(0.,depth-4.)));
    if(reflection){
      world.x+=.053*sin(world.z*6.+time*2.1+world.x)*sin(world.y*16.+time*2.);
      world.y+=.036*cos(world.y*20.+time*3.+world.x*6.);
      shade*=vec3(.66,.88,.94);
    }
    gl_Position=projectionMatrix*viewMatrix*world;
  }`;
const bankFragment=`
  varying vec3 shade;
  varying float height;
  void main(){
    if(height<0.)discard;
    gl_FragColor=vec4(shade,1.);
  }`;
const waterVertex=clock + `
  varying vec3 river;
  void main(){
    vec3 p=position;
    p.z=4.-uv.y*56.;
    p.y=.025*sin(p.z*3.8-time*2.+p.x*2.)+.013*sin(p.z*5.-time*3.-p.x*4.);
    river=p;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`;
const waterFragment=clock + `
  varying vec3 river;
  void main(){
    float x=river.x, z=river.z, t=time;
    float phase=z*8.-t*3.4;
    float swell=sin(phase+sin(x*4.+t)+sin(x*1.7+z));
    float ripples=sin(phase*2.6+x*5.+swell*2.)+sin(phase*3.7-x*3.+swell);
    float wave=.5+.25*ripples;
    float farBank=smoothstep(0.,38.,-z);
    float beam=exp(-pow(abs(x-(6.-z)*.1+swell*.37),2.)*.84);
    float shine=pow(wave,8.)*(.4+beam*1.8);
    vec3 water=mix(vec3(.024,.39,.4),vec3(.24,.78,.74),wave*.6+farBank*.4);
    water=mix(water,vec3(1.,.93,.62),beam*.47+shine);
    gl_FragColor=vec4(water,.41+.22*wave+.3*shine);
  }`;
const skyVertex=`
  varying vec2 point;
  void main(){
    point=uv;
    gl_Position=vec4(position.xy*2.,.99999,1.);
  }`;
const lightFragment=clock + `
  varying vec2 point;
  void main(){
    vec2 ray=(point-.5)*vec2(aspect,1.)-vec2(.14,.32);
    float a=atan(ray.x,-ray.y)+.018*sin(time*.33);
    float r=length(ray);
    float stripes=pow(.5+.5*sin(37.*a+3.*sin(a*14.)),4.)*.15+.06*pow(.5+.5*sin(93.*a),3.);
    float shafts=stripes*smoothstep(.05,.4,-a)*(1.-smoothstep(.5,1.6,-a))*smoothstep(.0,.14,r);
    gl_FragColor=vec4(1.,.89,.56,exp(-r*6.)*.78+exp(-r*r*1100.)+shafts*exp(-r*1.8));
  }`;

const leafVertex=clock + `
  uniform vec2 mouse;
  varying float light;
  void main(){
    float id=position.z, t=time*(.05+id*.04);
    float phase=fract(position.y+t);
    float z=1.+id*4.;
    vec2 p=vec2(position.x+.16*sin(phase*5.+id*70.)+.034*sin(time+id*50.),.66-phase*1.32);
    p.x*=aspect;
    vec2 delta=p-mouse*vec2(aspect,1.);
    p+=delta*exp(-dot(delta,delta)*26.)*1.65;
    float angle=time*1.8+id*112.;
    vec2 leaf=uv-.5;
    leaf.y*=.28+.24*cos(angle*1.7);
    leaf=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*leaf;
    vec3 v=vec3(p*z*.9326+leaf*.049,6.-z);
    gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
    light=.5+.5*sin(angle);
  }`;
const leafFragment=`
  varying float light;
  void main(){
    gl_FragColor=vec4(mix(vec3(.24,.53,.12),vec3(.98,.9,.32),light),.88);
  }`;

export default function Nature(){
  const bank=useMemo(riverbank,[]);
  const detail=useRef<BufferGeometry>(null);
  const foliage=useRef<BufferGeometry>(null);
  const sample=useRef({frames:0,elapsed:0});
  const leaves=useMemo(()=>{
    const pos=[], uv=[];
    for(let i=0;i<48;i++){
      for(const [x,y] of [[0,.5],[.45,1],[1,.5],[0,.5],[1,.5],[.55,0]]){
        pos.push((i*.618034)%1.2-.6,(i*.3825)%1,(i*.7519)%1);
        uv.push(x,y);
      }
    }
    return {positions:new Float32Array(pos),uv:new Float32Array(uv)};
  },[]);
  const uniforms=useMemo(()=>({frame:{value:[0,1]},mouse:{value:[0,0]}}),[]);
  const target=useRef([0,0]);
  useEffect(()=>{
    function move(e:PointerEvent){
      target.current[0]=e.clientX/innerWidth-.5;
      target.current[1]=.5-e.clientY/innerHeight;
    }
    function reset(){target.current.fill(0)}
    window.addEventListener("pointermove",move);
    document.documentElement.addEventListener("pointerleave",reset);
    return ()=>{
      window.removeEventListener("pointermove",move);
      document.documentElement.removeEventListener("pointerleave",reset);
    };
  },[]);
  useFrame(({camera,size},dt)=>{
    const perf=sample.current;
    if(dt<.2 && perf.frames<100){
      perf.elapsed+=dt;
      if(++perf.frames===100 && perf.elapsed>1.79){
        detail.current?.setDrawRange(0,bank.baseCount);
        foliage.current?.setDrawRange(0,24*6);
      }
    }
    const delta=Math.min(.05,dt);
    uniforms.frame.value[0]+=delta;
    uniforms.frame.value[1]=size.width/size.height;
    const mouse=uniforms.mouse.value;
    for(let i=0;i<2;i++) mouse[i]=MathUtils.damp(mouse[i],target.current[i],4,delta);
    camera.position.x=mouse[0]*.26;
    camera.position.y=mouse[1]*.09;
  });
  return <>
    <color attach="background" args={["#f5e7ad"]}/>
    <group position-y={-1.7}>
      {[1,-1].map(sign=><mesh key={sign} scale-y={sign} frustumCulled={false}>
        <bufferGeometry ref={sign===1?detail:undefined} drawRange-count={sign===1?bank.positions.length/3:bank.baseCount}>
          <bufferAttribute attach="attributes-position" args={[bank.positions,3]}/>
          <bufferAttribute attach="attributes-color" args={[bank.colors,3]}/>
        </bufferGeometry>
        <shaderMaterial vertexColors side={DoubleSide} uniforms={uniforms}
          vertexShader={bankVertex} fragmentShader={bankFragment}/>
      </mesh>)}
      <mesh frustumCulled={false} renderOrder={1}>
        <planeGeometry args={[18,1,64,196]}/>
        <shaderMaterial transparent uniforms={uniforms} depthWrite={false}
          vertexShader={waterVertex} fragmentShader={waterFragment}/>
      </mesh>
    </group>
    <mesh frustumCulled={false} renderOrder={2}>
      <planeGeometry/>
      <shaderMaterial transparent depthTest={false} depthWrite={false} uniforms={uniforms}
        vertexShader={skyVertex} fragmentShader={lightFragment}/>
    </mesh>
    <mesh frustumCulled={false} renderOrder={3}>
      <bufferGeometry ref={foliage}>
        <bufferAttribute attach="attributes-position" args={[leaves.positions,3]}/>
        <bufferAttribute attach="attributes-uv" args={[leaves.uv,2]}/>
      </bufferGeometry>
      <shaderMaterial transparent side={DoubleSide} forceSinglePass depthWrite={false} uniforms={uniforms}
        vertexShader={leafVertex} fragmentShader={leafFragment}/>
    </mesh>
  </>;
}
