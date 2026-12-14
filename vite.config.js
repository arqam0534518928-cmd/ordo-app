import {defineConfig,loadEnv} from 'vite'
export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),'VITE_')
 const key=env.VITE_SUPABASE_ANON_KEY||''
 let valid=/^sb_publishable_[\w-]+$/.test(key)
 try {if(key.split('.').length===3) valid=JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'}catch{}
 if(!valid || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(env.VITE_SUPABASE_URL||'')) throw Error('Set Supabase HTTPS URL and public publishable/anon key in .env.local or Vercel.')
 return {build:{sourcemap:false}}
})
