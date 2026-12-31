import { Canvas, useLoader, useThree } from "@react-three/fiber";
import { DoubleSide, TextureLoader, type BufferGeometry } from "three";
import { useMemo, useLayoutEffect, useRef, Suspense } from "react";

const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
const bell=(y:number,center:number,width:number)=>Math.exp(-(((y-center)/width)**2));

// An orthographic loft. The atlas supplies surface detail. Torso depth and
// section radii vary independently from the limbs and skeletal landmarks.
export function physique(height:number, weight:number, fat:number) {
  const lean = clamp((weight*(1-fat/100)/(height/100)**2-21)/10,-.95,1);
  const adipose = clamp((fat-16)/24,-.55,1.5);
  const mass = clamp((weight/(height/100)**2-25)/18,-.85,1);
  function section(y:number) {
    const waist=bell(y,455,96), chest=bell(y,300,80), shoulder=bell(y,242,64);
    const pelvis=bell(y,578,100), thigh=bell(y,732,125);
    const breadth=1+.15*mass*bell(y,500,300)+.1*mass*thigh;
    const torso=breadth + (.33*adipose+.10*mass)*waist + (.13*lean+.07*adipose)*chest
        + .13*lean*shoulder + .12*adipose*pelvis + .07*lean*thigh;
    const limb=breadth + .15*lean*shoulder + .05*lean*chest;
    const radius=100+33*chest+14*pelvis+34*thigh;
    const depth=75+25*chest+waist*(44*adipose+14*mass)+15*lean*chest;
    return {torso,limb,radius,depth,waist};
  }
  function project(x:number,s:ReturnType<typeof section>) {
    const u=clamp((Math.abs(x)-s.radius)/150,0,1);
    // Offset the arms with the chest wall, preserving clearance at the waist.
    return x*s.limb + Math.sign(x)*Math.min(Math.abs(x),s.radius)*(s.torso-s.limb)*(1-u*.62);
  }
  function mapPath(path:string,center:number) {
    return path.replace(/(\d+) (\d+)/g,(_,x,y)=>
      (center+project(+x-center,section(+y))).toFixed(2)+" "+y);
  }
  return {section,project,mapPath,softness:clamp((fat-12)/26,0,.94)};
}
type Shape=ReturnType<typeof physique>;

// On devices without WebGL, project torso and limb sections onto a static
// canvas using the same model coordinates as the muscle hit areas.
export function FlatFigure({shape,center}:{shape:Shape;center:number}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const image=useMemo(()=>{
    const atlas=new Image();
    atlas.crossOrigin="anonymous";
    return atlas;
  },[]);
  useLayoutEffect(()=>{
    const context=canvas.current?.getContext("2d");
    if(!context)return;
    function draw(){
      if(!context)return;
      context.clearRect(0,0,780,1254);
      for(let y=0;y<1254;y+=3) {
        const s=shape.section(y+1);
        const radius=Math.round(s.radius);
        const mid=Math.round(shape.project(radius,s));
        const end=Math.round(shape.project(305,s));
        context.drawImage(image,center-radius,y,2*radius,3,390-mid,y,2*mid,3);
        context.drawImage(image,center-305,y,305-radius,3,390-end,y,end-mid,3);
        context.drawImage(image,center+radius,y,305-radius,3,390+mid,y,end-mid,3);
      }
    }
    image.onload=draw;
    if(!image.src)image.src="/anatomy.webp";
    else if(image.naturalWidth)draw();
    return ()=>{image.onload=null;};
  },[shape,center,image]);
  return <canvas aria-hidden className="skin" ref={canvas} width={780} height={1254}/>;
}

const cols=72, rows=156;
const indices=new Uint16Array(cols*rows*6);
for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++){
  const a=y*(cols+1)+x,b=a+cols+1;
  indices.set([a,b,a+1,b,b+1,a+1],i);i+=6;
}

function Surface({shape,center}:{shape:Shape;center:number}) {
  const texture=useLoader(TextureLoader,"/anatomy.webp");
  const uniforms=useMemo(()=>({atlas:{value:texture},softness:{value:shape.softness}}),[texture,shape]);
  const geometry=useRef<BufferGeometry>(null);
  const invalidate=useThree(state=>state.invalidate);
  const points=useMemo(()=>new Float32Array((cols+1)*(rows+1)*3),[]);
  const uvs=useMemo(()=>new Float32Array((cols+1)*(rows+1)*2),[]);
  // Keep GPU buffers allocated across slider changes.
  useLayoutEffect(()=>{
    for(let j=0,k=0;j<=rows;j++){
      const y=j/rows*1254, s=shape.section(y);
      for(let i=0;i<=cols;i++,k++){
        const x=(i/cols-.5)*610;
        const dx=shape.project(x,s);
        const z=s.depth*Math.sqrt(Math.max(0,1-(x/s.radius)**2));
        points[3*k]=dx; points[3*k+1]=627-y; points[3*k+2]=z;
        uvs[2*k]=(center+x)/1254; uvs[2*k+1]=1-j/rows;
      }
    }
    geometry.current!.attributes.position.needsUpdate=true;
    geometry.current!.attributes.uv.needsUpdate=true;
    invalidate();
  },[shape,center,points,uvs,invalidate]);
  return <mesh frustumCulled={false}>
    <bufferGeometry ref={geometry}>
      <bufferAttribute attach="attributes-position" args={[points,3]}/>
      <bufferAttribute attach="attributes-uv" args={[uvs,2]}/>
      <bufferAttribute attach="index" args={[indices,1]}/>
    </bufferGeometry>
    <shaderMaterial uniforms={uniforms} side={DoubleSide} transparent
      vertexShader={`
        varying vec2 tex;
        varying vec3 p;
        void main(){
          tex=uv; p=position;
          gl_Position=vec4(position.xy/vec2(390.,627.),-position.z/300.,1.);
        }
      `}
      fragmentShader={`
        varying vec2 tex;
        varying vec3 p;
        uniform sampler2D atlas;
        uniform float softness;
        void main(){
          vec4 skin=texture2D(atlas,tex);
          vec3 n=normalize(cross(dFdx(p),dFdy(p)));
          float belly=(1.-smoothstep(70.,135.,abs(p.y-199.)))*smoothstep(0.,48.,p.z);
          float light=max(0.,dot(n,normalize(vec3(-.4,.46,1.))));
          vec3 volume=vec3(.13,.125,.12)+vec3(.44)*light;
          vec3 color=mix(skin.rgb*.9,volume,softness*belly);
          gl_FragColor=vec4(color,skin.a);
        }
      `}/>
  </mesh>;
}
export default function Physique({shape,center}:{shape:Shape;center:number}) {
  return <div className="skin" aria-hidden>
    <Canvas dpr={[1,2]} frameloop="demand" gl={{alpha:true,antialias:false}}
      onCreated={state=>{
        const canvas=state.gl.domElement;
        canvas.addEventListener("webglcontextlost",e=>e.preventDefault());
        canvas.addEventListener("webglcontextrestored",()=>state.invalidate());
      }}>
      <Suspense fallback={null}><Surface shape={shape} center={center}/></Suspense>
    </Canvas>
  </div>;
}
