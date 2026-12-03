const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const props={ANALYTICS_SHEET_ID:'private'},cache={},saved=[];
const ctx={Date,JSON,Object,Array,Error,Number,Set,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},Utilities:{formatDate:(_,zone,format)=>{assert.equal(zone,'Asia/Seoul');return format==='HH'?'08':'2026-12-03'}},CacheService:{getScriptCache:()=>({get:k=>cache[k],put:(k,v)=>cache[k]=v})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},SpreadsheetApp:{openById:id=>{assert.equal(id,'private');return{getSheetByName:()=>({getLastRow:()=>1,getRange:(r,c,n,w)=>{assert.equal(w,10);return{setValues:rows=>saved.push(...rows)}}})}}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('apps-script/Code.gs','utf8')+'\n'+fs.readFileSync('apps-script/Analytics.gs','utf8')+'\noutput_=(data)=>data;',ctx);
const batch={action:'analytics',browserId:uuid(1),source:'web',events:[{id:uuid(2),event:'station',line:'63',station:'수색',time:new Date().toISOString()}]};
const post=data=>ctx.doPost({postData:{contents:JSON.stringify(data)}});
assert(post(batch).ok);assert.equal(saved.length,1);assert.equal(saved[0][2],'08');assert.equal(saved[0][6],'수색');
post(batch);assert.equal(saved.length,1,'duplicate batch is not counted twice');
post({...batch,events:[{...batch.events[0],id:uuid(3),station:'=IMPORTXML("bad")'}]});assert.equal(saved.length,1,'only registered stations accepted');
post({...batch,source:'https://private.example/?secret=123'});assert.equal(saved.length,1,'arbitrary referrer never saved');
post({...batch,events:[{...batch.events[0],id:uuid(4),time:'2020-01-01'}]});assert.equal(saved.length,1,'invalid event times rejected');
delete props.ANALYTICS_SHEET_ID;assert.equal(post(batch).error,'ANALYTICS_NOT_CONFIGURED');
// Browser waits for server readiness, does not log automatic defaults, and excludes opt-outs.
function browser(optOut=false){
 const calls=[],events={},local=new Map(optOut?[['transit-live:analytics-off','1']]:[]),session=new Map(),scripts=[];
 const c={window:{addEventListener:(k,v)=>events[k]=v},document:{referrer:'',hidden:false,addEventListener(){},querySelector:()=>null,createElement:()=>({remove(){}}),head:{append:s=>scripts.push(s)}},location:{pathname:'/TransitLive/',search:''},navigator:{userAgent:'test'},crypto:{randomUUID:()=>uuid(10)},URL,URLSearchParams,Date,Math,JSON,localStorage:{getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)},sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v)},setTimeout:()=>1,clearTimeout(){},fetch:(...args)=>{calls.push(args);return Promise.resolve()}};
 vm.createContext(c);vm.runInContext(fs.readFileSync('analytics.js','utf8'),c);
 const ready=new URL(scripts[0].src).searchParams.get('callback');
 assert.equal(calls.length,0);c.window[ready]({analyticsEnabled:true});
 events['transit-navigation']({detail:{event:'station',line:63,station:'수색'}});events.pagehide();
 return calls;
}
const calls=browser();assert.equal(calls.length,1);const body=JSON.parse(calls[0][1].body);assert.deepEqual(body.events.map(r=>r.event),['visit','station']);assert.equal(body.source,'web');assert.equal(browser(true).length,0);
console.log('PASS analytics: readiness, navigation only, opt-out, validation, private sheet, deduplication');
