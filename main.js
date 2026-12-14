import {createClient} from '@supabase/supabase-js'
import {createIcons,Sun,CalendarDays,CalendarClock,GraduationCap,Flame,VolumeX,Volume2,Globe,Bell,ChevronLeft,ChevronRight,ChevronDown,Sunset,Save,Circle,CircleCheck,Clock,Timer,Moon,ToggleLeft,ToggleRight,Square,SquareCheck,ShieldCheck,Download,WifiOff,Smartphone,ListChecks,Repeat2,Dumbbell,Wallet,BookOpen,Gift,Target,Settings,Plus,Check,Pencil,Trash2,Lock,LogOut,House,RefreshCw,X} from 'lucide'
import {repository,unwrap,escapeHTML as e,today} from './db.js'
import {record,verify,hash} from './pin.js'
import {sections,tables} from './sections.js'

const sb=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY,{
 auth:{flowType:'pkce',storage:sessionStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
})
const app=document.querySelector('#app'),modal=document.querySelector('#modal'),notice=document.querySelector('#notice')
const icons=()=>createIcons({icons:{Sun,CalendarDays,CalendarClock,GraduationCap,Flame,VolumeX,Volume2,Globe,Bell,ChevronLeft,ChevronRight,ChevronDown,Sunset,Save,Circle,CircleCheck,Clock,Timer,Moon,ToggleLeft,ToggleRight,Square,SquareCheck,ShieldCheck,Download,WifiOff,Smartphone,ListChecks,Repeat2,Dumbbell,Wallet,BookOpen,Gift,Target,Settings,Plus,Check,Pencil,Trash2,Lock,LogOut,House,RefreshCw,X}})
const ico=n=>'<i data-lucide="'+n+'"></i>'
const btn=(action,label,icon='',cls='')=>'<button type="button" class="'+cls+'" data-action="'+action+'">'+(icon?ico(icon):'')+label+'</button>'
const brand='<b class="brand" dir="ltr"><img src="/logo.svg" width="44" height="44" alt=""> Ordo</b>'
const endpoint=location.origin+'/'
let user,db,tab='home',rows={},points=0,locked=true,pinned=false,hidden=[],epoch=0,ready=false,timeout
function tell(msg){(modal.open?modal:document.body).append(notice);clearTimeout(timeout);notice.textContent=msg;timeout=setTimeout(()=>notice.textContent='',4800)}
function fail(error){
 tell(({PIN:'الرمز غير صحيح. استخدم ستة أرقام.',WAIT:'انتظر دقيقة قبل المحاولة مجدداً.',LOW_BALANCE:'رصيد النقاط غير كافٍ.',UNAVAILABLE:'المكافأة غير متاحة.',PGRST202:'شغّل ملف rewards.sql أولاً.',23505:'يوجد سجل مماثل بالفعل.',23503:'تحقق من السجلات المرتبطة أولاً.',invalid_credentials:'البريد أو كلمة المرور غير صحيحة.',email_not_confirmed:'أكد بريدك الإلكتروني أولاً.',weak_password:'اختر كلمة مرور أقوى.',over_email_send_rate_limit:'انتظر قبل طلب رسالة أخرى.'})[error.code==='P0001'?error.message:error.code||error.message]||'تعذرت العملية. تحقق من الاتصال والبيانات وحاول مجدداً.')
}
const pinInput=(key,label)=>`<label>${label}<input required type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" name="${key}" autocomplete="off"></label>`
function auth(join=false){document.documentElement.dir='rtl';document.documentElement.lang='ar';document.body.className=''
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
 day=today();expanded.clear();lang=next.user_metadata?.ordoLang==='ar'?'ar':'en';db=repository(sb,next.id)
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
// subscribe below
function subscribe(){sb.auth.onAuthStateChange((event,session)=>{
 const next=session?.user
 if(event==='INITIAL_SESSION'||next?.id!==user?.id||event==='SIGNED_OUT')void account(next)
 else if(next)user=next
})
}
if(location.search.includes('error=')||location.hash.includes('error='))tell('تعذر تسجيل الدخول. حاول مجدداً.')
async function load(){
 if(locked||!user)return
 const token=++epoch
 ready=false;document.body.append(notice);modal.close();modal.innerHTML='';app.innerHTML='<section class="gate">'+brand+'</section>'
 const keys=['home','calendar'].includes(tab)?['tasks','habits','habit_logs','workouts','study_subjects']:[...new Set([...Object.keys(sections[tab]?.[2]||{}),'study_subjects','workouts'])]
 try{
  const [entries,total]=await Promise.all([Promise.all(keys.map(async k=>[k,await db.list(k)])),db.points()])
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
 let name=titleOf(r)||tr(label)
 if(t==='weight_logs')name=r.weight_kg+L(' kg',' كغم')
 if(t==='habit_logs')name=titleOf(get('habits',r.habit_id))
 if(t==='points_history')name=(r.points>0?'+':'')+r.points+L(' points • ',' نقطة • ')+(r.description||'استبدال')
 if(t==='reward_redemptions')name=titleOf(get('rewards',r.reward_id))+' • '+r.points_spent+L(' points',' نقطة')
 const details=fields.map(([k,l,type])=>{
  let v=r[k]
  if(v==null||v===''||v===name||k==='habit_id')return ''
  if(typeof type==='object')v=type[v]||v
  else if(type?.startsWith('@'))v=titleOf(get(type.slice(1),v))
  else if(type==='datetime-local')v=new Date(v).toLocaleString('ar')
  return e(tr(l))+' '+e(typeof type==='object'?tr(v):v)
 }).filter(Boolean).join(' · ')
 const action=a=>a+':'+t+':'+r.id
 return `<div class="row ${done?'done':''}">
 ${typeof done==='boolean'?btn(action('toggle'),'<span class="sr">تبديل الإنجاز</span>',done?'check':'','circle'):''}
 <div class="info"><b>${e(name)}</b><small>${details||e(r.redeemed_at?.slice(0,10)||r.created_at.slice(0,10))}</small>
 ${t==='yearly_goals'?'<progress max="100" value="'+Number(r.progress)+'"></progress>':''}</div>
 <div class="actions">${t==='rewards'?(r.is_active?btn(action('redeem'),L('Redeem','استبدال')):L('Redeemed','تم الاستبدال')):''}
 ${fields.length&&!(t==='rewards'&&!r.is_active)?btn(action('edit'),'<span class="sr">تعديل</span>','pencil','quiet')+btn(action('delete'),'<span class="sr">حذف</span>','trash-2','quiet'):''}</div></div>`
}
function card(t,list=rows[t]){
 const [label,...fields]=tables[t]
 return `<article><header><h2>${e(tr(({tasks:'المهام',habits:'العادات',workouts:'التدريبات',workout_exercises:'التمارين',weight_logs:'تتبّع الوزن',study_subjects:'المواد',study_sessions:'جلسات الدراسة',finances:'الحركات المالية',budgets:'الميزانيات',rewards:'المكافآت',yearly_goals:'الأهداف',goal_subtasks:'الخطوات'})[t]||label))}</h2>
 ${fields.length?btn('add:'+t,L('Add','إضافة'),'plus','primary'):''}</header>
 ${list.length?list.map(r=>row(t,r)).join(''):'<p class="empty">'+L('No entries yet','لا توجد سجلات بعد')+'</p>'}</article>`
}
const translations={"التاريخ":"Date","ملاحظات":"Notes","العنوان":"Title","العملة":"Currency","المبلغ":"Amount","الفئة":"Category","عام":"General","الاسم":"Name","المهام":"Tasks","مهمة":"Task","الوقت":"Time","الأولوية":"Priority","متوسطة":"Medium","عالية":"High","عاجلة":"Urgent","منخفضة":"Low","التفاصيل":"Details","العادات":"Habits","عادة":"Habit","المجموعة":"Group","جسدية":"Physical","ذهنية":"Mind","شخصية":"Personal","وقت العادة":"Habit time","سجل عادة":"Habit log","العادة":"Habit","عدد المرات":"Count","التمارين":"Exercises","تدريب":"Workout","النوع":"Type","الدقائق":"Minutes","السعرات":"Calories","تمرين":"Exercise","التدريب":"Workout","اسم التمرين":"Exercise name","المجموعات":"Sets","التكرارات":"Reps","الوزن (كغم)":"Weight (kg)","قياس الوزن":"Weight entry","المالية":"Finance","حركة مالية":"Transaction","نوع الحركة":"Transaction type","مصروف":"Expense","دخل":"Income","ميزانية":"Budget","الشهر":"Month","الدراسة":"Study","مادة":"Subject","رمز المادة":"Course code","موعد الامتحان":"Exam date","الساعات المستهدفة":"Target hours","جلسة دراسة":"Study session","المادة":"Subject","المكافآت":"Rewards","مكافأة":"Reward","النقاط المطلوبة":"Points required","سجل النقاط":"Points history","سجل الاستبدال":"Redemptions","أهداف السنة":"Yearly goals","هدف":"Goal","السنة":"Year","ترتيب الهدف":"Position","الأول":"First","الثاني":"Second","الثالث":"Third","نسبة التقدم":"Progress (%)","الموعد":"Deadline","خطوة":"Step","الهدف":"Goal","التدريبات":"Workouts","تتبّع الوزن":"Weight tracker","المواد":"Subjects","جلسات الدراسة":"Study sessions","الحركات المالية":"Transactions","الميزانيات":"Budgets","الأهداف":"Goals","الخطوات":"Steps"}
const tr=k=>lang==='en'?translations[k]||k:k
let day=today(),lang='en',expanded=new Set(),timer=null
const L=(en,ar)=>lang==='ar'?ar:en
const dates=d=>new Date(d+'T12:00:00')
function move(d,n){let a=dates(d);a.setDate(a.getDate()+n);return [a.getFullYear(),String(a.getMonth()+1).padStart(2,'0'),String(a.getDate()).padStart(2,'0')].join('-')}
const fmt=(d,opt)=>dates(d).toLocaleDateString(L('en-US','ar-EG'),opt)
const cats={physical:['Physical','جسدية'],mental:['Mind','ذهنية'],personal:['Personal','شخصية']}
const label=k=>L(({tasks:'Tasks',habits:'Habits',workouts:'Workouts',finances:'Finance',study:'Study',rewards:'Rewards',goals:'Yearly goals'})[k],sections[k][0])
const head=(icon,name,side='')=>'<header><h2>'+ico(icon)+name+'</h2>'+side+'</header>'
const addTask=()=>hidden.includes('tasks')?'':btn('add:tasks',L('Add task','إضافة مهمة'),'plus','primary')
const tasksFor=d=>hidden.includes('tasks')?[]:rows.tasks.filter(x=>!x.is_archived&&(x.due_date||today())===d)
const habitsFor=d=>hidden.includes('habits')?[]:rows.habits.filter(x=>x.is_active&&x.start_date<=d&&(!x.scheduled_days||x.scheduled_days.includes(dates(d).getDay()||7)))
const workoutsFor=d=>hidden.includes('workouts')?[]:rows.workouts.filter(x=>x.workout_date===d)
function stats(d){
 const list=[...tasksFor(d).map(x=>x.status==='completed'),...workoutsFor(d).map(x=>x.completed),...habitsFor(d).map(x=>rows.habit_logs.some(y=>y.log_date===d&&y.habit_id===x.id&&y.completed))]
 const done=list.filter(Boolean).length
 return {done,n:list.length,p:list.length?Math.round(done*100/list.length):0}
}
function days(month){
 const first=month?day.slice(0,8)+'01':today(),offset=(dates(first).getDay()+1)%7,start=move(first,-offset)
 const end=dates(first);end.setMonth(end.getMonth()+1,0)
 return Array.from({length:month?Math.ceil((offset+end.getDate())/7)*7:7},(_,i)=>{
 const d=move(start,i),{p,n}=stats(d),other=month&&d.slice(0,7)!==first.slice(0,7)
 return btn('date:'+d,(month?'':'<span>'+fmt(d,{weekday:'short'})+'</span>')+'<b>'+dates(d).getDate()+'</b>'+(month&&workoutsFor(d).length?ico('dumbbell'):'')+'<strong>'+(n?p+'%':'—')+'</strong>'+(month?'':'<progress max="100" value="'+p+'"></progress>'),'', 'date '+(other?'other ':d<today()&&n?(p<40?'low ':p<80?'mid ':'high '):'')+(d===(month?day:today())?'selected':''))
 }).join('')
}
function habitBox(){
 const list=habitsFor(today()),count=a=>a.filter(r=>completed('habits',r)).length
 return '<article>'+head('',L('Daily habits','العادات اليومية'),'<small>'+count(list)+L(' of ',' من ')+list.length+'</small>')+'<div class="groups">'+Object.entries(cats).map(([k,n])=>{
 const a=list.filter(r=>r.category===k)
 return '<details class="'+k+'" '+(expanded.has(k)?'open':'')+'><summary><i></i>'+L(...n)+'<b dir="ltr">'+count(a)+'/'+a.length+'</b>'+ico('chevron-down')+'</summary>'+a.map(r=>row('habits',r)).join('')+btn('habit:'+k,L('Add habit','إضافة عادة'),'plus','wide')+'</details>'
 }).join('')+'</div></article>'
}
function agenda(d,month=false){
 const list=tasksFor(d),w=workoutsFor(d),s=stats(d)
 return '<article class="agenda">'+head('list-checks',month?fmt(d,{weekday:'long',month:'long',day:'numeric'}):L('Today’s tasks','مهام اليوم')+' <em>'+list.length+'</em>',month?s.p+'%':'<small>'+list.filter(x=>x.status==='completed').length+L(' of ',' من ')+list.length+L(' done',' مكتملة')+'</small>')+(month?'<progress max="100" value="'+s.p+'"></progress>':'')+
 [...w,...list].map(x=>{
 const sport='workout_date' in x,t=sport?'workouts':'tasks',done=completed(t,x),id=':'+t+':'+x.id,time=x.due_time||x.start_time
 return '<section class="task '+(sport?'sport ':'')+(done?'done':'')+'"><header>'+btn('toggle'+id,'',done?'circle-check':sport?'dumbbell':'circle','quiet')+'<b dir="auto">'+e(x.title)+'</b></header><div class="line"><span class="tag '+(sport?'physical':x.category==='mental'?'mental':'personal')+'">'+e(sport?x.workout_type:x.category)+'</span>'+(!done?btn('skip'+id,L('Skip today','تأجيل يوم')):'')+'</div><footer>'+ico('clock')+e(time?.slice(0,5)||'—')+'<div></div>'+btn('delete'+id,'','x','remove')+btn('timer'+id,'','timer','quiet')+btn('edit'+id,'','pencil','quiet')+'</footer></section>'
 }).join('')+(hidden.includes('tasks')?'':btn('add:tasks',L('Add task','إضافة مهمة'),'plus','dash'))+'</article>'
}
function upcoming(exam){
 const items=(exam?rows.study_subjects.filter(x=>x.exam_date&&+new Date(x.exam_date)>=Date.now()).map(x=>({...x,date:new Date(x.exam_date)})):rows.workouts.filter(x=>!x.completed&&x.workout_date>=today()).map(x=>({...x,date:new Date(x.workout_date+'T'+(x.start_time||'00:00'))}))).sort((a,b)=>a.date-b.date)
 return '<article class="'+(exam?'exams':'upcoming')+'">'+head(exam?'calendar-clock':'dumbbell',exam?L('Upcoming exams','الامتحانات القادمة'):L('Upcoming workouts','التمارين القادمة'),exam?'':btn('go:workouts',L('View all','عرض الكل'),'','link'))+
 (items.slice(0,exam?5:4).map(x=>{
 const days=Math.round((new Date(x.date).setHours(0,0,0,0)-dates(today()).setHours(0,0,0,0))/86400000)
 return btn('edit:'+(exam?'study_subjects':'workouts')+':'+x.id,'<b dir="auto">'+e(x.name||x.title)+'</b><small>'+(exam?(days?days+L(days===1?' day left':' days left',' يوم متبقٍ'):L('Today','اليوم')):fmt(x.workout_date,{weekday:'short',month:'short',day:'numeric'})+' '+e(x.start_time?.slice(0,5)))+'</small>',exam?'':'dumbbell','event')
 }).join('')||btn('add:'+(exam?'study_subjects':'workouts'),exam?L('Add exam','إضافة امتحان'):L('Add workout','إضافة تدريب'),'plus','dash'))+'</article>'
}
function dashboard(){
 const s=stats(today()),meta=user.user_metadata||{}
 return '<div class="dashboard"><div class="stack"><article class="weekly">'+head('calendar-days',L('Weekly progress','التقدم الأسبوعي'),'<b>'+L('Today','اليوم')+' · <bdi>'+s.done+' / '+s.n+'</bdi></b>')+'<div class="seven">'+days(false)+'</div></article>'+
 (hidden.includes('habits')?'':habitBox())+'<div class="split">'+(hidden.includes('tasks')?'':agenda(today()))+(hidden.includes('workouts')?'':upcoming(false))+'</div>'+
 (hidden.includes('tasks')?'':'<article>'+head('sunset',L('Evening check-in','المراجعة المسائية'))+'<form id="evening"><label>'+L('Best achievement today','أفضل إنجاز اليوم')+'<input maxlength="180" name="win" placeholder="'+L('What went well?','ما الذي سار جيدًا؟')+'" value="'+e(meta.winDay===today()?meta.win:'')+'"></label><label>'+L('Top priority for tomorrow','أولوية الغد')+'<input name="next" placeholder="'+L('Adds a task for tomorrow','إضافة مهمة للغد')+'"></label><button>'+ico('save')+L('Save','حفظ')+'</button></form></article>')+'</div>'+(hidden.includes('study')?'':upcoming(true))+'</div>'
}
function calendar(){
 return '<div class="split calendar"><article><header>'+btn('month:-1','','chevron-left')+'<h2>'+fmt(day,{month:'long',year:'numeric'})+'</h2>'+btn('month:1','','chevron-right')+btn('date:'+today(),L('Today','اليوم'),'','link')+'</header><div class="seven">'+Array.from({length:7},(_,i)=>'<span>'+fmt(move(day,i-(dates(day).getDay()+1)%7),{weekday:'short'})+'</span>').join('')+days(true)+'</div></article>'+agenda(day,true)+'</div>'
}
function render(){
 const nav={home:[L('Today','اليوم'),'sun'],calendar:[L('Calendar','التقويم'),'calendar-days'],...Object.fromEntries(['workouts','finances','study','rewards'].filter(k=>!hidden.includes(k)).map(k=>[k,[label(k),k==='study'?'graduation-cap':sections[k][1]]]))}
 const home=tab==='home',cal=tab==='calendar',meta=user.user_metadata||{}
 document.documentElement.lang=lang;document.documentElement.dir=L('ltr','rtl')
 document.body.classList.toggle('animate',!!meta.motion)
 document.body.classList.toggle('dim',!!meta.night&&(new Date().getHours()>=21||new Date().getHours()<6))
 const bar='<div class="bar"><div class="inner">'+brand+'<nav>'+Object.entries(nav).map(([k,[l,i]])=>btn('go:'+k,l,i,k===tab?'active':'')).join('')+'</nav><div class="tools">'+btn('points',e(points),'flame','points')+btn('sound','',meta.mute?'volume-x':'volume-2')+btn('language',L('English','العربية'),'globe','lang')+btn('bell','','bell')+btn('settings','','settings')+'</div></div></div>'
 let summary=''
 if(tab==='finances'){
 const sums=new Map()
 for(const r of rows.finances)sums.set(r.currency,(sums.get(r.currency)||0)+(r.transaction_type==='expense'?-1:1)*Math.round(Number(r.amount)*100))
 summary=[...sums].map(([c,v])=>'<h2 dir="ltr">'+(v/100).toFixed(2)+' '+e(c)+'</h2>').join('')
 }
 app.innerHTML=bar+'<div class="page '+(home?'':'narrow')+'"><header class="title"><h1>'+(home?L('What are your plans today, Boss?','ما خططك اليوم يا بوس؟'):nav[tab]?.[0]||label(tab))+'</h1>'+(home?'<span>'+ico('calendar-days')+fmt(today(),{dateStyle:'full'})+'</span>':'')+(home||cal?addTask():summary)+'</header>'+(home?dashboard():cal?calendar():'<div class="cards">'+Object.keys(sections[tab][2]).map(t=>card(t)).join('')+'</div>')+'</div>'
 icons()
 document.querySelector('nav .active')?.scrollIntoView({inline:'nearest',block:'nearest'})
}
function popup(title,body){modal.scrollTop=0;
 modal.innerHTML='<header><h2>'+title+'</h2>'+btn('close','','x')+'</header>'+body
 icons();modal.showModal()
}
function calendarFile(){
 const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z')
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ordo//Planner//EN']
 for(const r of rows.workouts){
 if(r.completed||r.workout_date<today())continue
 const d=new Date(r.workout_date+'T'+(r.start_time||'00:00'))
 lines.push('BEGIN:VEVENT','UID:'+r.id+'@ordo','DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(d),'SUMMARY:'+r.title.replace(/[\r\n]/g,' ').replace(/[\\;,]/g,c=>'\\'+c))
 if(r.duration_minutes)lines.push('DTEND:'+stamp(new Date(+d+r.duration_minutes*60000)))
 if(r.start_time)lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Ordo','TRIGGER:-PT'+lead()+'M','END:VALARM')
 lines.push('END:VEVENT')
 }
 if(lines.length===3)return tell(L('No upcoming workouts','لا توجد تدريبات قادمة'))
 lines.push('END:VCALENDAR')
 const a=document.createElement('a');a.download='Ordo.ics';a.href=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function lead(){return [5,15,30,60].includes(user.user_metadata?.lead)?user.user_metadata.lead:30}
function reminders(){
 return '<section>'+head('clock',L('Default reminder','التذكير الافتراضي'))+'<form id="lead"><select name="minutes">'+[5,15,30,60].map(v=>'<option value="'+v+'" '+(lead()===v?'selected':'')+'>'+v+L(' min before',' دقيقة قبل الموعد')+'</option>').join('')+'</select><button>'+L('Save','حفظ')+'</button></form><p>'+L('Export upcoming workouts with calendar reminders. Changes need a new export.','صدّر مواعيد التمارين مع التذكيرات. أعد التصدير بعد التعديل.')+'</p>'+btn('ics',L('Download calendar','تنزيل التقويم'),'calendar-days')+'</section>'
}


function preferences(){
 const m=user.user_metadata||{}
 popup(L('Settings','الإعدادات'),'<section>'+btn('motion',L('Animated Background','خلفية متحركة'),m.motion?'toggle-right':'toggle-left','wide')+'</section><section>'+head('moon',L('Night comfort','راحة ليلية'))+btn('night',L('Dim colors from 9 PM to 6 AM','تعتيم الألوان من التاسعة مساءً للسادسة صباحًا'),m.night?'square-check':'square','quiet')+'</section><section>'+head('shield-check',L('App lock','قفل التطبيق')+' · '+(pinned?L('On','مفعّل'):L('Off','معطّل'))+'<p></p>')+'<p>'+L('Optional six-digit PIN on this device.','رمز اختياري من ستة أرقام على هذا الجهاز.')+'</p>'+btn('pinform',pinned?L('Disable lock','إلغاء القفل'):L('Enable lock','تفعيل القفل'))+(pinned?btn('lock',L('Lock now','قفل الآن')):'')+'</section><section>'+head('download',L('Backup','نسخة احتياطية'))+'<p>'+L('Private records without your PIN.','بياناتك الخاصة بدون رمز القفل.')+'</p>'+btn('export',L('Export JSON','تصدير JSON'),'download')+'</section><section>'+head('wifi-off',L('Offline access','الاتصال'))+'<p>'+L('An internet connection is required to save changes.','يتطلب حفظ التعديلات اتصالًا بالإنترنت.')+'</p></section><section>'+head('smartphone',L('Device notifications','إشعارات الجهاز'))+btn('notify',L('Send test','إرسال تجربة'),'bell')+'</section>'+reminders()+'<section>'+head('settings',L('Visible sections','الأقسام الظاهرة'))+'<form id="tabs">'+Object.keys(sections).map(k=>'<label class="switch">'+label(k)+'<input type="checkbox" name="'+k+'" '+(hidden.includes(k)?'':'checked')+'></label>').join('')+'<button>'+L('Save','حفظ')+'</button></form></section><section>'+visible().map(k=>btn('go:'+k,label(k))).join('')+'</section><section>'+head('lock',L('Privacy and storage','الخصوصية والتخزين'))+'<p>'+e(user.email)+'</p>'+btn('logout',L('Sign out','خروج'),'log-out')+'</section>')
}
async function prefs(data){
 const token=epoch,result=unwrap(await sb.auth.updateUser({data}))
 if(token!==epoch)return
 user=result.user;lang=user.user_metadata.ordoLang==='ar'?'ar':'en';render()
}


function field([key,label,type='text',optional,initial],r){
 let value=r?.[key]??(initial==='today'?today():initial==='month'?today().slice(0,7):initial??'')
 const attrs='name="'+key+'" '+(optional?'':'required')
 let input
 if(typeof type==='object'||type.startsWith('@')){
  const options=typeof type==='object'?Object.entries(type):rows[type.slice(1)].map(x=>[x.id,titleOf(x)])
  input='<select '+attrs+'>'+(options.length?options.map(([k,v])=>'<option value="'+e(k)+'" '+(String(value)===k?'selected':'')+'>'+e(typeof type==='object'?tr(v):v)+'</option>').join(''):'<option value="">أضف السجل الأساسي أولاً</option>')+'</select>'
 }else if(type==='textarea')input='<textarea '+attrs+'>'+e(value)+'</textarea>'
 else{
  if(!r&&key==='category'&&type==='text')value=tr(value)
  if(type==='month')value=value.slice(0,7)
  if(type==='datetime-local'&&value){const d=new Date(value);value=new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
  const pattern={positive:'number" min="1',int:'number" min="0',money:'number" step="0.01" min="0.01',decimal:'number" min="0" step="0.01',percent:'number" min="0" max="100" step="0.01',currency:'text" pattern="[a-zA-Z]{3}'}[type]||type
  input='<input '+attrs+' type="'+pattern+'" value="'+e(value)+'">'
 }
 return '<label>'+tr(label)+input+'</label>'
}
function editor(t,id){
 const [label,...fields]=tables[t],r=get(t,id)
 modal.innerHTML=`<header><h2>${id?L('Edit','تعديل'):L('Add','إضافة')} • ${tr(label)}</h2>${btn('close',L('Close','إغلاق'),'x','quiet')}</header><form id="edit" data-table="${t}" data-id="${id||''}">${fields.map(f=>field(f,r)).join('')}<button class="primary">${L("Save","حفظ")}</button></form>`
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
 if(cmd==='settings')return preferences()
 if(cmd==='points')return hidden.includes('rewards')?tell(String(points)):click('go:rewards')
 if(cmd==='language')return prefs({ordoLang:L('ar','en')})
 if(cmd==='sound'||cmd==='night'||cmd==='motion'){
 const key=cmd==='sound'?'mute':cmd
 await prefs({[key]:!user.user_metadata?.[key]})
 if(modal.open)preferences()
 return
 }
 if(cmd==='bell')return popup(L('Upcoming','القادم'),(hidden.includes('study')?'':upcoming(true))+(hidden.includes('workouts')?'':upcoming(false)))
 if(cmd==='notify'){
 if(!('Notification' in window)||await Notification.requestPermission()!=='granted')return tell(L('Notifications unavailable','الإشعارات غير متاحة'))
 new Notification('Ordo');return
 }
 if(cmd==='pinform')return popup('PIN','<form id="pin">'+(pinned?pinInput('old','PIN'):pinInput('pin','PIN')+pinInput('confirm',L('Confirm PIN','تأكيد الرمز')))+'<button>'+L('Save','حفظ')+'</button></form>')
 if(cmd==='ics')return calendarFile()
 if(cmd==='export'){
 const token=epoch,data={}
 for(const k of Object.keys(tables)){data[k]=await db.list(k);if(token!==epoch)return}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.download='Ordo-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);return
 }
 if(cmd==='date'||cmd==='month'){
 day=cmd==='date'?t:move(day.slice(0,8)+'01',Number(t)>0?32:-1)
 if(cmd==='month')day=day.slice(0,8)+'01'
 tab='calendar';render();return
 }
 if(cmd==='habit'){editor('habits');modal.querySelector('select').value=t;return}
 if(cmd==='skip'){await db.save(t,{[t==='tasks'?'due_date':'workout_date']:move(tab==='home'?today():day,1)},id);return load()}
 if(cmd==='timer'){
 clearInterval(timer);const start=Date.now()
 popup(e(get(t,id).title),'<h1 id="clock">00:00</h1>')
 timer=setInterval(()=>{const el=modal.querySelector('#clock');if(!el||!modal.open)return clearInterval(timer);el.textContent=new Date(Date.now()-start).toISOString().slice(11,19)},500);return
 }

 if(cmd==='go'){modal.close();tab=t;day=today();window.scrollTo(0,0);return load()}
 if(cmd==='lock')return barrier()
 if(cmd==='close'){notice.textContent='';return modal.close()}
 if(cmd==='add'||cmd==='edit'){editor(t,id);if(!id&&tab==='calendar'&&t==='tasks')modal.querySelector('[name=due_date]').value=day;return}
 const token=epoch,r=get(t,id)
 if(cmd==='delete'){
  if(!confirm(L('Permanently delete this record and its related details?','حذف السجل وكل التفاصيل المرتبطة به نهائياً؟')))return
  await db.remove(t,id)
 }else if(cmd==='redeem'){
  if(!confirm(L('Redeem for '+r.points_required+' points?','استبدال المكافأة مقابل '+r.points_required+' نقطة؟')))return
  await db.redeem(id)
 }else if(cmd==='toggle'){if(!user.user_metadata?.mute&&window.AudioContext){try{const c=new AudioContext(),o=c.createOscillator(),g=c.createGain();g.gain.value=.035;o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+.09);o.onended=()=>c.close()}catch{}}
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
 if(f.id==='lead'){await prefs({lead:Number(v.minutes)});modal.close();return}
 if(f.id==='evening'){
 if(v.next.trim())await db.save('tasks',{title:v.next.trim(),due_date:move(today(),1),priority:'high'})
 if(token===epoch)await prefs({win:v.win,winDay:today()})
 return
 }
 if(f.id==='tabs'){
  const list=Object.keys(sections).filter(k=>!v[k])
  unwrap(await sb.auth.updateUser({data:{ordo_hidden:list}}))
  if(token===epoch){hidden=list;modal.close();tab='home';day=today();await load();tell('تم حفظ الأقسام')}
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
  if(token===epoch){pinned=!pinned;modal.close();render();tell('تم تحديث القفل')}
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



document.addEventListener('toggle',ev=>{if(ev.target.tagName==='DETAILS'&&ev.target.isConnected){const k=ev.target.className;if(ev.target.open)expanded.add(k);else expanded.delete(k)}},true)
subscribe()
