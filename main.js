import {createClient} from '@supabase/supabase-js'
import {createIcons,ListChecks,Repeat2,Dumbbell,Wallet,BookOpen,Gift,Target,Settings,Plus,Check,Pencil,Trash2,Lock,LogOut,House,RefreshCw,X} from 'lucide'
import {repository,unwrap,escapeHTML as e,today} from './db.js'
import {record,verify,hash} from './pin.js'
import {sections,tables} from './sections.js'

const sb=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY,{
 auth:{flowType:'pkce',storage:sessionStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
})
const app=document.querySelector('#app'),modal=document.querySelector('#modal'),notice=document.querySelector('#notice')
const icons=()=>createIcons({icons:{ListChecks,Repeat2,Dumbbell,Wallet,BookOpen,Gift,Target,Settings,Plus,Check,Pencil,Trash2,Lock,LogOut,House,RefreshCw,X}})
const ico=n=>'<i data-lucide="'+n+'"></i>'
const btn=(action,label,icon='',cls='')=>'<button type="button" class="'+cls+'" data-action="'+action+'">'+(icon?ico(icon):'')+label+'</button>'
const brand='<b class="brand" dir="ltr"><span>◉</span> Ordo</b>'
const endpoint=location.origin+'/'
let user,db,tab='home',rows={},points=0,locked=true,pinned=false,hidden=[],epoch=0,ready=false,timeout
function tell(msg){(modal.open?modal:document.body).append(notice);clearTimeout(timeout);notice.textContent=msg;timeout=setTimeout(()=>notice.textContent='',4800)}
function fail(error){
 tell(({PIN:'الرمز غير صحيح. استخدم ستة أرقام.',WAIT:'انتظر دقيقة قبل المحاولة مجدداً.',LOW_BALANCE:'رصيد النقاط غير كافٍ.',UNAVAILABLE:'المكافأة غير متاحة.',PGRST202:'شغّل ملف rewards.sql أولاً.',23505:'يوجد سجل مماثل بالفعل.',23503:'تحقق من السجلات المرتبطة أولاً.',invalid_credentials:'البريد أو كلمة المرور غير صحيحة.',email_not_confirmed:'أكد بريدك الإلكتروني أولاً.',weak_password:'اختر كلمة مرور أقوى.',over_email_send_rate_limit:'انتظر قبل طلب رسالة أخرى.'})[error.code==='P0001'?error.message:error.code||error.message]||'تعذرت العملية. تحقق من الاتصال والبيانات وحاول مجدداً.')
}
const pinInput=(key,label)=>`<label>${label}<input required type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" name="${key}" autocomplete="off"></label>`
function auth(join=false){
 app.innerHTML=`<section class="gate"><article>${brand}<h1>${join?'حساب جديد':'أهلاً بعودتك'}</h1><p>مهامك وعاداتك وأهدافك في مكان واحد.</p>
 <form id="${join?'join':'login'}"><label>البريد الإلكتروني<input dir="ltr" required name="email" type="email" autocomplete="email" placeholder="you@example.com"></label>
 <label>كلمة المرور<input dir="ltr" required name="password" type="password" ${join?'minlength="8"':''} autocomplete="${join?'new':'current'}-password"></label>
 <button class="primary">${join?'إنشاء حساب':'تسجيل الدخول'}</button></form>
 <div class="or">أو</div>${btn('google','<strong dir="ltr">G</strong> المتابعة باستخدام Google','','wide')}
 ${btn(join?'login':'join',join?'لديّ حساب بالفعل':'إنشاء حساب جديد','','link wide')}</article></section>`
}
modal.addEventListener('close',()=>{if(modal.contains(notice)){notice.textContent='';document.body.append(notice)}})
function barrier(){
 epoch++;locked=true;ready=false;rows={};points=0;document.body.append(notice);modal.close();modal.innerHTML='';notice.textContent=''
 app.innerHTML=`<section class="gate"><article>${brand}<h1>التطبيق مقفل</h1><form id="unlock">${pinInput('pin','رمز الجهاز من 6 أرقام')}<button class="primary">فتح</button></form>${btn('logout','تسجيل الخروج','log-out','wide')}</article></section>`
 icons()
}
async function account(next){
 const token=++epoch
 document.body.append(notice);modal.close();modal.innerHTML='';notice.textContent='';app.textContent='Ordo'
 user=next;rows={};db=null;ready=false;locked=true;points=0;pinned=false;tab='home';hidden=[]
 if(!next)return auth()
 db=repository(sb,next.id)
 const pref=next.user_metadata?.ordo_hidden
 hidden=Array.isArray(pref)?Object.keys(sections).filter(k=>pref.includes(k)):[]
 try{
  const rec=await record(next.id)
  if(token!==epoch)return
  pinned=!!rec
  if(pinned)return barrier()
  locked=false;await load()
 }catch{if(token===epoch){app.innerHTML='تعذر فحص قفل الجهاز. فعّل تخزين المتصفح. '+btn('logout','خروج')}}
}
sb.auth.onAuthStateChange((event,session)=>{
 const next=session?.user
 if(event==='INITIAL_SESSION'||next?.id!==user?.id||event==='SIGNED_OUT')void account(next)
 else if(next)user=next
})
if(location.search.includes('error=')||location.hash.includes('error='))tell('تعذر تسجيل الدخول. حاول مجدداً.')
async function load(){
 if(locked||!user)return
 const token=++epoch
 ready=false;document.body.append(notice);modal.close();modal.innerHTML='';app.innerHTML='<section class="gate">'+brand+'</section>'
 const keys=tab==='home'?['tasks','habits','habit_logs'].filter(k=>!hidden.includes(k==='tasks'?k:'habits')):Object.keys(sections[tab]?.[2]||{})
 try{
  const [entries,total]=await Promise.all([Promise.all(keys.map(async k=>[k,await db.list(k)])),tab==='rewards'?db.points():0])
  if(token!==epoch)return
  rows=Object.fromEntries(entries);points=total;ready=true;render()
 }catch(err){
  if(token!==epoch)return
  app.innerHTML='<article>تعذر تحميل البيانات. '+btn('reload','إعادة المحاولة')+btn('logout','خروج')+'</article>';fail(err)
 }
}
const visible=()=>Object.keys(sections).filter(k=>!hidden.includes(k))
const titleOf=r=>r?.title||r?.name||r?.exercise_name||r?.category||''
const get=(t,id)=>rows[t]?.find(x=>x.id===id)
const completed=(t,r)=>t==='tasks'?r.status==='completed':t==='habits'?rows.habit_logs.some(l=>l.habit_id===r.id&&l.log_date===today()&&l.completed):r.completed
function row(t,r){
 const [label,...fields]=tables[t]
 const done=completed(t,r)
 let name=titleOf(r)||label
 if(t==='weight_logs')name=r.weight_kg+' كغم'
 if(t==='habit_logs')name=titleOf(get('habits',r.habit_id))
 if(t==='points_history')name=(r.points>0?'+':'')+r.points+' نقطة • '+(r.description||'استبدال')
 if(t==='reward_redemptions')name=titleOf(get('rewards',r.reward_id))+' • '+r.points_spent+' نقطة'
 const details=fields.map(([k,l,type])=>{
  let v=r[k]
  if(v==null||v===''||v===name||k==='habit_id')return ''
  if(typeof type==='object')v=type[v]||v
  else if(type?.startsWith('@'))v=titleOf(get(type.slice(1),v))
  else if(type==='datetime-local')v=new Date(v).toLocaleString('ar')
  return e(l)+' '+e(v)
 }).filter(Boolean).join(' · ')
 const action=a=>a+':'+t+':'+r.id
 return `<div class="row ${done?'done':''}">
 ${typeof done==='boolean'?btn(action('toggle'),'<span class="sr">تبديل الإنجاز</span>',done?'check':'','circle'):''}
 <div class="info"><b>${e(name)}</b><small>${details||e(r.redeemed_at?.slice(0,10)||r.created_at.slice(0,10))}</small>
 ${t==='yearly_goals'?'<progress max="100" value="'+Number(r.progress)+'"></progress>':''}</div>
 <div class="actions">${t==='rewards'?(r.is_active?btn(action('redeem'),'استبدال'):'تم الاستبدال'):''}
 ${fields.length&&!(t==='rewards'&&!r.is_active)?btn(action('edit'),'<span class="sr">تعديل</span>','pencil','quiet')+btn(action('delete'),'<span class="sr">حذف</span>','trash-2','quiet'):''}</div></div>`
}
function card(t,list=rows[t]){
 const [label,...fields]=tables[t]
 return `<article><header><h2>${e(({tasks:'المهام',habits:'العادات',workouts:'التدريبات',workout_exercises:'التمارين',weight_logs:'تتبّع الوزن',study_subjects:'المواد',study_sessions:'جلسات الدراسة',finances:'الحركات المالية',budgets:'الميزانيات',rewards:'المكافآت',yearly_goals:'الأهداف',goal_subtasks:'الخطوات'})[t]||label)}</h2>
 ${fields.length?btn('add:'+t,'إضافة','plus','primary'):''}</header>
 ${list.length?list.map(r=>row(t,r)).join(''):'<p class="empty">لا توجد سجلات بعد</p>'}</article>`
}
function settings(){
 return `<article><h2>الأقسام الظاهرة</h2><form id="tabs">${Object.entries(sections).map(([k,[l,i]])=>`<label class="switch">${ico(i)}${l}<input type="checkbox" name="${k}" ${hidden.includes(k)?'':'checked'}></label>`).join('')}<button class="primary">حفظ الأقسام</button></form></article>
 <article><h2>قفل الجهاز</h2><p>قفل إضافي للشاشة عند العودة إلى التطبيق على هذا المتصفح.</p>
 <form id="pin">${pinned?pinInput('old','الرمز الحالي'):pinInput('pin','اختر 6 أرقام')+pinInput('confirm','تأكيد الرمز')}<button>${pinned?'إلغاء القفل':'تفعيل القفل'}</button></form></article>
 <article><p dir="ltr">${e(user.email)}</p>${btn('logout','تسجيل الخروج','log-out')}</article>`
}
function render(){
 const nav={home:['اليوم','house'],...Object.fromEntries(visible().map(k=>[k,sections[k]])),settings:['الإعدادات','settings']}
 let body='',summary=''
 if(tab==='settings')body=settings()
 else if(tab==='home'){
  const tasks=rows.tasks?.filter(r=>!r.is_archived&&(!r.due_date||r.due_date===today()))||[]
  const habits=rows.habits?.filter(r=>r.is_active)||[]
  const n=tasks.length+habits.length,d=tasks.filter(r=>completed('tasks',r)).length+habits.filter(r=>completed('habits',r)).length
  summary=`<div class="hero"><div><small>${new Date().toLocaleDateString('ar',{weekday:'long',day:'numeric',month:'long'})}</small><h2>ما خططك اليوم يا بوس؟</h2></div><div class="ring" style="--pct:${n?100*d/n:0}%"><b dir="ltr">${d} / ${n}</b></div></div>`
  body=(rows.tasks?card('tasks',tasks):'')+(rows.habits?card('habits',habits):'')||btn('go:settings','تخصيص الأقسام')
 }else{
  if(tab==='rewards')summary='<h2>رصيدك '+e(points)+' نقطة</h2>'
  if(tab==='finances'){
   const sums=new Map()
   for(const r of rows.finances) sums.set(r.currency,(sums.get(r.currency)||0)+(r.transaction_type==='expense'?-1:1)*Math.round(Number(r.amount)*100))
   summary=[...sums].map(([c,v])=>'<h2 dir="ltr">'+(v/100).toFixed(2)+' '+e(c)+'</h2>').join('')
  }
  body=Object.keys(rows).map(t=>card(t)).join('')
 }
 app.innerHTML=`<header class="top">${brand}<div>${pinned?btn('lock','قفل','lock'):''}${btn('reload','<span class="sr">تحديث</span>','refresh-cw','quiet')}${btn('go:settings','<span class="sr">الإعدادات</span>','settings','quiet')}</div></header>
 <h1>${nav[tab][0]}</h1>${summary}<section class="stack">${body}</section><nav>${Object.entries(nav).map(([k,[l,i]])=>btn('go:'+k,l,i,k===tab?'active':'')).join('')}</nav>`
 icons()
 document.querySelector('nav .active')?.scrollIntoView({inline:'nearest',block:'nearest'})
}
function field([key,label,type='text',optional,initial],r){
 let value=r?.[key]??(initial==='today'?today():initial==='month'?today().slice(0,7):initial??'')
 const attrs='name="'+key+'" '+(optional?'':'required')
 let input
 if(typeof type==='object'||type.startsWith('@')){
  const options=typeof type==='object'?Object.entries(type):rows[type.slice(1)].map(x=>[x.id,titleOf(x)])
  input='<select '+attrs+'>'+(options.length?options.map(([k,v])=>'<option value="'+e(k)+'" '+(String(value)===k?'selected':'')+'>'+e(v)+'</option>').join(''):'<option value="">أضف السجل الأساسي أولاً</option>')+'</select>'
 }else if(type==='textarea')input='<textarea '+attrs+'>'+e(value)+'</textarea>'
 else{
  if(type==='month')value=value.slice(0,7)
  if(type==='datetime-local'&&value){const d=new Date(value);value=new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
  const pattern={positive:'number" min="1',int:'number" min="0',money:'number" step="0.01" min="0.01',decimal:'number" min="0" step="0.01',percent:'number" min="0" max="100" step="0.01',currency:'text" pattern="[a-zA-Z]{3}'}[type]||type
  input='<input '+attrs+' type="'+pattern+'" value="'+e(value)+'">'
 }
 return '<label>'+label+input+'</label>'
}
function editor(t,id){
 const [label,...fields]=tables[t],r=get(t,id)
 modal.innerHTML=`<header><h2>${id?'تعديل':'إضافة'} • ${label}</h2>${btn('close','إغلاق','x','quiet')}</header><form id="edit" data-table="${t}" data-id="${id||''}">${fields.map(f=>field(f,r)).join('')}<button class="primary">حفظ</button></form>`
 icons();modal.showModal()
}
async function click(action){
 const [cmd,t,id]=action.split(':')
 if(cmd==='logout'){unwrap(await sb.auth.signOut({scope:'local'}));return}
 if(!user){
  if(cmd==='google')unwrap(await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:endpoint}}))
  else auth(cmd==='join')
  return
 }
 if(locked)return
 if(cmd==='reload')return load()
 if(!ready)return
 if(cmd==='go'){tab=t;window.scrollTo(0,0);return load()}
 if(cmd==='lock')return barrier()
 if(cmd==='close'){notice.textContent='';return modal.close()}
 if(cmd==='add'||cmd==='edit')return editor(t,id)
 const token=epoch,r=get(t,id)
 if(cmd==='delete'){
  if(!confirm('حذف السجل وكل التفاصيل المرتبطة به نهائياً؟'))return
  await db.remove(t,id)
 }else if(cmd==='redeem'){
  if(!confirm('استبدال المكافأة مقابل '+r.points_required+' نقطة؟'))return
  await db.redeem(id)
 }else if(cmd==='toggle'){
  const done=!completed(t,r)
  if(t==='habits'){
   const log=rows.habit_logs.find(l=>l.habit_id===id&&l.log_date===today())
   await db.save('habit_logs',{habit_id:id,log_date:today(),completed:done,completed_count:done?1:0},log?.id)
  }else{
   const payload=t==='tasks'?{status:done?'completed':'pending'}:{completed:done}
   if(['tasks','goal_subtasks'].includes(t))payload.completed_at=done?new Date().toISOString():null
   if(t==='habit_logs')payload.completed_count=done?Math.max(1,r.completed_count):0
   await db.save(t,payload,id)
  }
 }
 if(token===epoch)await load()
}
async function submit(f){
 const v=Object.fromEntries(new FormData(f)),token=epoch
 if(!user){
  if(f.id==='login')unwrap(await sb.auth.signInWithPassword(v))
  if(f.id==='join'){
   const data=unwrap(await sb.auth.signUp({...v,options:{emailRedirectTo:endpoint}}))
   if(!data.session){auth();tell('راجع بريدك لتأكيد الحساب ثم سجّل الدخول.')}
  }
  return
 }
 const uid=user.id
 if(f.id==='unlock'){
  await verify(uid,v.pin)
  if(token===epoch){locked=false;await load()}
  return
 }
 if(locked||!ready)return
 if(f.id==='tabs'){
  const list=Object.keys(sections).filter(k=>!v[k])
  unwrap(await sb.auth.updateUser({data:{ordo_hidden:list}}))
  if(token===epoch){hidden=list;render();tell('تم حفظ الأقسام')}
 }else if(f.id==='pin'){
  if(pinned){
   await verify(uid,v.old)
   if(token!==epoch)return
   await record(uid,null)
  }else{
   if(v.pin!==v.confirm)throw Error('PIN')
   const salt=crypto.getRandomValues(new Uint8Array(16))
   const digest=await hash(v.pin,salt)
   if(token!==epoch)return
   await record(uid,{salt,digest})
  }
  if(token===epoch){pinned=!pinned;render();tell('تم تحديث القفل')}
 }else if(f.id==='edit'){
  const {table:t,id}=f.dataset
  for(const [key,,type] of tables[t].slice(1)){
   if(!v[key])v[key]=null
   else if(type==='currency')v[key]=v[key].toUpperCase()
   else if(type==='month')v[key]+='-01'
   else if(type==='datetime-local')v[key]=new Date(v[key]).toISOString()
  }
  if(t==='habit_logs')v.completed=true
  await db.save(t,v,id)
  if(token===epoch)await load()
 }
}
let busy=false
async function run(fn){
 if(busy)return
 const token=epoch
 busy=true
 try{await fn()}catch(err){if(token===epoch)fail(err)}finally{busy=false}
}
document.addEventListener('submit',ev=>{ev.preventDefault();run(()=>submit(ev.target))})
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-action]')
 if(b)run(()=>click(b.dataset.action))
})
function hide(){if(user&&pinned&&!locked)barrier()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hide()})
window.addEventListener('pagehide',hide)


