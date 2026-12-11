// Scheduled synthetic account check. Only public project configuration is used.
const assert=require('node:assert/strict');
require('../web/account-config.js');
const {Client}=require('../web/account-store.js');
class MemoryCache{constructor(){this.values=new Map();}async get(k){return this.values.get(k);}async put(k,v){this.values.set(k,v);}async delete(k){this.values.delete(k);}}
const makeClient=()=>new Client(global.SNUAccountConfig,{fetch:(u,o={})=>fetch(u,{...o,headers:{...o.headers,Origin:'https://pluto030503.github.io'}}),cache:new MemoryCache()});
const run=process.env.GITHUB_RUN_NUMBER;
if(!/^\d+$/.test(run||''))throw new Error('Run this check from the scheduled workflow');
const username='vaweniovaerpo'+run,password=crypto.randomUUID()+crypto.randomUUID();
const empty=year=>({profile:{year:Number(year),name:'',department:'지구과학교육과',graduation:'',newTeps:null},grades:[],audit:{programs:[],semesters:[],confirmations:{},events:{aptitudeTerms:[],firstAidTerms:[],genderEducationTerms:[]},overlapPolicy:'review'},isSampleData:false});
(async()=>{
 const first=makeClient(),second=makeClient();
 try{await first.authenticate(2022,username,password,true,empty);}
 catch(error){if(error.message==='이미 있는 계정입니다'){console.log('Scheduled account already exists for this run; no duplicate created');return;}throw error;}
 const state=empty(2022);assert.equal(await first.save(state),true);
 const restored=await second.authenticate(2022,username,password,false,empty);
 assert.deepEqual(restored,state);await second.logout();await first.logout();
 console.log('PASS: scheduled dummy signup, encrypted write and independent read; server TTL removes this account after one day');
})().catch(error=>{console.error('Scheduled account health check failed:',error.message);process.exitCode=1;});
