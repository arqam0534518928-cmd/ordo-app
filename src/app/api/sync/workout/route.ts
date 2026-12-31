import type {NextRequest} from "next/server";
import {client,noStore,session} from "../../health-auth";
import {decodeFit} from "./fit";

async function recording(link:string) {
  const url=new URL(link);
  if(url.protocol!=="https:" || url.port || url.username || url.password ||
    !/(^|\.)(wahooligan\.com|wahoofitness\.com)$/.test(url.hostname)) throw Error("Unknown file host");
  const response=await fetch(url,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!response.ok || !response.body)throw Error("No file");
  const reader=response.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>16*1024*1024){await reader.cancel();throw Error("File too large")}
    chunks.push(value);
  }
  return decodeFit(Buffer.concat(chunks));
}
export async function GET(req:NextRequest){
  const id=req.nextUrl.searchParams.get("id");
  if(!id||!/^\d{1,18}$/.test(id))return new Response(null,{status:400});
  const wahoo=client("wahoo",session(req).data);
  if(!wahoo.status.connected)return new Response(null,{status:401});
  try{
    const summary=await wahoo.get<{file?:{url?:string}}>("workouts/"+id+"/workout_summary");
    if(!summary.file?.url)return new Response(null,{status:204,headers:noStore});
    return Response.json(await recording(summary.file.url),{headers:noStore});
  }catch{return new Response(null,{status:502,headers:noStore})}
}
