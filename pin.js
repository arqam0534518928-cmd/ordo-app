// Per-device screen lock. No account data or plaintext PIN is kept here.
export async function record(uid,value){
 const db=await new Promise((resolve,reject)=>{
   const r=indexedDB.open('ordo-screen',1)
   r.onupgradeneeded=()=>r.result.createObjectStore('locks')
   r.onsuccess=()=>resolve(r.result)
   r.onerror=()=>reject(r.error)
 })
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('locks',value===undefined?'readonly':'readwrite')
  const s=tx.objectStore('locks')
  const req=value===undefined?s.get(uid):value===null?s.delete(uid):s.put(value,uid)
  tx.oncomplete=()=>resolve(req.result)
  tx.onabort=()=>reject(tx.error)
 })}finally{db.close()}
}
export async function hash(pin,salt){
 if(!/^\d{6}$/.test(pin))throw Error('PIN')
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits'])
 return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,256))))
}
export async function verify(uid,pin){
 const r=await record(uid)
 if(!r||r.until>Date.now())throw Error('WAIT')
 if(await hash(pin,r.salt)!==r.digest){
  r.fails=(r.fails||0)+1
  if(r.fails>=5)r.until=Date.now()+60000
  await record(uid,r);throw Error('PIN')
 }
 await record(uid,{salt:r.salt,digest:r.digest})
}

