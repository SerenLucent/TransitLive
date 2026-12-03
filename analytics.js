// Only deliberate navigation is recorded; polling and initial station defaults are not events.
(()=>{
  const endpoint='https://script.google.com/macros/s/AKfycbywd2G3p28QAjvitir-FBqcOX8up43T_N8LUA--QKCOKC7m7Bheq5TDLPlj6lraKWIOnA/exec';
  const storageKey='transit-live:analytics-id:v1',optOutKey='transit-live:analytics-off';
  let enabled=false,id='',queue=[],timer,last='',lastAt=0;
  const uuid=()=>crypto.randomUUID();
  function source(){
    const declared=new URLSearchParams(location.search).get('source');
    if(['ast','twoplace'].includes(declared))return declared;
    const path=location.pathname.toLowerCase();
    if(path.includes('/twoplace/'))return 'twoplace';
    // Do not store full referring URLs, query strings, or user-agent strings.
    try{const ref=new URL(document.referrer);if(ref.pathname.toLowerCase().includes('/twoplace/'))return 'twoplace';}catch{}
    return /; wv\)|\bWebView\b/i.test(navigator.userAgent)?'app-unknown':'web';
  }
  function off(){try{return localStorage.getItem(optOutKey)==='1'}catch{return true}}
  function flush(){
    clearTimeout(timer);
    if(!enabled||off()||!queue.length)return;
    const events=queue.splice(0,20);
    fetch(endpoint,{method:'POST',mode:'no-cors',credentials:'omit',keepalive:true,headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action:'analytics',browserId:id,source:source(),events})}).catch(()=>{});
  }
  function record(event,line='',station=''){
    if(off())return;
    const key=[event,line,station].join(':');
    if(key===last&&Date.now()-lastAt<2000)return;
    last=key;lastAt=Date.now();
    queue.push({id:uuid(),event,line:String(line),station,time:new Date().toISOString()});
    if(queue.length>20)queue.shift();
    if(queue.length>=20)flush();else{clearTimeout(timer);timer=setTimeout(flush,1500)}
  }
  function notice(){
    const footer=document.querySelector('.site-copyright');if(!footer)return;
    const box=document.createElement('div');box.className='analytics-notice';
    const text=document.createElement('span');text.textContent='익명 이용통계: 방문 시간·브라우저 식별자·선택 호선/역·유입 구분을 90일 보관해요. 실명·GPS는 수집하지 않아요. ';
    const button=document.createElement('button');button.type='button';
    const update=()=>{button.textContent=off()?'통계 수집 켜기':'통계 수집 끄기'};update();
    button.onclick=()=>{try{localStorage.setItem(optOutKey,off()?'0':'1');if(off()){queue=[];localStorage.removeItem(storageKey)}update();if(!off())location.reload()}catch{}};
    box.append(text,button);footer.before(box);
  }
  window.addEventListener('transit-navigation',e=>record(e.detail.event,e.detail.line,e.detail.station));
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
  if(navigator.globalPrivacyControl)return;
  // Old server deployments do not enable tracking. No events leave the browser until setup succeeds.
  const cb='transitLive_analytics_'+Math.random().toString(36).slice(2),script=document.createElement('script');
  const clean=()=>{delete window[cb];script.remove()};
  const timeout=setTimeout(clean,15000);
  window[cb]=data=>{
    clearTimeout(timeout);clean();if(!data.analyticsEnabled)return;
    notice();if(off())return;
    try{id=localStorage.getItem(storageKey)||uuid();localStorage.setItem(storageKey,id)}catch{return}
    enabled=true;
    // One visit per tab session, including ordinary reloads; a new tab creates a new visit.
    try{if(sessionStorage.getItem('transit-live:visit')){if(queue.length)timer=setTimeout(flush,1500);return}sessionStorage.setItem('transit-live:visit','1')}catch{}
    record('visit');
  };
  script.src=endpoint+'?action=health&callback='+cb;document.head.append(script);
})();
