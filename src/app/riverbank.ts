// One static triangle batch, reused below the waterline for the reflection.
type Point = [number, number, number];

export function riverbank() {
  let seed = 185;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const positions: number[] = [], colors: number[] = [];
  const canopy:Point[]=[];
  const tau = Math.PI * 2;
  function face(a:Point,b:Point,c:Point,color:number,light:number) {
    positions.push(...a,...b,...c);
    const r = (color >> 16) * light / 255;
    const g = ((color >> 8) & 255) * light / 255;
    const blue = (color & 255) * light / 255;
    for(let i=0;i<3;i++) colors.push(r,g,blue);
  }
  function ring(x:number,y:number,z:number,w:number,d:number,n:number,rough=.12) {
    return Array.from({length:n},(_,i):Point=>{
      const angle=tau*i/n, size=1+rough*(random()-.5);
      return [x+w*Math.cos(angle)*size,y,z+d*Math.sin(angle)*size];
    });
  }
  function band(lo:Point[],hi:Point[],color:number,light:number) {
    for(let i=0;i<lo.length;i++){
      const j=(i+1)%lo.length;
      const side=light*(.7+.27*Math.cos(tau*i/lo.length)+random()*.24);
      face(lo[i],hi[i],hi[j],color,side);
      face(lo[i],hi[j],lo[j],color,side*.94);
    }
  }
  function stone(x:number,y:number,z:number,w:number,h:number,d:number,leaf=false){
    const n=leaf?6:7;
    const edge=ring(x,y,z,w,d,n,.62);
    const top=ring(x,y+h*.69,z,w*.72,d*.73,n,.58);
    if(leaf) canopy.push(...edge);
    const green=random()<.5?0x80aa38:0x42914a;
    band(ring(x,y-h*.8,z,w*.55,d*.6,n),edge,leaf?0x135144:0x233b3c,.8);
    band(edge,top,leaf?green:0x51625d,leaf?.79:.91);
    for(let i=0;i<n;i++)
      face(top[i],top[(i+1)%n],[x,y+h,z],leaf?0xb1c942:0x7b9648,.65+random()*.52);
  }
  function tree(x:number,y:number,z:number,h:number,near:boolean){
    const r=h*(.012+random()*.014), dx=h*(random()-.5)*.09;
    const bark=random()>.4?0x443a2c:0x253435;
    const root=ring(x,y-.2,z,r*1.8,r*1.8,6);
    const trunk=ring(x,y+h*.12,z,r,r,6);
    band(root,trunk,bark,.65);
    band(trunk,ring(x+dx,y+h,z,r*.28,r*.28,6),bark,.91);
    const crown=near && random()<.46;
    for(let k=0;k<(near?7:4);k++){
      const f=k/(near?7:4), a=k*2.4+z;
      const height=y+h*(.3+.67*f);
      const w=h*(.17-.11*f);
      const tx=x+dx*f, bx=tx+Math.cos(a)*w, bz=z+Math.sin(a)*w;
      if(crown){
        const by=height+h*.1;
        face([tx,height,z],[tx,height+r,z],[bx,by,bz],bark,1);
        stone(bx,by,bz,w*.91,h*.09,w,true);
      }else{
        // Serrated skirts with individual drooping branch tips.
        const n=near?19:10;
        const tint=k%2?0x1b6244:0x225b42;
        const edge=ring(tx,height,z,w,w,n,.96);
        if(near)canopy.push(...edge);
        for(let j=0;j<n;j++) edge[j][1]-=random()*w*.52;
        for(let j=0;j<n;j++){
          const v=edge[j],u=edge[(j+1)%n];
          const brightness=.59+.29*Math.cos(tau*j/n)+random()*.32;
          face(v,u,[tx,height+h*.24,z],tint,brightness);
          if(near)face(v,u,[v[0]*1.17-tx*.17,v[1]-w*.25,v[2]*1.17-z*.17],0x52943a,brightness);
        }
      }
    }
  }
  for(const side of [-1,1]){
    let prev:Point[]=[];
    for(let i=0;i<=104;i++){
      const d=i*.55, z=5-d, bend=Math.sin(d*.24)*1.3;
      const edge=bend+side*(3.05+Math.cos(d*.57)*.64+random()*.44);
      const bank:Point[]=[[edge-side*.6,-.45,z],[edge,.34+random()*.32,z],[edge+side*3,1.5+random(),z],[side*60,8,z]];
      if(i)for(let j=0;j<3;j++){
        face(prev[j],prev[j+1],bank[j],0x284539,.95);
        face(bank[j],prev[j+1],bank[j+1],0x496627,.83);
      }
      prev=bank;
      if(d<22){
        const w=.25+random()*.85;
        stone(edge-side*random()*.85,.07,z,w,w*(.43+random()*.58),w*.91);
        for(let j=0;j<24;j++){
          const x=edge+side*random()*1.8, y=.3+random()*.47;
          face([x,y,z],[x+.055,y,z],[x+random()*.47-.28,y+.15+random()*.58,z+.1],0x86aa3b,.42+random()*.83);
        }
      }
      if(i%3===0)tree(edge+side*(.25+random()*1.7),.4,z,6+random()*9,d<26);
      if(i%2===0)tree(edge+side*(2+random()*Math.max(5,d)),1.2,z,10+random()*13,false);
    }
  }
  for(let i=0;i<14;i++){
    const w=random()*.42+.08;
    stone((random()-.5)*5.8,-.04,2-random()*15,w,w*.58,w*.8);
  }
  const baseCount=positions.length/3;
  // Fine foliage is last so slower GPUs can skip it without rebuilding geometry.
  for(const [x,y,z] of canopy){
    if(y>10 || z>5)continue;
    for(let i=0;i<9;i++){
      const a=x+random()*.84-.42,b=y+random()*.7-.35;
      const dx=(random()-.5)*.58;
      face([a,b,z],[a+.1,b+.11,z+.07],[a+dx,b-.23,z+.18],
        i%3===0?0x9cc948:0x256543,.51+random()*.63);
    }
  }
  return {positions:new Float32Array(positions),colors:new Float32Array(colors),baseCount};
}
