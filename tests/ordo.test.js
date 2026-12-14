import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {repository,escapeHTML,today,unwrap} from '../db.js'
import {hash} from '../pin.js'
import {sections,tables} from '../sections.js'
test('ownership filters and immutable owner',async()=>{
 const ops=[]
 const q=new Proxy({},{get:(_,k)=>k==='then'?undefined:(...args)=>{ops.push([k,...args]);return k==='range'?{data:[]}:k==='single'?{data:{id:'x'}}:q}})
 const db=repository({from:()=>q},'A')
 for(const t of Object.keys(tables)){
  ops.length=0
  await db.list(t);await db.save(t,{user_id:'B',id:'y',title:'ok'})
  await db.save(t,{user_id:'B',title:'ok'},'x');await db.remove(t,'x')
  assert.deepEqual(ops.find(x=>x[0]==='insert')[1],{title:'ok',user_id:'A'})
  assert.deepEqual(ops.find(x=>x[0]==='update')[1],{title:'ok'})
  assert.equal(ops.filter(x=>x[0]==='eq'&&x[1]==='user_id'&&x[2]==='A').length,3)
 }
})
test('reject foreign response',async()=>{
 const q={select:()=>q,eq:()=>q,order:()=>q,range:()=>({data:[{user_id:'B'}]})}
 await assert.rejects(repository({from:()=>q},'A').list('tasks'),/ACCOUNT/)
})
test('PIN validation and device salts',async()=>{
 await assert.rejects(hash('1234',new Uint8Array(16)))
 assert.notEqual(await hash('123456',new Uint8Array(16)),await hash('123456',new Uint8Array(16).fill(1)))
})
test('mock authentication, forms, tab visibility, account switch and logout',async()=>{
 const source=readFileSync(new URL('../main.js',import.meta.url),'utf8')
 const el=()=>({close(){},showModal(){},addEventListener(){},append(){},innerHTML:''})
 const app=el(),modal=el(),body=el()
 body.classList={toggle(){}};const document={documentElement:{},body,querySelector:s=>s==='#app'?app:s==='#modal'?modal:s==='#notice'?el():null,addEventListener(){}}
 const calls=[]
 const sb={auth:{onAuthStateChange(){},signInWithPassword:v=>{calls.push(v);return {data:{}}},signInWithOAuth:v=>{calls.push(v);return {data:{}}}}}
 const deps={sb,document,window:{addEventListener(){},scrollTo(){}},location:{origin:'https://example.org',hash:'',search:''},sections,tables,unwrap,e:escapeHTML,today,FormData:class{constructor(f){return Object.entries(f.values)}},record:async()=>null,repository:(_,uid)=>({list:async t=>t==='tasks'&&uid!=='empty'?[{id:'x',category:'personal',title:uid+'<img>',status:'pending',created_at:today()}]:[],points:async()=>10})}
 const api=Function(...Object.keys(deps),source.slice(source.indexOf('const app=')).replace(/^const icons=.*$/m,'const icons=()=>{}')+'\nreturn {account,click,submit,editor}')( ...Object.values(deps))
 await api.account(null);assert.match(app.innerHTML,/login/)
 await api.submit({id:'login',values:{email:'a@b.c'}});await api.click('google')
 assert.equal(calls[1].provider,'google')
 await api.account({id:'empty'})
 assert.match(app.innerHTML,/Weekly progress/)
 assert.match(app.innerHTML,/0 \/ 0/)
 assert.doesNotMatch(app.innerHTML,/class="task /)
 await api.click('go:calendar');assert.match(app.innerHTML,/class="split calendar"/)
 await api.click('month:1');assert.ok(app.innerHTML.includes('date:'))
 await api.account({id:'empty',user_metadata:{ordoLang:'ar'}})
 assert.match(app.innerHTML,/التقدم الأسبوعي/)
 await api.click('settings');assert.match(modal.innerHTML,/الإعدادات/)
 await api.account({id:'alice'});assert.match(app.innerHTML,/alice&lt;img&gt;/)
 for(const [key,[,,group]] of Object.entries(sections)){
  await api.click('go:'+key)
  assert.match(app.innerHTML,/nav/)
  for(const [t,fields] of Object.entries(group))if(fields.length>1){
   api.editor(t);assert.ok(modal.innerHTML.includes('data-table="'+t+'"'))
  }
 }
 await api.account({id:'bob',user_metadata:{ordo_hidden:['habits']}})
 assert.doesNotMatch(app.innerHTML,/alice|go:habits/);assert.match(app.innerHTML,/bob/)
 await api.account(null);assert.doesNotMatch(app.innerHTML,/bob/)
})

