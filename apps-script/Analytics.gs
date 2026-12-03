// Add this as Analytics.gs in the SAME Apps Script project as Code.gs.
// Run setupAnalytics once as the owner, then update the existing web-app deployment.
function setupAnalytics(){
  const props=PropertiesService.getScriptProperties();
  let id=props.getProperty('ANALYTICS_SHEET_ID');
  const book=id?SpreadsheetApp.openById(id):SpreadsheetApp.create('Transit Live · 비공개 이용통계');
  const sheet=book.getSheetByName('이용기록')||book.insertSheet('이용기록');
  if(!sheet.getLastRow())sheet.appendRow(['수신시각(KST)','날짜(KST)','시간대(KST)','익명 브라우저 ID','이벤트','호선','역','접속 경로','이벤트 ID','발생시각(UTC)']);
  sheet.setFrozenRows(1);book.setSpreadsheetTimeZone('Asia/Seoul');
  props.setProperty('ANALYTICS_SHEET_ID',book.getId());
  updateAnalyticsLineNames();
  // No sharing permissions are expanded by this setup.
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='pruneAnalytics'))ScriptApp.newTrigger('pruneAnalytics').timeBased().everyDays(1).create();
  console.log('통계 시트: '+book.getUrl());
  return book.getUrl();
}
function analyticsEnabled_(){return !!PropertiesService.getScriptProperties().getProperty('ANALYTICS_SHEET_ID')}
function doPost(e){
  try{
    if(!analyticsEnabled_())return output_({ok:false,error:'ANALYTICS_NOT_CONFIGURED'},'');
    const raw=e&&e.postData&&e.postData.contents||'';
    if(raw.length>16000)return output_({ok:false,error:'INVALID_EVENT'},'');
    const data=JSON.parse(raw),uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
    if(data.action!=='analytics'||!uuid.test(data.browserId)||!['web','ast','twoplace','app-unknown'].includes(data.source)||!Array.isArray(data.events)||data.events.length>20)throw Error('INVALID_EVENT');
    const now=new Date(),cache=CacheService.getScriptCache();
    const lock=LockService.getScriptLock();if(!lock.tryLock(1500))return output_({ok:false,error:'BUSY'},'');
    try{
      const accepted=[],seen=new Set();
      for(const event of data.events){
        if(!event||!uuid.test(event.id)||!['visit','line','station'].includes(event.event))continue;
        const occurred=new Date(event.time);if(!Number.isFinite(occurred.getTime())||Math.abs(now-occurred)>86400000)continue;
        const line=String(event.line||''),station=String(event.station||'');
        if(event.event!=='visit'&&!LINE_STATIONS[line])continue;
        if(event.event==='station'&&!LINE_STATIONS[line].includes(station))continue;
        if(event.event==='visit'&&(line||station)||event.event==='line'&&station)continue;
        const key='analytics:'+data.browserId+':'+event.id;if(cache.get(key)||seen.has(key))continue;seen.add(key);
        accepted.push({key,row:[now,Utilities.formatDate(now,'Asia/Seoul','yyyy-MM-dd'),Utilities.formatDate(now,'Asia/Seoul','HH'),data.browserId,event.event,LINE_CONFIG[line]?LINE_CONFIG[line].name:'',station,data.source,event.id,occurred.toISOString()]});
      }
      if(accepted.length){
        const sheet=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('ANALYTICS_SHEET_ID')).getSheetByName('이용기록');
        sheet.getRange(sheet.getLastRow()+1,1,accepted.length,10).setValues(accepted.map(x=>x.row));
        for(const item of accepted)cache.put(item.key,'1',21600);
      }
      return output_({ok:true},'');
    }finally{lock.releaseLock()}
  }catch{return output_({ok:false,error:'INVALID_EVENT'},'')}
}
// Run once to convert previously stored numeric line codes. Safe to run again.
function updateAnalyticsLineNames(){
  if(!analyticsEnabled_())return;
  const lock=LockService.getScriptLock();if(!lock.tryLock(5000))throw Error('BUSY');
  try{
    const sheet=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('ANALYTICS_SHEET_ID')).getSheetByName('이용기록');
    const count=sheet.getLastRow()-1;if(count<=0)return;
    const range=sheet.getRange(2,6,count,1),values=range.getValues();
    range.setValues(values.map(row=>[LINE_CONFIG[String(row[0])]?LINE_CONFIG[String(row[0])].name:row[0]]));
  }finally{lock.releaseLock()}
}
function pruneAnalytics(){
  if(!analyticsEnabled_())return;
  const lock=LockService.getScriptLock();if(!lock.tryLock(5000))return;
  try{
    const sheet=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('ANALYTICS_SHEET_ID')).getSheetByName('이용기록');
    const count=sheet.getLastRow()-1;if(count<=0)return;
    const cutoff=Date.now()-90*86400000,rows=sheet.getRange(2,1,count,1).getValues();let remove=0;
    for(const row of rows){if(new Date(row[0]).getTime()>=cutoff)break;remove++}
    if(remove)sheet.deleteRows(2,remove);
  }finally{lock.releaseLock()}
}
