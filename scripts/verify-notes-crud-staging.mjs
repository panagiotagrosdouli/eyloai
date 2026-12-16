// Opt-in staging-only Notes acceptance. Never use real accounts or data.
import { randomUUID } from 'node:crypto';
import { verifyStagingConfig } from './verify-staging-config.mjs';
import { verifyNotesIsolation } from './notes-crud-isolation-core.mjs';
const env=process.env;
const url=env.EYLO_RLS_SUPABASE_URL, key=env.EYLO_RLS_PUBLISHABLE_KEY;
const accounts=[
  {email:env.EYLO_RLS_TEST_A_EMAIL,password:env.EYLO_RLS_TEST_A_PASSWORD},
  {email:env.EYLO_RLS_TEST_B_EMAIL,password:env.EYLO_RLS_TEST_B_PASSWORD},
];
const target=verifyStagingConfig({...env,VITE_SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:key});
const sessions=[];
async function exchange(path,options){
  return fetch(url+path,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});
}
async function signIn(account){
  const response=await exchange('/auth/v1/token?grant_type=password',{
    method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(account),
  });
  if(!response.ok)throw new Error('Disposable sign-in failed');
  const data=await response.json();
  if(typeof data?.access_token!=='string'||!data.access_token)throw new Error('Missing Auth session');
  const headers={apikey:key,authorization:'Bearer '+data.access_token};
  sessions.push(headers);
  const proof=await exchange('/auth/v1/user',{headers});
  if(!proof.ok)throw new Error('Auth identity could not be verified');
  const user=await proof.json();
  if(!user?.id||user.id!==data.user?.id||user.is_anonymous!==false
      ||typeof user.email!=='string'||user.email.toLowerCase()!==account.email.toLowerCase()){
    throw new Error('Unexpected disposable identity');
  }
  return {userId:user.id,headers};
}
async function request({actor,method,id,body,owner}){
  const params=new URLSearchParams({select:'id,user_id,data,version'});
  if(method!=='POST')params.set('id','eq.'+id);
  if(owner)params.set('user_id','eq.'+owner);
  if(method==='GET')params.set('limit','2');
  const response=await exchange('/rest/v1/notes?'+params,{
    method,headers:{...actor.headers,'Content-Type':'application/json',Prefer:'return=representation'},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),
  });
  let value;
  try{value=await response.json();}catch{value=null;}
  return {status:response.status,rows:Array.isArray(value)?value:null,code:typeof value?.code==='string'?value.code:null};
}
async function main(){
  if(!target.ok||env.EYLO_NOTES_CRUD_ACK!=='DISPOSABLE_STAGING_ACCOUNTS_ONLY'
    ||accounts.some(account=>!account.email?.trim()||!account.password)
    ||accounts[0].email.trim().toLowerCase()===accounts[1].email.trim().toLowerCase()){
    throw new Error('Notes CRUD verification blocked: approved staging and two disposable accounts required.');
  }
  let result,failure=false;
  try{
    const a=await signIn(accounts[0]),b=await signIn(accounts[1]);
    result=await verifyNotesIsolation({a,b,request,ids:Array.from({length:4},()=>randomUUID())});
  }catch{
    failure=true;
    console.error('Notes acceptance failed; inspect authorized staging privately.');
  }finally{
    for(const headers of sessions){
      try{
        const response=await exchange('/auth/v1/logout?scope=local',{method:'POST',headers});
        if(!response.ok)failure=true;
      }catch{failure=true;}
    }
  }
  if(failure)throw new Error('Notes CRUD acceptance or session cleanup failed.');
  console.log(JSON.stringify(result));
}
main().catch(error=>{
  console.error(error instanceof Error&&error.message.startsWith('Notes CRUD verification blocked:')?error.message:'Notes CRUD verification failed.');
  process.exitCode=1;
});
