export function unwrap({data,error}){if(error) throw error;return data}
export function repository(client,user){
 const own=t=>client.from(t)
 return {
 async list(t){
   const rows=[]
   for(;;){
     const page=unwrap(await own(t).select('*').eq('user_id',user)
      .order(t==='reward_redemptions'?'redeemed_at':'created_at',{ascending:false})
      .order('id').range(rows.length,rows.length+499))
     if(page.some(row=>row.user_id!==user))throw Error('ACCOUNT')
     rows.push(...page)
     if(page.length<500)return rows
   }
 },
 async save(t,values,id){
   const {user_id:ignored,id:ignoredId,...safe}=values
   return unwrap(await (id?own(t).update(safe).eq('user_id',user).eq('id',id)
     :own(t).insert({...safe,user_id:user})).select('id').single())
 },
 async remove(t,id){return unwrap(await own(t).delete().eq('user_id',user).eq('id',id).select('id').single())},
 async points(){return unwrap(await client.rpc('get_my_points'))},
 async redeem(id){return unwrap(await client.rpc('ordo_redeem',{p_reward:id}))}
 }
}
export const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const today=()=>{const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}

