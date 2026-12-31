import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { Integration as Provider } from "../health/data";

type Credentials = {client_id:string; client_secret:string};
type Token = {access:string; refresh?:string; expires:number};
type Account = {
  keys?:Credentials; token?:Token; pending?:{state:string; expires:number};
  refreshing?:Promise<Token>;
};
type Store = Record<Provider,Account> & {expires:number};
// Ordo runs as one local Next server. Only the opaque session id leaves this process.
const runtime = globalThis as typeof globalThis & {ordoHealth?:Map<string,Store>};
const stores = runtime.ordoHealth ??= new Map<string,Store>();
const random = ()=>randomBytes(32).toString("hex");
const ttl = 7*86400;
const providers = {
  withings:{auth:"https://account.withings.com/oauth2_user/authorize2",token:"https://wbsapi.withings.net/v2/oauth2",
    scope:"user.metrics"},
  whoop:{auth:"https://api.prod.whoop.com/oauth/oauth2/auth",token:"https://api.prod.whoop.com/oauth/oauth2/token",
    scope:"read:cycles read:recovery read:sleep read:workout offline"},
  wahoo:{auth:"https://api.wahooligan.com/oauth/authorize",token:"https://api.wahooligan.com/oauth/token",
    scope:"user_read workouts_read offline_data"},
};
export const noStore={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};

function origin(req:NextRequest) {
  const host=req.headers.get("host") ?? "";
  const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  if(local) return req.nextUrl.protocol+"//"+host;
  const url=process.env.ORDO_ORIGIN;
  if(url && url.startsWith("https://") && new URL(url).host===host) return new URL(url).origin;
  return null;
}
function credentials(p:Provider, account:Account) {
  if(account.keys) return account.keys;
  const client_id=process.env[p.toUpperCase()+"_CLIENT_ID"];
  const client_secret=process.env[p.toUpperCase()+"_CLIENT_SECRET"];
  return client_id && client_secret ? {client_id,client_secret} : undefined;
}
export function session(req:NextRequest) {
  const now=Date.now();
  for(const [id, data] of stores) if(data.expires<=now) stores.delete(id);
  const id=req.cookies.get("ordo-health")?.value;
  const found=id && stores.get(id);
  const data:Store=found || {whoop:{},wahoo:{},withings:{},expires:now+ttl*1000};
  data.withings??={};
  const base=origin(req);
  return {data,base,save(response:NextResponse){
    const key=found ? id! : random();
    stores.set(key,data);
    response.cookies.set("ordo-health",key,{httpOnly:true,sameSite:"lax",secure:base?.startsWith("https:"),
      path:"/api",maxAge:Math.ceil((data.expires-now)/1000)});
    return response;
  }};
}

async function exchange(p:Provider,account:Account,grant:Record<string,string>) {
  const keys=credentials(p,account);
  if(!keys) throw Error("Missing credentials");
  const result=await fetch(providers[p].token,{method:"POST",cache:"no-store",signal:AbortSignal.timeout(12000),
    body:new URLSearchParams({...keys,...grant,...(p==="withings"?{action:"requesttoken"}:{})}),redirect:"error"});
  if(!result.ok) throw Error("Authorization failed");
  const response=await result.json();
  const json=p==="withings"?response.body:response;
  if(!json?.access_token) throw Error("Invalid token");
  const token={access:json.access_token, refresh:json.refresh_token ?? grant.refresh_token,
    expires:Date.now()+1000*Number(json.expires_in??3600)};
  account.token=token;
  return token;
}

export function client(p:Provider,data:Store) {
  const account=data[p];
  const status={configured:!!credentials(p,account),sessionKeys:!!account.keys,connected:!!account.token,error:false};
  async function get<T>(path:string):Promise<T> {
    const base=p==="whoop"?"https://api.prod.whoop.com/developer/v2/":"https://api.wahooligan.com/v1/";
    async function refresh(current:Token) {
      if(current!==account.token && account.token) return account.token;
      if(!current.refresh) throw Error("Reconnect");
      return account.refreshing ??= exchange(p,account,{grant_type:"refresh_token",refresh_token:current.refresh,
        ...(p==="whoop"?{scope:"offline"}:{})}).finally(()=>{delete account.refreshing});
    }
    const request=(t:Token)=>fetch(p==="withings"?"https://wbsapi.withings.net/measure":base+path,{
      ...(p==="withings"?{method:"POST",body:new URLSearchParams(path)}:{}),
      headers:{Authorization:"Bearer "+t.access},
      signal:AbortSignal.timeout(12000),cache:"no-store",redirect:"error"});
    let token=account.token;
    if(!token) throw Error("Disconnected");
    if(token.expires<=Date.now()+30000) token=await refresh(token);
    let result=await request(token);
    if(result.status===401) result=await request(await refresh(token));
    if(!result.ok) throw Error("Sync failed");
    return result.json();
  }
  return {status,get};
}

export async function authorize(req:NextRequest,p:Provider) {
  const {data,base,save}=session(req);
  if(!base) return new Response("Use localhost or configure ORDO_ORIGIN.",{status:403});
  const account=data[p];
  const keys=credentials(p,account);
  const redirect_uri=base+"/api/auth/"+p;
  const redirect=(url:string)=>NextResponse.redirect(url,{status:303,headers:noStore});
  const home=(status:string)=>redirect(base+"/?health="+p+"-"+status+"#body");
  if(req.method!=="GET") {
    if(req.headers.get("origin")!==base) return new Response(null,{status:403});
    if(req.method==="DELETE"){
      data[p]={};
      return new Response(null,{status:204,headers:noStore});
    }
    const body=await req.json().catch(()=>null);
    const valid=(s:unknown)=>typeof s==="string" && s.trim() && s.length<=1024;
    if(!valid(body?.client_id)||!valid(body?.client_secret)) return new Response(null,{status:400});
    data[p]={keys:{client_id:body.client_id.trim(),client_secret:body.client_secret.trim()}};
    return save(NextResponse.json({configured:true},{headers:noStore}));
  }
  const q=req.nextUrl.searchParams;
  if(q.has("code")||q.has("error")||q.has("state")){
    const pending=account.pending;
    if(!pending || pending.expires<Date.now() || pending.state!==q.get("state")) return home("failed");
    delete account.pending;
    const code=q.get("code");
    if(!code || q.has("error")) return home("cancelled");
    try {
      await exchange(p,account,{grant_type:"authorization_code",code,redirect_uri});
      return home("connected");
    } catch {return home("failed")}
  }
  if(!keys) return home("setup");
  // WHOOP's OAuth guide requires exactly eight characters.
  const state=p==="whoop" ? randomBytes(6).toString("base64url") : random();
  account.pending={state,expires:Date.now()+600000};
  const {auth,scope}=providers[p];
  const query=new URLSearchParams({client_id:keys.client_id,redirect_uri,state,scope,response_type:"code"});
  return save(redirect(auth+"?"+query));
}
