'use strict';
const $=s=>document.querySelector(s);
const W=['일','월','화','수','목','금','토'];
const PRI={1:'높음',2:'보통',3:'낮음'};
const REP={none:'반복 안 함',daily:'매일',weekdays:'평일마다',weekly:'매주',monthly:'매월'};
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(d,n)=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()+n);return x};
const today=()=>iso(new Date());
const fmt=s=>{const d=parse(s);return `${d.getMonth()+1}/${d.getDate()}(${W[d.getDay()]})`};
const fmtFull=s=>{const d=parse(s);return `${d.getFullYear()}.${pad(d.getMonth()+1)}.${pad(d.getDate())}(${W[d.getDay()]})`};
const mondayOf=d=>addDays(d,-((d.getDay()+6)%7));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const now=new Date();
const st={view:'today',weekStart:mondayOf(now),month:new Date(now.getFullYear(),now.getMonth(),1),selDay:today(),
  cat:'',status:'open',q:'',f:{pri:'',from:'',to:'',sort:'due'},sel:new Set(),selMode:false,hl:'',hFrom:null,hTo:null,preset:'thisweek',editId:null,unsaved:{}};
const cache=new Map();

const api=(method,url,body)=>backend.request(method,url,body);
const get=(url,p={})=>api('GET',url+'?'+new URLSearchParams(p));
const keep=l=>{l.forEach(t=>cache.set(t.id,t));return l};
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('on');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('on'),1800)}

/* ---------- 공통 렌더링 ---------- */
const dayDiff=s=>Math.round((parse(s)-parse(today()))/864e5);
function dday(s){
  const n=dayDiff(s);
  return n<0?{c:'late',t:`${-n}일 지남`}:n===0?{c:'now',t:'오늘'}:{c:n<=3?'soon':'',t:`D-${n}`};
}
const rx=k=>new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');
function hl(s){const e=esc(s);if(!st.hl)return e;return e.replace(rx(esc(st.hl)),m=>`<mark>${m}</mark>`)}
function memoSnip(m){ // 검색어가 메모에 있으면 그 부분을 보여 줌
  m=m.replace(/\s+/g,' ');if(!st.hl)return esc(m.slice(0,90));
  const i=m.toLowerCase().indexOf(st.hl.toLowerCase());if(i<0)return esc(m.slice(0,90));
  const a=Math.max(0,i-30);return (a?'…':'')+hl(m.slice(a,a+90))+(a+90<m.length?'…':'');
}
function taskRow(t,compact){
  const m=[],od=!t.done&&t.due_date&&t.due_date<today();
  if(t.due_time) m.push(`<span class="b">${t.due_time}</span>`);
  if(compact&&t.category) m.push(`<span class="b">${hl(t.category)}</span>`);
  if(t.repeat!=='none') m.push(`<span class="b">↻ ${REP[t.repeat]}</span>`);
  if(t.memo&&!compact) m.push(`<span class="memo">${memoSnip(t.memo)}</span>`);
  let dd='';
  if(!compact){
    const x=t.done?{c:'ok',t:'완료'}:t.due_date?dday(t.due_date):{c:'',t:'기한 없음'};
    const d=t.done?(t.done_at||'').slice(0,10):t.due_date;
    dd=`<div class="dd ${x.c}"><b>${x.t}</b>${d?`<span>${fmt(d)}</span>`:''}</div>`;
  }
  const side=compact?'':`<div class="side">${t.category?`<span class="cat">${hl(t.category)}</span>`:''}${t.priority===1?'<span class="pri1">높음</span>':t.priority===3?'<span class="pri3">낮음</span>':''}
    ${!t.done&&t.due_date?`<button class="mv" data-mv="${od?0:1}" title="예정일 옮기기">${od?'오늘로':'하루 미루기'}</button>`:''}</div>`;
  const pick=st.selMode&&st.view==='all'&&!compact?`<input type="checkbox" class="pick" ${st.sel.has(t.id)?'checked':''} aria-label="선택: ${esc(t.title)}">`:'';
  return `<div class="task p${t.priority} ${t.done?'done':''} ${od?'od':''} ${compact?'compact':''} ${st.sel.has(t.id)&&pick?'picked':''}" data-id="${t.id}">
    ${pick||`<input type="checkbox" class="chk" ${t.done?'checked':''} aria-label="완료 처리: ${esc(t.title)}">`}${dd}
    <div class="tt" role="button" tabindex="0"><div class="title">${hl(t.title)}</div>${m.length?`<div class="meta">${m.join('')}</div>`:''}</div>${side}</div>`;
}
const section=(title,list,cls='')=>`<div class="sec"><h3 class="${cls}">${title}</h3>${list.length?`<div class="sheet">${list.map(t=>taskRow(t)).join('')}</div>`:'<div class="empty">해당 업무가 없습니다.</div>'}</div>`;
function setHead(title,sub,nav){
  $('#hTitle').textContent=title;$('#hSub').textContent=sub||'';
  $('#hNav').style.display=nav?'flex':'none';
}

async function refreshSide(){
  const s=await get('/api/summary');
  $('#sideDate').textContent=fmtFull(s.today_date);
  $('#cToday').textContent=s.today+(s.overdue?` (지연 ${s.overdue})`:'');
  $('#cToday').classList.toggle('red',s.overdue>0);
  $('#cWeek').textContent=s.week;$('#cAll').textContent=s.all_open;
  $('#catNav').innerHTML=s.categories.length?s.categories.map(c=>`<button data-cat="${esc(c.name)}" class="${st.view==='all'&&st.cat===c.name?'on':''}">${esc(c.name)} <span class="cnt">${c.open}</span></button>`).join('')
    :'<div class="info" style="padding:0 10px">업무에 분류를 넣으면 여기에 표시됩니다.</div>';
  st.cats=s.categories.map(c=>c.name);
  $('#bellN').textContent=s.soon??0;$('#bell').classList.toggle('has',s.soon>0);
  const od=$('#tDot');od.textContent=s.overdue;od.style.display=s.overdue?'':'none';
  document.querySelectorAll('#tabbar button').forEach(b=>b.classList.toggle('on',b.dataset.view===st.view));
  $('#catList').innerHTML=s.categories.map(c=>`<option value="${esc(c.name)}">`).join('');
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.view===st.view&&!(st.view==='all'&&st.cat)));
}

async function render(){
  await flushDraft();st.hl='';
  const noQuick=['history','weekly','users','ai'].includes(st.view);
  $('#quick').style.display=noQuick?'none':'flex';
  if(!noQuick) $('#qDate').value=defaultDate();
  try{
    await refreshSide();
    await ({today:vToday,week:vWeek,month:vMonth,all:vAll,history:vHistory,weekly:vWeekly,users:vUsers,ai:vAi})[st.view]();
  }catch(e){ $('#content').innerHTML=`<div class="empty">${esc(e.message)}</div>` }
}
function defaultDate(){
  const t=today();
  if(st.view==='today') return t;
  if(st.view==='week'){const e=iso(addDays(st.weekStart,6));return (t>=iso(st.weekStart)&&t<=e)?t:iso(st.weekStart)}
  if(st.view==='month') return st.selDay;
  return '';
}

/* ---------- 오늘 ---------- */
async function vToday(){
  const t=today();
  setHead('오늘',fmtFull(t));
  const [o,list,s,memo,c]=await Promise.all([get('/api/tasks',{overdue:1}),get('/api/tasks',{from:t,to:t}),get('/api/tasks',{done:0,from:iso(addDays(new Date(),1)),to:iso(addDays(new Date(),3))}),get('/api/tasks',{done:0,category:MEMO}),get('/api/tasks',{created_from:t,created_to:t})]);
  keep(o);keep(list);keep(s);keep(memo);keep(c);
  // 오늘 등록한 업무(메모 분류 제외)는 맨 위에 한 번만 보여 주고, 아래 목록에서는 뺍니다
  const notMemo=x=>x.category!==MEMO,added=c.filter(notMemo),ids=new Set(added.map(x=>x.id)),rest=x=>notMemo(x)&&!ids.has(x.id);
  const over=o.filter(rest),soon=s.filter(rest),done=list.filter(x=>x.done&&rest(x));
  let h='';
  if(added.length) h+=section(`오늘 등록한 업무 (${added.length})`,added);
  if(over.length) h+=section(`지연된 업무 (${over.length})`,over,'red');
  h+=`<div class="sec"><h3>메모 (${memo.length})</h3>${memo.length?`<div class="sheet">${memo.map(memoRow).join('')}</div>`
    :`<div class="empty">처리할 메모가 없습니다. 업무를 추가할 때 분류에 "${MEMO}"를 넣으면 여기에 모입니다.</div>`}</div>`;
  if(soon.length) h+=section(`3일 안에 예정된 업무 (${soon.length})`,soon);
  if(done.length) h+=section(`오늘 완료 (${done.length})`,done);
  $('#content').innerHTML=h;
}

/* 메모: 체크하면 처리 완료로 바뀌고 목록에서 사라집니다 */
const MEMO='메모';
function memoRow(t){
  const m=[];
  if(t.due_date) m.push(`<span class="b">${fmt(t.due_date)}${t.due_time?' '+t.due_time:''}</span>`);
  if(t.memo) m.push(`<span class="memo">${esc(t.memo.replace(/\s+/g,' ').slice(0,90))}</span>`);
  m.push(`<span class="b">등록 ${(t.created_at||'').slice(5,10).replace('-','/')}</span>`);
  return `<div class="task memo-row" data-id="${t.id}">
    <label class="mchk"><input type="checkbox" class="chk" aria-label="처리 완료: ${esc(t.title)}"><span>처리</span></label>
    <div class="tt" role="button" tabindex="0"><div class="title">${esc(t.title)}</div><div class="meta">${m.join('')}</div></div></div>`;
}

/* ---------- 주간 ---------- */
async function vWeek(){
  const s=st.weekStart,e=addDays(s,6);
  setHead('주간',`${fmtFull(iso(s))} ~ ${fmtFull(iso(e))}`,true);
  const list=keep(await get('/api/tasks',{from:iso(s),to:iso(e)}));
  let h='<div class="week">';
  for(let i=0;i<7;i++){
    const d=iso(addDays(s,i)),items=list.filter(x=>x.due_date===d);
    h+=`<div class="wcol ${d===today()?'today':''}"><div class="wh">${fmt(d)}<span>${items.filter(x=>!x.done).length}건</span></div>
      ${items.map(x=>taskRow(x,true)).join('')}<button class="addday" data-date="${d}">+ 추가</button></div>`;
  }
  $('#content').innerHTML=h+'</div>';
}

/* ---------- 월간 ---------- */
async function vMonth(){
  const m=st.month,mo=m.getMonth();
  setHead('월간',`${m.getFullYear()}년 ${mo+1}월`,true);
  const gs=addDays(m,-m.getDay()),ge=addDays(gs,41); // 일요일부터 시작
  const list=keep(await get('/api/tasks',{from:iso(gs),to:iso(ge)}));
  let h='<div class="month"><div class="mh">'+W.map((x,i)=>`<div class="${i===0?'sun':i===6?'sat':''}">${x}</div>`).join('')+'</div><div class="mg">';
  for(let i=0;i<42;i++){
    const dd=addDays(gs,i),d=iso(dd),items=list.filter(x=>x.due_date===d);
    const cls=[dd.getMonth()!==mo?'other':'',d===today()?'today':'',d===st.selDay?'sel':'',dd.getDay()===0?'sun':'',dd.getDay()===6?'sat':''].join(' ');
    h+=`<div class="mc ${cls}" data-day="${d}"><div class="dn">${dd.getDate()}</div>
      ${items.slice(0,3).map(x=>`<div class="mi p${x.priority} ${x.done?'done':''}">${esc(x.title)}</div>`).join('')}
      ${items.length>3?`<div class="more">+${items.length-3}건</div>`:''}</div>`;
  }
  h+='</div></div>';
  const sel=list.filter(x=>x.due_date===st.selDay);
  h+=section(`${fmtFull(st.selDay)} 업무 (${sel.length}건)`,sel);
  $('#content').innerHTML=h;
}

/* ---------- 전체 / 검색 ---------- */
const SORTS=[['due','예정일순'],['created','최근 등록순'],['pri','우선순위순'],['done','최근 완료순']];
async function vAll(){
  const F=st.f;
  setHead(st.cat?`분류: ${st.cat}`:'전체 할 일 / 검색','');
  const p={};
  if(st.status==='open')p.done=0; if(st.status==='done')p.done=1; if(st.status==='late')p.overdue=1;
  if(st.cat)p.category=st.cat; if(st.q)p.q=st.q; if(F.from)p.from=F.from; if(F.to)p.to=F.to;
  let list=keep(await get('/api/tasks',p));
  if(F.pri)list=list.filter(x=>x.priority===+F.pri);
  const sort=F.sort==='done'&&st.status!=='done'&&st.status!=='all'?'due':F.sort;
  if(sort==='created')list.sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||'')||b.id-a.id);
  if(sort==='pri')list.sort((a,b)=>a.done-b.done||a.priority-b.priority||(a.due_date||'9').localeCompare(b.due_date||'9'));
  if(sort==='done')list.sort((a,b)=>(b.done_at||'').localeCompare(a.done_at||''));
  st.hl=st.q;st.lastList=list.map(x=>x.id);
  for(const id of [...st.sel])if(!cache.has(id))st.sel.delete(id);
  const active=st.q||st.cat||F.pri||F.from||F.to||F.sort!=='due'||st.status!=='open';
  let h=`<div class="filters">
    ${[['open','미완료'],['late','지연'],['done','완료'],['all','전체']].map(([k,v])=>`<button class="chip ${st.status===k?'on':''}" data-status="${k}">${v}</button>`).join('')}
    <input id="fq" type="search" placeholder="업무 내용, 메모, 분류 검색  ( / )" value="${esc(st.q)}" aria-label="검색">
    <span class="info cnt" style="margin:0 0 0 auto">${list.length}건</span></div>
  <div class="filters f2">
    <select id="fCat" aria-label="분류"><option value="">분류 전체</option>${(st.cats||[]).map(c=>`<option ${c===st.cat?'selected':''}>${esc(c)}</option>`).join('')}</select>
    <select id="fPri" aria-label="우선순위"><option value="">우선순위 전체</option>${[1,2,3].map(n=>`<option value="${n}" ${+F.pri===n?'selected':''}>${PRI[n]}</option>`).join('')}</select>
    <span class="fl">예정일</span><input type="date" id="fFrom" value="${F.from}" aria-label="예정일 시작"> ~ <input type="date" id="fTo" value="${F.to}" aria-label="예정일 끝">
    <select id="fSort" aria-label="정렬">${SORTS.map(([k,v])=>`<option value="${k}" ${sort===k?'selected':''}>${v}</option>`).join('')}</select>
    ${active?'<button class="btn" id="fReset">조건 초기화</button>':''}
    <button class="btn ${st.selMode?'pri':''}" id="fSel" style="margin-left:auto">${st.selMode?'선택 끝내기':'여러 건 선택'}</button></div>`;
  if(!list.length){ $('#content').innerHTML=h+`<div class="empty">${st.q?`"${esc(st.q)}"에 맞는 업무가 없습니다. 상태를 '전체'로 바꾸거나 조건을 초기화해 보세요.`:'해당 업무가 없습니다.'}</div>`; return }
  if(sort==='created'||sort==='done') h+=section(`${sort==='created'?'최근 등록순':'최근 완료순'} (${list.length})`,list);
  else{
    const groups=new Map();
    for(const t of list){
      const k=sort==='pri'?'p'+(t.done?'d':t.priority):st.status==='done'?(t.done_at||'').slice(0,10)||'none':(t.due_date||'none');
      if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t);
    }
    for(const [k,ls] of groups){
      let label,cls='';
      if(sort==='pri')label=k==='pd'?'완료':`우선순위 ${PRI[+k[1]]}`;
      else{label=k==='none'?'기한 없음':fmtFull(k);
        if(st.status==='done'&&k!=='none') label+=' 완료';
        else if(k!=='none'&&k<today()){label+=' 지연';cls='red'}
        if(k===today()) label+=' 오늘';}
      h+=section(`${label} (${ls.length})`,ls,cls);
    }
  }
  if(st.selMode) h+=bulkBar();
  $('#content').innerHTML=h;
}
function bulkBar(){
  const n=st.sel.size;
  return `<div class="bulk" id="bulk"><b id="bulkN">${n}건 선택</b>
    <button class="btn" id="bAll">보이는 ${st.lastList.length}건 모두 선택</button>
    <span class="sp"></span>
    <button class="btn" data-bulk="done">완료 처리</button>
    <label class="bl">예정일 <input type="date" id="bDate"></label><button class="btn" data-bulk="date">변경</button>
    <label class="bl">분류 <input id="bCat" list="catList" placeholder="분류"></label><button class="btn" data-bulk="cat">변경</button>
    <select id="bPri" aria-label="우선순위"><option value="1">높음</option><option value="2" selected>보통</option><option value="3">낮음</option></select><button class="btn" data-bulk="pri">변경</button>
    <button class="btn danger" data-bulk="del">삭제</button></div>`;
}
function syncBulk(){const b=$('#bulkN');if(b)b.textContent=`${st.sel.size}건 선택`}
async function runBulk(kind){
  const ids=[...st.sel];if(!ids.length){toast('먼저 업무를 선택해 주세요.');return}
  let body=null,msg='';
  if(kind==='date'){body={due_date:$('#bDate').value};msg=body.due_date?`예정일을 ${fmt(body.due_date)}로 바꿨습니다.`:'예정일을 비웠습니다.'}
  if(kind==='cat'){body={category:$('#bCat').value.trim()};msg=body.category?`분류를 "${body.category}"로 바꿨습니다.`:'분류를 비웠습니다.'}
  if(kind==='pri'){body={priority:$('#bPri').value};msg=`우선순위를 ${PRI[+body.priority]}으로 바꿨습니다.`}
  if(kind==='del'&&!confirm(`선택한 ${ids.length}건을 삭제할까요? 삭제하면 되돌릴 수 없습니다.`))return;
  try{
    if(kind==='done'){const open=ids.filter(id=>!cache.get(id)?.done);for(const id of open)await api('POST',`/api/tasks/${id}/toggle`);msg=`${open.length}건을 완료했습니다.`}
    else if(kind==='del'){await Promise.all(ids.map(id=>api('DELETE',`/api/tasks/${id}`)));msg=`${ids.length}건을 삭제했습니다.`}
    else await Promise.all(ids.map(id=>api('PUT',`/api/tasks/${id}`,body)));
    st.sel.clear();toast(msg||'변경했습니다.');render();
  }catch(e){toast(e.message);render()}
}

/* ---------- 완료 이력 / 조회 ---------- */
function presetRange(p){
  const t=new Date(),ws=mondayOf(t);
  if(p==='today')return[today(),today()];
  if(p==='thisweek')return[iso(ws),iso(addDays(ws,6))];
  if(p==='lastweek')return[iso(addDays(ws,-7)),iso(addDays(ws,-1))];
  if(p==='thismonth')return[iso(new Date(t.getFullYear(),t.getMonth(),1)),iso(new Date(t.getFullYear(),t.getMonth()+1,0))];
  if(p==='lastmonth')return[iso(new Date(t.getFullYear(),t.getMonth()-1,1)),iso(new Date(t.getFullYear(),t.getMonth(),0))];
}
async function vHistory(){
  if(!st.hFrom)[st.hFrom,st.hTo]=presetRange('thisweek');
  setHead('완료 이력 / 조회',`${fmtFull(st.hFrom)} ~ ${fmtFull(st.hTo)}`);
  const f=st.hFrom,t=st.hTo;
  const [s,done,plan]=await Promise.all([get('/api/stats',{from:f,to:t}),get('/api/tasks',{done:1,done_from:f,done_to:t}),get('/api/tasks',{done:0,from:f,to:t})]);
  keep(done);keep(plan);
  const rate=s.planned?Math.round(s.planned_done/s.planned*100):0;
  let h=`<div class="filters">
    ${[['today','오늘'],['thisweek','이번 주'],['lastweek','지난 주'],['thismonth','이번 달'],['lastmonth','지난 달']].map(([k,v])=>`<button class="chip ${st.preset===k?'on':''}" data-preset="${k}">${v}</button>`).join('')}
    <input type="date" id="hf" value="${f}"> ~ <input type="date" id="ht" value="${t}"><button class="btn" id="hGo">조회</button>
    <span style="margin-left:auto;display:flex;gap:6px"><button class="btn" id="hCsv">엑셀(CSV) 내려받기</button>
    <button class="btn pri" id="hCopy">보고용 텍스트 복사</button></span></div>
  <div class="cards">
    <div class="card"><div class="k">완료한 업무</div><div class="v">${s.done_count}<small> 건</small></div></div>
    <div class="card"><div class="k">기간 내 계획 대비 완료율</div><div class="v">${rate}<small> % (${s.planned_done}/${s.planned})</small></div></div>
    <div class="card"><div class="k">기한 넘겨 완료</div><div class="v">${s.late_done}<small> 건</small></div></div>
    <div class="card"><div class="k">기간 내 미완료</div><div class="v">${plan.length}<small> 건</small></div></div>
  </div>`;
  // 일별 막대 (62일 이내일 때)
  const days=Math.round((parse(t)-parse(f))/864e5)+1;
  if(days>1&&days<=62){
    const vals=[];for(let i=0;i<days;i++){const d=iso(addDays(parse(f),i));vals.push([d,s.by_day[d]||0])}
    const mx=Math.max(1,...vals.map(v=>v[1]));
    h+=`<div class="chart"><div class="info" style="margin:0 0 8px">일별 완료 건수</div><div class="bars">${vals.map(([d,v])=>`<div class="bar" title="${fmtFull(d)}: ${v}건"><b>${v||''}</b><i style="height:${v/mx*90}%"></i><span>${days<=14?fmt(d):parse(d).getDate()}</span></div>`).join('')}</div></div>`;
  }
  const tot=s.done_count||1;
  h+=`<div class="two"><div><table class="xl"><tr><th>분류</th><th>완료</th><th>비율</th></tr>
    ${s.by_category.length?s.by_category.map(c=>`<tr><td class="k">${esc(c.name)}</td><td class="c">${c.count}</td><td class="c">${Math.round(c.count/tot*100)}%</td></tr>`).join('')
    :'<tr><td colspan="3" class="c">완료한 업무가 없습니다.</td></tr>'}
    <tr><td class="k">합계</td><td class="c">${s.done_count}</td><td class="c">${s.done_count?'100%':'-'}</td></tr></table></div>
    <div class="tw"><table class="xl"><tr><th>No</th><th>완료일시</th><th>업무</th><th>분류</th><th>우선순위</th><th>예정일</th></tr>
    ${done.length?done.slice().reverse().map((x,i)=>{const late=x.due_date&&x.due_date<x.done_at.slice(0,10);
      return `<tr class="hrow" data-id="${x.id}" style="cursor:pointer"><td class="c">${i+1}</td><td class="c">${x.done_at.slice(0,16)}</td><td class="tk">${esc(x.title)}${x.memo?` <span class="b">메모</span>`:''}</td><td class="c">${esc(x.category)}</td><td class="c">${PRI[x.priority]}</td><td class="c ${late?'late':''}">${x.due_date?fmt(x.due_date):'-'}${late?' (지연)':''}</td></tr>`}).join('')
    :'<tr><td colspan="6" class="c">완료한 업무가 없습니다.</td></tr>'}</table>
    ${plan.length?`<table class="xl"><tr><th>미완료 업무</th><th>분류</th><th>예정일</th><th>상태</th></tr>
      ${plan.map(x=>{const late=x.due_date<today();return `<tr class="hrow" data-id="${x.id}" style="cursor:pointer"><td class="tk">${esc(x.title)}</td><td class="c">${esc(x.category)}</td><td class="c">${fmt(x.due_date)}</td><td class="c ${late?'late':''}">${late?'지연':'예정'}</td></tr>`}).join('')}</table>`:''}
    </div></div>`;
  $('#content').innerHTML=h;
  st._report=makeReport(f,t,done,plan);st._done=done;
}
function makeReport(f,t,done,plan){
  const L=[`[업무 보고] ${fmtFull(f)} ~ ${fmtFull(t)}`,'',`1. 완료 업무 (${done.length}건)`];
  const byCat=new Map();
  done.slice().reverse().forEach(x=>{const c=x.category||'기타';if(!byCat.has(c))byCat.set(c,[]);byCat.get(c).push(x)});
  if(!done.length)L.push('  - 없음');
  for(const [c,ls] of byCat){L.push(`  [${c}]`);ls.forEach(x=>L.push(`  - ${x.title} (${fmt(x.done_at.slice(0,10))} 완료)`))}
  L.push('',`2. 진행 중 / 예정 업무 (${plan.length}건)`);
  if(!plan.length)L.push('  - 없음');
  plan.forEach(x=>L.push(`  - ${x.title}${x.category?` [${x.category}]`:''} (기한 ${fmt(x.due_date)}${x.due_date<today()?', 지연':''})`));
  return L.join('\n');
}
async function copyText(s){
  try{await navigator.clipboard.writeText(s)}catch(e){const ta=document.createElement('textarea');ta.value=s;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove()}
  toast('보고용 텍스트를 복사했습니다. 메일이나 메신저에 붙여넣으세요.');
}

/* ---------- 주간보고 ---------- */
// 주차 기준: 월~일 한 주를 그 주 목요일이 속한 달의 주차로 봅니다. (주간보고 문서 표기와 같은 방식)
function weeksOfMonth(y,m){
  let mon=mondayOf(new Date(y,m-1,1));
  const inM=d=>{const t=addDays(d,3);return t.getFullYear()===y&&t.getMonth()===m-1};
  if(!inM(mon)) mon=addDays(mon,7);
  const ws=[];
  while(inM(mon)){ws.push({n:ws.length+1,mon,sun:addDays(mon,6)});mon=addDays(mon,7)}
  return ws;
}
function weekOf(d){
  const thu=addDays(mondayOf(d),3),y=thu.getFullYear(),m=thu.getMonth()+1;
  const n=weeksOfMonth(y,m).findIndex(w=>iso(w.mon)===iso(mondayOf(d)))+1;
  return {y,m,n};
}
const md=s=>`${s.slice(5,7)}.${s.slice(8,10)}`;
function statusOf(x,td){
  if(x.done) return {k:'done',t:`완료(${md(x.done_at.slice(0,10))})`};
  if(x.due_date&&x.due_date<td) return {k:'late',t:`지연(~${md(x.due_date)})`};
  return {k:'prog',t:`진행중(~${md(x.due_date)})`};
}
const BUL='º '; // 주간보고 세부 항목 앞 표시
const SUB='    '; // 메모 내부 항목 들여쓰기
/* 업무 메모를 줄 단위로 나눠 "1. 내용" 형식의 내부 항목으로 만듭니다. 이미 붙어 있는 번호나 기호는 떼고 다시 매깁니다. */
function memoLines(group){
  const seen=new Set(),out=[];
  group.forEach(x=>String(x.memo||'').split(/\r?\n/).forEach(l=>{
    const t=l.replace(/^\s*(?:[-*•·ºo]\s+|\(?\d+[.)]\s*|[①-⑳]\s*)/,'').trim();
    if(t&&!seen.has(t)){seen.add(t);out.push(t)}
  }));
  return out.map((t,i)=>({bold:false,text:`${SUB}${i+1}. ${t}`}));
}
function buildReport(d,incNext){
  const td=d.today,cats=new Map();
  const cat=x=>x.category||'기타';
  const ensure=c=>{if(!cats.has(c))cats.set(c,{name:c,items:[],next:[],done:0,prog:0,late:0});return cats.get(c)};
  d.items.forEach(x=>{const c=ensure(cat(x));c.items.push(x);c[statusOf(x,td).k]++});
  if(incNext) d.next.forEach(x=>ensure(cat(x)).next.push(x));
  const list=[...cats.values()].map(c=>({...c,total:c.items.length}));
  list.sort((a,b)=>(a.name==='기타')-(b.name==='기타')||(b.total+b.next.length)-(a.total+a.next.length)||a.name.localeCompare(b.name));
  const lines=[];
  for(const c of list){
    if(c.name===MEMO) continue; // 메모 분류는 보고에 넣지 않음
    lines.push({bold:true,text:`[${c.name}]`});
    const groups=new Map();
    c.items.forEach(x=>{if(!groups.has(x.title))groups.set(x.title,[]);groups.get(x.title).push(x)});
    for(const [title,g] of groups){
      if(g.length===1){lines.push({bold:false,text:`${BUL}${title} - ${statusOf(g[0],td).t}`},...memoLines(g));continue}
      const dn=g.filter(x=>x.done).length,op=g.length-dn;
      lines.push({bold:false,text:`${BUL}${title} - 완료 ${dn}회${op?` / 미완료 ${op}회`:''}`},...memoLines(g));
    }
    const ng=new Map();
    c.next.forEach(x=>{if(!ng.has(x.title))ng.set(x.title,[]);ng.get(x.title).push(x)});
    for(const [title,g] of ng) lines.push({bold:false,text:`${BUL}${title} - 예정(${g.length>1?g.length+'회, ':''}~${md(g[g.length-1].due_date)})`},...memoLines(g));
  }
  return {cats:list,lines};
}
function weeklyRows(d,rep){
  const ord=new Map(rep.cats.map((c,i)=>[c.name,i]));
  return d.items.slice().sort((a,b)=>(ord.get(a.category||'기타')-ord.get(b.category||'기타'))||String(a.due_date).localeCompare(String(b.due_date))||a.id-b.id);
}
async function vWeekly(){
  if(!st.wk){const w=weekOf(new Date());st.wk={y:w.y,m:w.m,from:Math.max(1,w.n-1),to:w.n}}
  const K=st.wk,ws=weeksOfMonth(K.y,K.m);
  K.to=Math.min(K.to,ws.length);K.from=Math.min(K.from,K.to);
  const f=iso(ws[K.from-1].mon),t=iso(ws[K.to-1].sun);
  const label=`${K.y}년 ${K.m}월 ${K.from===K.to?K.to:K.from+'~'+K.to}주차`;
  const rangeLabel=`${K.y}년 ${K.m}월 ${K.from===K.to?K.from:K.from+'~'+K.to}주차`;
  setHead('주간보고',`${rangeLabel} · ${fmtFull(f)} ~ ${fmtFull(t)}`);
  const [d,cfg]=await Promise.all([get('/api/weekly',{from:f,to:t}),get('/api/settings')]);
  st.cfg=cfg;keep(d.items);keep(d.next);
  const rep=buildReport(d,false);
  const key=f+'_'+t,un=st.unsaved[key],dr=un||d.draft;
  const w=st._weekly={label,rangeLabel,f,t,d,rep,key,base:dr?dr.base:rep.lines,lines:dr?dr.lines:rep.lines,edited:!!dr,savedAt:d.draft&&d.draft.updated_at};
  const yNow=new Date().getFullYear();
  const wopt=sel=>ws.map(w=>`<option value="${w.n}" ${w.n===sel?'selected':''}>${w.n}주차 (${fmt(iso(w.mon))}~${fmt(iso(w.sun))})</option>`).join('');
  let h=`<div class="filters wk-bar">
    <select id="wkY">${[yNow-2,yNow-1,yNow,yNow+1].map(y=>`<option ${y===K.y?'selected':''} value="${y}">${y}년</option>`).join('')}</select>
    <select id="wkM">${Array.from({length:12},(_,i)=>`<option ${i+1===K.m?'selected':''} value="${i+1}">${i+1}월</option>`).join('')}</select>
    <select id="wkF">${wopt(K.from)}</select> ~ <select id="wkT">${wopt(K.to)}</select>
    <button class="btn pri" id="wkGo">조회</button><span class="info" id="wkHint" style="margin:0"></span>
    <span class="wk-act"><button class="btn" id="wkCsv">CSV 내려받기</button><button class="btn" id="wkCopy">복사</button>
    <button class="btn pri" id="wkSend">구글 Doc 보내기</button><button class="btn" id="wkSet" title="구글 문서 연결 설정">⚙ 연결 설정</button></span></div>`;
  const tot=k=>rep.cats.reduce((s,c)=>s+(k==='next'?c.next.length:c[k]),0);
  const stale=w.edited&&!sameLines(w.base,rep.lines);
  // 보고 미리보기 (직접 수정)
  h+=`<div class="wk-grid"><section><h3 class="wk-h">주간보고 미리보기 <span class="info">글자를 눌러 바로 고치세요. 고친 내용이 CSV, 복사, 구글 Doc에 그대로 들어갑니다.</span></h3>
  ${catBar(w)}
  ${stale?`<div class="stale">고친 뒤에 업무 목록이 바뀌었습니다. 지금은 고친 내용을 유지하고 있습니다. 최신 업무로 바꾸려면 <b>처음 내용으로 되돌리기</b>를 누르세요.</div>`:''}
  <div class="paper"><div class="edbar"><button class="btn" id="edBold" title="커서가 있는 줄을 굵게 (Ctrl+B)"><b>줄 굵게</b></button>
    <button class="btn" id="edReset" ${w.edited?'':'disabled'}>처음 내용으로 되돌리기</button>
    <button class="btn ai" id="edAi" title="보이는 내용을 보고서 문체로 다듬습니다">✦ AI로 다듬기</button><button class="btn" id="edAiUndo" hidden>AI 적용 취소</button><span class="edst" id="edSt" role="status"></span></div>
  <div class="prow"><div class="pteam">${esc(cfg.row_key)}</div><div class="ed" id="ed" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="주간보고 내용" data-ph="보고할 업무가 없습니다. 위에서 분류를 고르거나 여기에 직접 입력할 수 있습니다.">${linesHtml(viewLines(w.lines))}</div></div></div>
  <div class="info">구글 문서 "${esc(label)}" 섹션의 "${esc(cfg.row_key)}" 행 오른쪽 칸에 들어갑니다.</div></section>
  <section><h3 class="wk-h">분류별 건수</h3>
  <div class="tw"><table class="xl wk-cnt"><tr><th>분류</th><th>전체</th><th>완료</th><th>진행중</th><th>지연</th></tr>
  ${rep.cats.length?rep.cats.map(c=>`<tr><td class="k">${esc(c.name)}</td><td class="c"><b>${c.total}</b></td><td class="c">${c.done}</td><td class="c">${c.prog}</td><td class="c ${c.late?'late':''}">${c.late}</td></tr>`).join('')
    :'<tr><td colspan="5" class="c">해당 기간에 업무가 없습니다.</td></tr>'}
  <tr><td class="k">합계</td><td class="c"><b>${d.items.length}</b></td><td class="c">${tot('done')}</td><td class="c">${tot('prog')}</td><td class="c">${tot('late')}</td></tr></table></div>
  <div class="info">예정일이 ${fmt(f)}~${fmt(t)} 안에 있는 업무입니다. 완료 여부와 관계없이 셉니다.</div></section></div>`;
  // 상세 목록
  const rows=weeklyRows(d,rep);
  h+=`<h3 class="wk-h">상세 목록 (${rows.length}건)</h3><div class="tw"><table class="xl"><tr><th>No</th><th>분류</th><th>업무</th><th>우선순위</th><th>등록일</th><th>예정일</th><th>완료일시</th><th>상태</th></tr>
  ${rows.length?rows.map((x,i)=>{const s=statusOf(x,d.today);return `<tr class="hrow" data-id="${x.id}" style="cursor:pointer"><td class="c">${i+1}</td><td class="c">${esc(x.category||'기타')}</td><td class="tk">${esc(x.title)}${x.memo?' <span class="b">메모</span>':''}</td><td class="c">${PRI[x.priority]}</td><td class="c">${x.created_at?fmt(x.created_at.slice(0,10)):'-'}</td><td class="c">${x.due_date?fmt(x.due_date):'(없음)'}</td><td class="c">${x.done_at?x.done_at.slice(0,16):'-'}</td><td class="c st-${s.k}">${s.k==='done'?'완료':s.k==='late'?'지연':'진행중'}</td></tr>`}).join('')
    :'<tr><td colspan="8" class="c">해당 기간에 업무가 없습니다.</td></tr>'}</table></div>`;
  $('#content').innerHTML=h;
  edState();
}
/* 분류 선택: 체크를 끈 분류는 미리보기, CSV, 복사, 구글 Doc 보내기에서 빠집니다. 선택은 이 브라우저에 기억합니다. */
const HIDE_KEY='mytask_wk_hide';
const wkHide=()=>{try{return new Set(JSON.parse(store.get(HIDE_KEY)||'[]'))}catch(e){return new Set()}};
const headName=l=>{const m=l.bold&&/^\s*\[(.+)\]\s*$/.exec(l.text||'');return m?m[1].trim():null};
function sections(lines){ // 굵은 [분류] 줄을 기준으로 묶음. 첫 [분류] 앞의 줄은 name=null
  const out=[];let cur={name:null,lines:[]};
  lines.forEach(l=>{const n=headName(l);if(n!==null){if(cur.lines.length||cur.name!==null)out.push(cur);cur={name:n,lines:[l]}}else cur.lines.push(l)});
  if(cur.lines.length||cur.name!==null)out.push(cur);
  return out;
}
const shown=(sec,hide)=>sec.name===null||!hide.has(sec.name);
const viewLines=lines=>{const h=wkHide();return sections(lines).filter(x=>shown(x,h)).flatMap(x=>x.lines)};
function mergeView(full,edited){ // 고친 화면 내용을 숨긴 분류와 합쳐 전체 내용으로 되돌림
  const h=wkHide(),out=[];let put=false;
  sections(full).forEach(x=>{if(shown(x,h)){if(!put){out.push(...edited);put=true}}else out.push(...x.lines)});
  if(!put)out.push(...edited);
  return out;
}
function catBar(w){
  const names=[...new Set([...w.rep.cats.map(c=>c.name).filter(n=>n!==MEMO),...sections(w.lines).map(x=>x.name).filter(n=>n!==null)])],h=wkHide();
  if(!names.length)return '';
  const on=names.filter(n=>!h.has(n)).length;
  return `<div class="catbar" id="catBar"><span class="cb-l">보고할 분류</span>${names.map(n=>`<label class="cb"><input type="checkbox" data-wkcat="${esc(n)}" ${h.has(n)?'':'checked'}> ${esc(n)}</label>`).join('')}
    <button class="lk" id="cbAll">${on===names.length?'모두 해제':'모두 선택'}</button></div>`;
}
function setHide(names,hide){
  const h=wkHide();names.forEach(n=>hide?h.add(n):h.delete(n));store.set(HIDE_KEY,JSON.stringify([...h]));
  const w=st._weekly;$('#ed').innerHTML=linesHtml(viewLines(w.lines));$('#catBar').outerHTML=catBar(w);
}
/* 미리보기 편집: 한 줄 = div 하나, 굵은 줄 = class "bd" */
const sameLines=(a,b)=>JSON.stringify(a.map(l=>[!!l.bold,l.text]))===JSON.stringify(b.map(l=>[!!l.bold,l.text]));
const linesHtml=ls=>ls.map(l=>`<div${l.bold?' class="bd"':''}>${esc(l.text)||'<br>'}</div>`).join('');
function readEditor(root){
  const out=[];let cur=null,bold=false;
  const push=()=>{if(cur!==null)out.push({bold:bold&&!!cur.trim(),text:cur.replace(/\u00a0/g,' ').replace(/\s+$/,'')});cur=null};
  (function walk(n){
    for(const c of n.childNodes){
      if(c.nodeType===3){cur=(cur??'')+c.data.replace(/\n/g,' ')}
      else if(c.nodeName==='BR'){cur=cur??'';if(c.nextSibling)push()}
      else if(/^(DIV|P)$/.test(c.nodeName)){push();const pb=bold;bold=c.classList.contains('bd');const n0=out.length;walk(c);if(cur===null&&out.length===n0)cur='';push();bold=pb}
      else walk(c);
    }
  })(root);
  push();
  while(out.length&&!out[out.length-1].text)out.pop();
  while(out.length&&!out[0].text)out.shift();
  return out;
}
function edState(msg){
  const w=st._weekly,e=$('#edSt');if(!w||!e)return;
  e.textContent=msg||(w.edited?`수정본 저장됨${w.savedAt?' '+w.savedAt.slice(5,16).replace('-','/'):''}`:'업무 목록으로 자동 작성됨');
  $('#edReset').disabled=!w.edited;
}
let draftTimer=null;
function edChanged(){
  const w=st._weekly;w.lines=mergeView(w.lines,readEditor($('#ed')));
  if(!w.edited){w.base=w.rep.lines;w.edited=true}
  st.unsaved[w.key]={from:w.f,to:w.t,lines:w.lines,base:w.base};
  edState('저장 중…');clearTimeout(draftTimer);draftTimer=setTimeout(flushDraft,600);
}
async function flushDraft(){
  clearTimeout(draftTimer);
  for(const [k,v] of Object.entries(st.unsaved)){
    try{const r=await api('PUT','/api/weekly/draft',v);
      if(st.unsaved[k]===v){delete st.unsaved[k];if(st._weekly&&st._weekly.key===k){st._weekly.savedAt=r.updated_at;edState()}}
    }catch(e){edState('저장하지 못했습니다. 인터넷 연결을 확인해 주세요.')}
  }
}
function edLines(){
  const ed=$('#ed'),s=getSelection();if(!s.rangeCount||!ed.contains(s.anchorNode))return [];
  if(![...ed.children].some(c=>s.containsNode(c,true)))document.execCommand('formatBlock',false,'div');
  const r=s.getRangeAt(0);return [...ed.children].filter(c=>c.nodeName==='DIV'&&r.intersectsNode(c));
}
function edBold(){
  const ls=edLines();if(!ls.length){toast('굵게 할 줄을 먼저 눌러 주세요.');return}
  const on=!ls.every(l=>l.classList.contains('bd'));ls.forEach(l=>l.classList.toggle('bd',on));edChanged();
}
async function edReset(){
  const w=st._weekly;if(!confirm('고친 내용을 지우고 현재 업무 목록으로 다시 만들까요?'))return;
  clearTimeout(draftTimer);delete st.unsaved[w.key];
  try{await api('DELETE',`/api/weekly/draft?from=${w.f}&to=${w.t}`);toast('업무 목록으로 다시 만들었습니다.');render()}catch(e){toast(e.message)}
}
/* ---------- AI ---------- */
function setFull(lines){ // 미리보기 전체 내용을 바꾸고 저장
  const w=st._weekly;if(!w.edited){w.base=w.rep.lines;w.edited=true}
  w.lines=lines;$('#ed').innerHTML=linesHtml(viewLines(lines));
  st.unsaved[w.key]={from:w.f,to:w.t,lines,base:w.base};edState('저장 중…');flushDraft();
}
async function aiPolish(btn){
  const w=st._weekly,v=viewLines(w.lines);if(!v.length){toast('다듬을 내용이 없습니다.');return}
  btn.disabled=true;btn.textContent='다듬는 중…';const key=w.key;
  try{
    const r=await backend.ai('report',{lines:v,label:w.label});
    const prev=w.lines.slice();
    if(st._weekly!==w||w.key!==key)return; // 그 사이 다른 주차로 이동
    setFull(mergeView(w.lines,r.lines));w.aiPrev=prev;
    const u=$('#edAiUndo');if(u)u.hidden=false;
    toast(`AI로 다듬었습니다. 확인 후 고쳐 쓰세요. (오늘 ${r.used}/${r.limit}회)`);
  }catch(e){toast(e.message)}
  finally{if(document.body.contains(btn)){btn.disabled=false;btn.textContent='✦ AI로 다듬기'}}
}
function aiUndo(){const w=st._weekly;if(!w||!w.aiPrev)return;setFull(w.aiPrev);w.aiPrev=null;$('#edAiUndo').hidden=true;toast('AI 적용 전으로 되돌렸습니다.')}
$('#qAi').addEventListener('click',async()=>{
  const b=$('#qAi'),text=$('#qTitle').value.trim();
  if(!text){toast('할 일을 문장으로 쓴 뒤 눌러 주세요. 예: 내일 오후 3시 재무팀 AR 리뷰, JP ERP');$('#qTitle').focus();return}
  b.disabled=true;b.textContent='분석 중…';
  try{
    const r=await backend.ai('parse',{text,today:today(),categories:st.cats||[]}),t=r.task;
    const n=await api('POST','/api/tasks',{title:t.title,due_date:t.due_date,due_time:t.due_time,category:t.category,priority:t.priority,repeat:t.repeat,memo:t.memo});
    $('#qTitle').value='';await render();cache.set(n.id,n);openModal(n.id);
    toast(`AI가 등록했습니다. 내용을 확인해 주세요. (오늘 ${r.used}/${r.limit}회)`);
  }catch(e){toast(e.message)}
  finally{b.disabled=false;b.textContent='✦ AI로 등록'}
});

/* ---------- AI 비서: 내 업무 데이터로 질문하고, 그 밖의 일도 돕습니다 ---------- */
st.ai={range:'2w',msgs:[],busy:false};
const AI_RANGES=[['lastweek','지난 주'],['thisweek','이번 주'],['2w','최근 2주'],['thismonth','이번 달'],['lastmonth','지난 달'],['3m','최근 3개월']];
const AI_PROMPTS=['진행 현황을 분류별로 정리해 줘','지연된 업무와 대응 방안을 알려 줘','완료한 업무 실적을 요약해 줘','다음 주에 할 일을 우선순위로 제안해 줘','팀장님께 보낼 주간 업무 보고 메일 초안을 써 줘'];
function aiRange(){
  const k=st.ai.range,t=new Date();
  if(k==='2w')return[iso(addDays(t,-13)),today()];
  if(k==='3m')return[iso(new Date(t.getFullYear(),t.getMonth()-3,t.getDate())),today()];
  return presetRange(k);
}
const aiFmt=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/^(#{1,3} |■ ?)(.*)$/gm,'<b>■ $2</b>');
function aiLog(){
  if(!st.ai.msgs.length)return `<div class="ai-empty">아래 예시를 누르거나 질문을 입력하세요. 고른 기간의 업무 데이터를 바탕으로 답하고, 메일 초안·ABAP 질문·문서 정리처럼 업무 밖의 일도 도와드립니다.</div>`;
  return st.ai.msgs.map((m,i)=>m.role==='user'?`<div class="ai-msg me">${esc(m.text)}</div>`
    :`<div class="ai-msg bot"><div class="ai-txt">${aiFmt(m.text)}</div>${m.pending?'':`<div class="ai-act"><button class="lk" data-aicopy="${i}">복사</button>${m.err?'':`<button class="lk" data-aitask="${i}">할 일로 등록</button>`}</div>`}</div>`).join('');
}
async function vAi(){
  const [f,t]=aiRange();
  setHead('AI 비서',`${fmtFull(f)} ~ ${fmtFull(t)} 업무 기준`);
  $('#content').innerHTML=`<div class="filters">${AI_RANGES.map(([k,v])=>`<button class="chip ${st.ai.range===k?'on':''}" data-airange="${k}">${v}</button>`).join('')}
    <button class="btn" id="aiNew" style="margin-left:auto">새 대화</button></div>
  <div class="ai-box"><div class="ai-log" id="aiLog">${aiLog()}</div>
    <div class="ai-chips">${AI_PROMPTS.map(p=>`<button class="chip" data-aiq="${esc(p)}">${esc(p)}</button>`).join('')}</div>
    <div class="ai-in"><textarea id="aiQ" placeholder="무엇이든 물어보세요 (Ctrl+Enter로 보내기)"></textarea><button class="btn pri" id="aiSend">보내기</button></div></div>
  <div class="info">질문할 때마다 고른 기간의 업무(제목·분류·날짜·메모)가 Anthropic AI로 전송됩니다. 답은 저장되지 않으니 필요한 내용은 복사해 두세요.</div>`;
  const l=$('#aiLog');l.scrollTop=l.scrollHeight;
}
async function aiAsk(q){
  q=String(q||'').trim();if(!q||st.ai.busy)return;
  const [f,t]=aiRange(),hist=st.ai.msgs.filter(m=>!m.err&&!m.pending).map(m=>({role:m.role,text:m.text}));
  st.ai.busy=true;st.ai.msgs.push({role:'user',text:q},{role:'assistant',text:'생각 중입니다…',pending:true});
  const redraw=()=>{const l=$('#aiLog');if(l&&st.view==='ai'){l.innerHTML=aiLog();l.scrollTop=l.scrollHeight}};
  redraw();if($('#aiQ'))$('#aiQ').value='';
  const bot=st.ai.msgs[st.ai.msgs.length-1];
  try{const r=await backend.ai('ask',{question:q,from:f,to:t,today:today(),history:hist.slice(-6)});bot.text=r.answer;delete bot.pending;toast(`업무 ${r.count}건을 참고했습니다. (오늘 ${r.used}/${r.limit}회)`)}
  catch(e){bot.text=e.message;bot.err=true;delete bot.pending}
  finally{st.ai.busy=false;redraw()}
}
async function aiToTasks(i){ // 답변을 메모로 담은 업무 한 건 등록
  const m=st.ai.msgs[i],q=(st.ai.msgs[i-1]||{}).text||'AI 비서 답변';
  try{const n=await api('POST','/api/tasks',{title:q.slice(0,80),category:'메모',memo:m.text.slice(0,5000)});cache.set(n.id,n);openModal(n.id);toast('"메모" 분류로 등록했습니다. 제목과 날짜를 바꿔 쓰세요.')}catch(e){toast(e.message)}
}

function weeklyCsv(){
  const w=st._weekly;if(!w)return;
  const q=csvCell;
  const L=[],row=a=>L.push(a.map(q).join(','));
  row(['주간보고',w.rangeLabel,`${w.f} ~ ${w.t}`]);L.push('');
  row(['[분류별 건수]']);row(['분류','전체','완료','진행중','지연']);
  const hd=wkHide(),pick=n=>n!==MEMO&&!hd.has(n),cats=w.rep.cats.filter(c=>pick(c.name)),items=weeklyRows(w.d,w.rep).filter(x=>pick(x.category||'기타'));
  cats.forEach(c=>row([c.name,c.total,c.done,c.prog,c.late]));
  const sm=k=>cats.reduce((s,c)=>s+(k==='next'?c.next.length:c[k]),0);
  row(['합계',items.length,sm('done'),sm('prog'),sm('late')]);L.push('');
  row(['[주간보고 내용]']);row(['분류','내용']);
  let cur='',used=true;const head=()=>{if(!used)row([cur,'']);used=true};
  viewLines(w.lines).forEach(l=>{if(!l.text)return;if(l.bold){head();cur=l.text.replace(/^\[|\]$/g,'');used=false}else{row([cur,l.text]);used=true}});head();L.push('');
  row(['[상세 목록]']);row(['No','분류','업무','우선순위','등록일','예정일','완료일시','상태','메모']);
  items.forEach((x,i)=>{const s=statusOf(x,w.d.today);row([i+1,x.category||'기타',x.title,PRI[x.priority],(x.created_at||'').slice(0,10),x.due_date||'',x.done_at||'',s.k==='done'?'완료':s.k==='late'?'지연':'진행중',x.memo||''])});
  saveFile(L.join('\r\n'),`주간보고_${st.wk.y}_${pad(st.wk.m)}_${st.wk.from===st.wk.to?st.wk.from:st.wk.from+'-'+st.wk.to}주차.csv`);
}
const csvCell=v=>{v=String(v??'');if(/^[=+@\t\r]|^-[^ ]/.test(v)&&isNaN(v))v="'"+v;return /[",\r\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v};
function saveFile(text,name){
  const blob=new Blob([(name.endsWith('.csv')?'\ufeff':'')+text],{type:name.endsWith('.csv')?'text/csv;charset=utf-8':'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
}
function historyCsv(){
  const L=[['완료일시','업무','분류','우선순위','예정일','예정시간','반복','메모'],...(st._done||[]).slice().reverse().map(r=>[r.done_at,r.title,r.category,PRI[r.priority],r.due_date,r.due_time,r.repeat==='none'?'':REP[r.repeat],r.memo])];
  saveFile(L.map(r=>r.map(csvCell).join(',')).join('\r\n'),`완료업무_${st.hFrom.replace(/-/g,'')}_${st.hTo.replace(/-/g,'')}.csv`);
}
async function weeklyCopy(){
  const w=st._weekly,v=w?viewLines(w.lines):[];if(!v.length){toast('복사할 내용이 없습니다.');return}
  const html=v.map(l=>l.bold?`<b>${esc(l.text)}</b>`:esc(l.text)).join('<br>');
  const text=v.map(l=>l.text).join('\n');
  try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([text],{type:'text/plain'})})])}
  catch(e){try{await navigator.clipboard.writeText(text)}catch(e2){}}
  toast('보고 내용을 복사했습니다. 구글 문서의 해당 칸에 붙여넣으세요.');
}
function weeklySend(){
  const c=st.cfg,w=st._weekly;if(!w)return;
  if(!c.gdoc_url){openSettings('먼저 구글 문서 연결(Apps Script 웹앱 주소)을 설정해 주세요.');return}
  const v=viewLines(w.lines),hd=wkHide();if(!v.length){toast('보낼 내용이 없습니다. 보고할 분류를 하나 이상 골라 주세요.');return}
  const off=sections(w.lines).map(x=>x.name).filter(n=>n!==null&&hd.has(n));
  if(!confirm(`구글 문서의 "${w.label}" 섹션을 찾아 "${c.row_key}" 행 오른쪽 칸에 넣습니다.\n주차와 날짜가 맞는지 먼저 확인한 뒤 반영합니다. 계속할까요?${w.edited?'\n\n미리보기에서 고친 내용으로 보냅니다.':''}${off.length?`\n제외한 분류: ${off.join(', ')}`:''}`))return;
  const payload={docId:c.doc_id,tabId:c.tab_id,rowKey:c.row_key,year:st.wk.y,month:st.wk.m,weekFrom:st.wk.from,weekTo:st.wk.to,
    label:w.label,periodFrom:w.f,periodTo:w.t,lines:v.map(l=>({bold:!!l.bold,text:l.text||' '}))};
  const url=c.gdoc_url.split('#')[0]+'#'+encodeURIComponent(JSON.stringify(payload));
  const win=window.open(url,'_blank');
  if(!win){toast('팝업이 차단되었습니다. 브라우저 주소창의 팝업 허용을 눌러 주세요.');return}
  toast('새 탭에서 구글 문서 반영 결과를 확인해 주세요.');
}
function openSettings(msg){
  const c=st.cfg||{};
  $('#sUrl').value=c.gdoc_url||'';$('#sDoc').value=c.doc_id||'';$('#sTab').value=c.tab_id||'t.0';$('#sRow').value=c.row_key||'';
  $('#sMsg').textContent=msg||'';$('#smask').classList.add('on');
}
async function saveSettings(){
  let note='';
  if(/docs\.google\.com\/document/.test($('#sUrl').value)){
    $('#sDoc').value=$('#sUrl').value.trim();$('#sUrl').value='';
    note='입력하신 주소는 구글 문서 주소라서 "구글 문서 주소" 칸으로 옮겼습니다. 첫 칸에는 Apps Script를 배포한 뒤 받은 https://script.google.com/…/exec 주소를 넣어 주세요 (설명서 9장).';
  }
  let doc=$('#sDoc').value.trim(),tab=$('#sTab').value.trim()||'t.0';
  const m=doc.match(/\/d\/([A-Za-z0-9_-]+)/);if(m)doc=m[1];
  const t=$('#sDoc').value.match(/[?&]tab=([^&#]+)/);if(t)tab=t[1];
  try{st.cfg=await api('PUT','/api/settings',{gdoc_url:$('#sUrl').value.trim(),doc_id:doc,tab_id:tab,row_key:$('#sRow').value.trim()});
    $('#sDoc').value=st.cfg.doc_id;$('#sTab').value=st.cfg.tab_id;
    if(note){$('#sMsg').textContent=note;toast('문서 주소와 탭을 저장했습니다.');return}
    $('#smask').classList.remove('on');toast('설정을 저장했습니다.');if(st.view==='weekly')render();
  }catch(e){$('#sMsg').textContent=e.message}
}

/* ---------- 모달 ---------- */
function openModal(id){
  const t=cache.get(id);if(!t)return;
  st.editId=id;
  $('#mTitle').value=t.title;$('#mMemo').value=t.memo||'';$('#mDate').value=t.due_date||'';$('#mTime').value=t.due_time||'';
  $('#mPri').value=t.priority;$('#mCat').value=t.category||'';$('#mRep').value=t.repeat;
  $('#mInfo').textContent=`등록 ${t.created_at?.slice(0,16)||''}${t.done?` · 완료 ${t.done_at.slice(0,16)}`:''}`;
  $('#mask').classList.add('on');setTimeout(()=>{$('#mTitle').focus();fitMemo()},30);
}
function fitMemo(){const m=$('#mMemo');m.style.height='auto';m.style.height=Math.min(Math.max(m.scrollHeight+2,90),360)+'px'}
$('#mMemo').addEventListener('input',fitMemo);
$('#mqd').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const k=b.dataset.md,cur=$('#mDate').value;
  $('#mDate').value=k===''?'':k[0]==='+'?iso(addDays(cur?parse(cur):new Date(),+k.slice(1))):iso(addDays(new Date(),+k));
});
$('#mask').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$('#mSave').click()}});
$('#mDup').onclick=async()=>{
  try{const n=await api('POST','/api/tasks',{title:$('#mTitle').value,memo:$('#mMemo').value,due_date:$('#mDate').value,due_time:$('#mTime').value,
      priority:$('#mPri').value,category:$('#mCat').value,repeat:$('#mRep').value});
    closeModal();await render();cache.set(n.id,n);openModal(n.id);toast('복제했습니다. 바꿀 내용을 고친 뒤 저장하세요.');
  }catch(err){toast(err.message)}
};
const closeModal=()=>{$('#mask').classList.remove('on');st.editId=null};

/* ---------- 이벤트 ---------- */
$('#quick').addEventListener('submit',async e=>{
  e.preventDefault();
  const raw=$('#qTitle').value.trim();if(!raw){$('#qTitle').focus();return}
  const r=st.qRaw?{title:raw}:parseQuick(raw,st.cats);
  const body={title:r.title,due_date:r.due_date??$('#qDate').value,due_time:r.due_time||'',memo:r.memo||'',
    priority:r.priority??$('#qPri').value,category:r.category??$('#qCat').value,repeat:$('#qRep').value};
  const open=st.qOpen;st.qOpen=false;
  try{
    const n=await api('POST','/api/tasks',body);
    $('#qTitle').value='';$('#qRep').value='none';st.qRaw=false;quickPreview();
    toast(body.due_date?`추가했습니다. 예정일 ${fmt(body.due_date)}${body.due_time?' '+body.due_time:''}`:'추가했습니다.');
    await render();
    if(open&&n&&n.id){cache.set(n.id,n);openModal(n.id)}else $('#qTitle').focus();
  }catch(err){toast(err.message)}
});
$('#nav').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;st.view=b.dataset.view;st.cat='';render()});
$('#catNav').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;st.view='all';st.cat=b.dataset.cat;st.status='open';render()});
$('#prev').onclick=()=>move(-1);$('#next').onclick=()=>move(1);$('#cur').onclick=()=>move(0);
function move(n){
  if(st.view==='week')st.weekStart=n?addDays(st.weekStart,7*n):mondayOf(new Date());
  if(st.view==='month'){
    const m=st.month;st.month=n?new Date(m.getFullYear(),m.getMonth()+n,1):new Date(new Date().getFullYear(),new Date().getMonth(),1);
    const t=today();st.selDay=(n===0||t.slice(0,7)===iso(st.month).slice(0,7))?t:iso(st.month);
  }
  render();
}
$('#content').addEventListener('change',async e=>{
  if(!e.target.classList.contains('chk'))return;
  const id=+e.target.closest('.task').dataset.id;
  try{const t=await api('POST',`/api/tasks/${id}/toggle`);
    toast(t.done?(t.category===MEMO?'메모를 처리했습니다.':t.repeat!=='none'?'완료했습니다. 다음 반복 업무가 생성되었습니다.':'완료했습니다.'):'완료를 취소했습니다.');render();
  }catch(err){toast(err.message)}
});
$('#content').addEventListener('click',e=>{
  const tt=e.target.closest('.tt');if(tt){openModal(+tt.closest('.task').dataset.id);return}
  const hr=e.target.closest('.hrow');if(hr){openModal(+hr.dataset.id);return}
  const add=e.target.closest('.addday');if(add){$('#qDate').value=add.dataset.date;$('#quick').scrollIntoView({behavior:'smooth'});$('#qTitle').focus();toast(`${fmt(add.dataset.date)} 업무를 입력하세요.`);return}
  const mc=e.target.closest('.mc');if(mc){st.selDay=mc.dataset.day;const d=parse(st.selDay);if(d.getMonth()!==st.month.getMonth()||d.getFullYear()!==st.month.getFullYear())st.month=new Date(d.getFullYear(),d.getMonth(),1);render().then(()=>$('#qDate').value=st.selDay);return}
  const ch=e.target.closest('[data-status]');if(ch){st.status=ch.dataset.status;render();return}
  if(e.target.id==='fReset'){st.q='';st.cat='';st.status='open';st.f={pri:'',from:'',to:'',sort:'due'};render();return}
  if(e.target.id==='fSel'){st.selMode=!st.selMode;st.sel.clear();render();return}
  if(e.target.id==='bAll'){st.lastList.forEach(id=>st.sel.add(id));render();return}
  const bk=e.target.closest('[data-bulk]');if(bk){runBulk(bk.dataset.bulk);return}
  if(e.target.classList.contains('pick'))return;
  const pr=e.target.closest('[data-preset]');if(pr){st.preset=pr.dataset.preset;[st.hFrom,st.hTo]=presetRange(st.preset);render();return}
  if(e.target.id==='hGo'){const f=$('#hf').value,t=$('#ht').value;if(!f||!t||f>t){toast('조회 기간을 확인해 주세요.');return}st.hFrom=f;st.hTo=t;st.preset='';render();return}
  if(e.target.id==='hCsv'){historyCsv();return}
  const ub=e.target.closest('[data-u]');if(ub){changeUser(ub.dataset);return}
  if(e.target.id==='hCopy'){copyText(st._report||'');return}
  if(e.target.closest('#edBold')){edBold();return}
  if(e.target.id==='edReset'){edReset();return}
  if(e.target.id==='edAi'){aiPolish(e.target);return}
  const ar=e.target.closest('[data-airange]');if(ar){st.ai.range=ar.dataset.airange;render();return}
  const ap=e.target.closest('[data-aiq]');if(ap){aiAsk(ap.dataset.aiq);return}
  if(e.target.id==='aiSend'){aiAsk($('#aiQ').value);return}
  if(e.target.id==='aiNew'){st.ai.msgs=[];render();return}
  const ac=e.target.closest('[data-aicopy]');if(ac){copyText(st.ai.msgs[+ac.dataset.aicopy].text);return}
  const at=e.target.closest('[data-aitask]');if(at){aiToTasks(+at.dataset.aitask);return}
  if(e.target.id==='edAiUndo'){aiUndo();return}
  const mv=e.target.closest('.mv');if(mv){moveTask(+mv.closest('.task').dataset.id,+mv.dataset.mv);return}
  if(e.target.id==='cbAll'){const ns=[...document.querySelectorAll('[data-wkcat]')].map(x=>x.dataset.wkcat);setHide(ns,e.target.textContent==='모두 해제');return}
  if(e.target.id==='wkGo'){st.wk={y:+$('#wkY').value,m:+$('#wkM').value,from:+$('#wkF').value,to:+$('#wkT').value};render();return}
  if(e.target.id==='wkCsv'){weeklyCsv();return}
  if(e.target.id==='wkCopy'){weeklyCopy();return}
  if(e.target.id==='wkSend'){weeklySend();return}
  if(e.target.id==='wkSet'){openSettings();return}
});
$('#content').addEventListener('change',async e=>{
  if(e.target.id==='fCat'){st.cat=e.target.value;render();return}
  if(e.target.classList.contains('pick')){const id=+e.target.closest('.task').dataset.id;e.target.checked?st.sel.add(id):st.sel.delete(id);e.target.closest('.task').classList.toggle('picked',e.target.checked);syncBulk();return}
  const fm={fPri:'pri',fFrom:'from',fTo:'to',fSort:'sort'}[e.target.id];
  if(fm){st.f[fm]=e.target.value;if(st.f.from&&st.f.to&&st.f.from>st.f.to){toast('예정일 기간을 확인해 주세요.');return}render();return}
  if(e.target.dataset&&e.target.dataset.wkcat!==undefined){setHide([e.target.dataset.wkcat],!e.target.checked);return}
  // 주간보고 조회 조건: 바꾸기만 하고, [조회]를 눌러야 반영합니다
  if(e.target.id==='wkY'||e.target.id==='wkM'){ // 연월이 바뀌면 주차 목록만 새로 채움
    const ws=weeksOfMonth(+$('#wkY').value,+$('#wkM').value),o=w=>`<option value="${w.n}">${w.n}주차 (${fmt(iso(w.mon))}~${fmt(iso(w.sun))})</option>`;
    $('#wkF').innerHTML=$('#wkT').innerHTML=ws.map(o).join('');$('#wkF').value='1';$('#wkT').value='1';
  }
  if(e.target.id==='wkF'&&+$('#wkF').value>+$('#wkT').value)$('#wkT').value=$('#wkF').value;
  if(e.target.id==='wkT'&&+$('#wkT').value<+$('#wkF').value)$('#wkF').value=$('#wkT').value;
  if(/^wk[YMFT]$/.test(e.target.id)){const h=$('#wkHint');if(h)h.textContent='조회를 눌러 반영하세요.';return}
});
$('#sCancel').onclick=()=>$('#smask').classList.remove('on');
$('#sSave').onclick=saveSettings;
$('#tabbar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;st.view=b.dataset.view;st.cat='';render();$('main').scrollTop=0});
$('#content').addEventListener('keydown',e=>{if(e.target.id==='fq'&&e.key==='Enter'){clearTimeout(st._qt);searchNow(e.target.value)}});
// 검색: 입력하면 잠시 뒤 바로 조회하고, 입력칸 포커스는 유지합니다
async function searchNow(v){st.q=v.trim();await render();const i=$('#fq');if(i){i.focus();const n=i.value.length;i.setSelectionRange(n,n)}}
$('#content').addEventListener('input',e=>{if(e.target.id!=='fq')return;clearTimeout(st._qt);const v=e.target.value;st._qt=setTimeout(()=>searchNow(v),300)});
$('#mCancel').onclick=closeModal;
$('#mask').addEventListener('mousedown',e=>{if(e.target.id==='mask')closeModal()});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('#mask').classList.contains('on'))closeModal();else ['#amask','#gmask','#smask'].forEach(m=>$(m).classList.remove('on'))});
$('#mSave').onclick=async()=>{
  try{await api('PUT',`/api/tasks/${st.editId}`,{title:$('#mTitle').value,memo:$('#mMemo').value,due_date:$('#mDate').value,due_time:$('#mTime').value,
    priority:$('#mPri').value,category:$('#mCat').value,repeat:$('#mRep').value});
    closeModal();toast('저장했습니다.');render();
  }catch(err){toast(err.message)}
};
$('#mDel').onclick=async()=>{
  if(!confirm('이 업무를 삭제할까요? 삭제하면 되돌릴 수 없습니다.'))return;
  try{await api('DELETE',`/api/tasks/${st.editId}`);closeModal();toast('삭제했습니다.');render()}catch(err){toast(err.message)}
};
/* ---------- 편집기 / 예정일 옮기기 ---------- */
$('#content').addEventListener('input',e=>{
  if(e.target.id!=='ed')return;
  if(e.inputType==='insertParagraph'){ // 굵은 제목 줄에서 Enter: 새 빈 줄은 보통 글씨
    let n=getSelection().anchorNode;while(n&&n.parentNode!==e.target)n=n.parentNode;
    if(n&&n.classList&&!n.textContent)n.classList.remove('bd');
  }
  edChanged();
});
$('#content').addEventListener('paste',e=>{ // 서식 없이 글자만 붙여넣기
  if(!e.target.closest('#ed'))return;e.preventDefault();
  (e.clipboardData.getData('text/plain')||'').replace(/\r/g,'').split('\n').forEach((x,i)=>{if(i)document.execCommand('insertParagraph');if(x)document.execCommand('insertText',false,x)});
});
$('#content').addEventListener('drop',e=>{if(e.target.closest('#ed'))e.preventDefault()});
$('#content').addEventListener('mousedown',e=>{if(e.target.closest('#edBold'))e.preventDefault()});
$('#content').addEventListener('keydown',e=>{
  if(e.target.id==='ed'&&(e.ctrlKey||e.metaKey)&&['b','i','u'].includes(e.key.toLowerCase())){e.preventDefault();if(e.key.toLowerCase()==='b')edBold();return}
  if(e.target.id==='aiQ'&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();aiAsk(e.target.value);return}
  if(e.key==='Enter'&&e.target.classList.contains('tt'))openModal(+e.target.closest('.task').dataset.id);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushDraft()});
window.addEventListener('beforeunload',e=>{if(Object.keys(st.unsaved).length){flushDraft();e.preventDefault()}});
async function moveTask(id,n){
  const t=cache.get(id);if(!t)return;
  const d=n?iso(addDays(parse(t.due_date),n)):today();
  try{await api('PUT',`/api/tasks/${id}`,{due_date:d});toast(`예정일을 ${fmt(d)}로 옮겼습니다.`);render()}catch(e){toast(e.message)}
}
function quickPreview(){
  const el=$('#qp'),v=$('#qTitle').value.trim();
  if(!v){el.hidden=true;st.qRaw=false;return}
  if(st.qRaw){el.hidden=false;el.innerHTML='입력한 글 그대로 등록합니다. <button type="button" id="qpOn">자동 인식 켜기</button>';return}
  const r=parseQuick(v,st.cats),c=[];
  if(r.due_date)c.push(`<span class="pc">예정일 ${fmt(r.due_date)}</span>`);
  if(r.due_time)c.push(`<span class="pc">시간 ${r.due_time}</span>`);
  if(r.category)c.push(`<span class="pc">분류 ${esc(r.category)}${st.cats&&!st.cats.includes(r.category)?' (새 분류)':''}</span>`);
  if(r.priority)c.push(`<span class="pc">우선순위 ${PRI[r.priority]}</span>`);
  if(r.memo)c.push(`<span class="pc">메모 ${esc(r.memo.slice(0,30))}${r.memo.length>30?'…':''}</span>`);
  if(!c.length){el.hidden=true;return}
  el.hidden=false;el.innerHTML=`<span class="pl">자동 인식</span>${c.join('')}<span class="pt">업무: ${esc(r.title)}</span><button type="button" id="qpOff">원문 그대로 등록</button>`;
}
$('#qTitle').addEventListener('input',quickPreview);
$('#qTitle').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.shiftKey){e.preventDefault();st.qOpen=true;$('#quick').requestSubmit()}});
$('#qp').addEventListener('click',e=>{if(e.target.id==='qpOff'){st.qRaw=true;quickPreview();$('#qTitle').focus()}if(e.target.id==='qpOn'){st.qRaw=false;quickPreview();$('#qTitle').focus()}});
// 단축키: N 새 업무, / 검색
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const t=e.target;if(t.closest&&t.closest('input,textarea,select,[contenteditable="true"]'))return;
  if(document.querySelector('.mask.on'))return;
  if(e.key==='n'||e.key==='N'||e.key==='ㅜ'){
    e.preventDefault();if($('#quick').style.display==='none'){st.view='today';st.cat='';render().then(()=>$('#qTitle').focus())}else{$('#qTitle').focus();$('#quick').scrollIntoView({block:'nearest'})}
  }
  if(e.key==='/'){e.preventDefault();if(st.view!=='all'){st.view='all';st.cat='';render().then(()=>$('#fq')?.focus())}else $('#fq')?.focus()}
});
$('#qd').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const k=b.dataset.qd,n=new Date(),mon=mondayOf(n);
  $('#qDate').value=k===''?'':k==='fri'?iso(addDays(mon,n.getDay()===6||n.getDay()===0?11:4)):k==='mon'?iso(addDays(mon,7)):iso(addDays(n,+k));
  $('#qTitle').focus();
});

/* ---------- 예정일 알림 ---------- */
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
let boot='';
async function showAlert(force){
  try{
    const cfg=st.cfg=await get('/api/settings'),days=cfg.alert_days??3;
    if(!force){
      const run=boot+'|'+today();
      if(days<0||store.get('mytask_mute')===today()||store.get('mytask_alert')===run)return;
      if($('#mask').classList.contains('on'))return; // 수정 중에는 방해하지 않음
      store.set('mytask_alert',run);
    }
    const n=Math.max(days,0),list=keep(await get('/api/tasks',{done:0,from:today(),to:iso(addDays(new Date(),n))}));
    const over=await get('/api/tasks',{overdue:1});
    if(!list.length&&!force)return;
    $('#aTitle').textContent=list.length?`예정일이 다가온 업무 ${list.length}건`:'예정일이 다가온 업무가 없습니다';
    $('#aSub').innerHTML=(n?`오늘부터 ${n}일 뒤(${fmt(iso(addDays(new Date(),n)))})까지의 업무입니다.`:'오늘이 예정일인 업무입니다.')+(over.length?` <button class="lnk" id="aOver">지연된 업무 ${over.length}건도 있습니다</button>`:'');
    $('#aList').innerHTML=list.length?`<div class="sheet">${list.map(t=>taskRow(t)).join('')}</div>`:'';
    $('#aMute').checked=store.get('mytask_mute')===today();
    $('#amask').classList.add('on');$('#aOk').focus();
  }catch(e){if(force)toast(e.message)}
}
function closeAlert(){if($('#aMute').checked)store.set('mytask_mute',today());else if(store.get('mytask_mute')===today())store.set('mytask_mute','');$('#amask').classList.remove('on')}
$('#bell').onclick=()=>showAlert(true);$('#aOk').onclick=closeAlert;
$('#amask').addEventListener('click',async e=>{
  if(e.target.id==='aOver'){closeAlert();st.view='today';render();return}
  const row=e.target.closest('.task');if(!row)return;const id=+row.dataset.id;
  if(e.target.closest('.mv')){await moveTask(id,1);showAlert(true);return}
  if(e.target.closest('.tt')){closeAlert();openModal(id)}
});
$('#amask').addEventListener('change',async e=>{
  if(!e.target.classList.contains('chk'))return;
  const row=e.target.closest('.task');
  try{const t=await api('POST',`/api/tasks/${row.dataset.id}/toggle`);row.classList.toggle('done',!!t.done);toast(t.done?'완료했습니다.':'완료를 취소했습니다.');render()}catch(err){toast(err.message)}
});

/* ---------- 설정과 백업 ---------- */
async function openCfg(){
  try{st.cfg=await get('/api/settings');const v=String(st.cfg.alert_days??3),s=$('#gDays');
    if(![...s.options].some(o=>o.value===v))s.add(new Option(v+'일 전부터',v));
    s.value=v;$('#gmask').classList.add('on')}catch(e){toast(e.message)}
}
$('#openCfgS').onclick=openCfg;$('#openCfgM').onclick=openCfg;
$('#gCancel').onclick=()=>$('#gmask').classList.remove('on');
$('#gSave').onclick=async()=>{try{st.cfg=await api('PUT','/api/settings',{alert_days:+$('#gDays').value});$('#gmask').classList.remove('on');toast('설정을 저장했습니다.');render()}catch(e){toast(e.message)}};

$('#gBackup').onclick=async()=>{try{await flushDraft();saveFile(JSON.stringify(await backend.backup()),`업무관리_백업_${today().replace(/-/g,'')}.json`);toast('백업 파일을 받았습니다.')}catch(e){toast(backend.msg(e))}};
$('#gFile').onchange=async e=>{
  const f=e.target.files[0],m=$('#gFileMsg');if(!f)return;
  try{m.textContent='파일을 읽는 중입니다…';const d=await backend.readFile(f);
    if(!confirm(`업무 ${d.tasks.length}건을 내 계정으로 가져올까요?`)){m.textContent='가져오기를 취소했습니다.';return}
    m.textContent='가져오는 중입니다…';const r=await backend.importData(d);
    m.textContent=`업무 ${r.added}건, 주간보고 수정본 ${r.drafts}건을 가져왔습니다.`+(r.skipped?` 이미 있는 업무 ${r.skipped}건은 건너뛰었습니다.`:'');render();
  }catch(x){m.textContent=backend.msg(x)}finally{e.target.value=''}
};

/* ---------- 사용자 관리 (관리자) ---------- */
const UST={pending:'승인 대기',active:'사용 중',blocked:'사용 중지'};
async function vUsers(){
  setHead('사용자 관리','');
  const l=await backend.users(),dt=s=>s?iso(new Date(s)):'-';
  setPending(l);
  $('#content').innerHTML=`<p class="info" style="margin:0 0 12px;font-size:13px">새로 가입한 사람은 승인해야 쓸 수 있습니다. 각자의 업무는 본인만 볼 수 있고, 이 화면에서는 관리자에게도 보이지 않습니다.</p>
  <div class="tw"><table class="xl"><tr><th>이름</th><th>이메일</th><th>권한</th><th>상태</th><th>가입일</th><th>최근 로그인</th><th>관리</th></tr>
  ${l.map(u=>{const me=u.id===backend.uid,bt=(r,s,t,c='')=>`<button class="btn ${c}" data-u="${u.id}" data-r="${r}" data-s="${s}" data-n="${esc(u.name||u.email)}" data-t="${t}">${t}</button>`;
    return `<tr><td class="tk">${esc(u.name||'-')}</td><td>${esc(u.email)}</td><td class="c">${u.role==='admin'?'관리자':'일반'}</td><td class="c st-${u.status}">${UST[u.status]}</td><td class="c">${dt(u.created_at)}</td><td class="c">${dt(u.last_sign_in_at)}</td>
    <td><div class="uacts">${me?'<span class="info" style="margin:0">본인</span>':u.status==='pending'?bt('user','active','승인','pri')+bt('user','blocked','거절'):u.status==='blocked'?bt(u.role,'active','다시 사용'):(u.role==='admin'?bt('user','active','일반으로 변경'):bt('admin','active','관리자로 변경'))+bt(u.role,'blocked','사용 중지','danger')}</div></td></tr>`}).join('')}</table></div>`;
}
function setPending(l){const n=l.filter(u=>u.status==='pending').length;$('#cUsers').textContent=n?`대기 ${n}`:'';$('#cUsers').classList.toggle('red',n>0)}
async function changeUser(d){
  if(d.t!=='승인'&&!confirm(`${d.n}님: ${d.t}\n계속할까요?`))return;
  try{await backend.setUser(d.u,d.r,d.s);toast(`${d.n}님의 상태를 바꿨습니다.`);render()}catch(e){toast(backend.msg(e))}
}
$('#gUsers').onclick=()=>{$('#gmask').classList.remove('on');st.view='users';render()};

/* ---------- 로그인 ---------- */
const MODE={
  login:{msg:'이메일과 비밀번호로 로그인하세요.',f:['fMail','fPw'],go:'로그인',links:[['signup','처음이신가요? 가입'],['forgot','비밀번호 찾기']]},
  signup:{msg:'가입하면 관리자가 승인한 뒤 쓸 수 있습니다.',f:['fName','fMail','fPw','fPw2'],go:'가입',links:[['login','로그인으로 돌아가기']]},
  forgot:{msg:'가입한 이메일로 비밀번호 재설정 링크를 보냅니다.',f:['fMail'],go:'재설정 메일 보내기',links:[['login','로그인으로 돌아가기']]},
  newpw:{msg:'새 비밀번호를 정해 주세요.',f:['fPw','fPw2'],go:'비밀번호 저장',links:[]}
};
let mode='',started=false;
function screen(m){
  mode=m;const M=MODE[m];document.body.classList.add('out');$('#aWait').hidden=true;$('#aFields').hidden=false;
  $('#aMsg').textContent=M.msg;$('#aErr').textContent='';$('#auPw').value=$('#auPw2').value='';
  ['fName','fMail','fPw','fPw2'].forEach(f=>$('#'+f).hidden=!M.f.includes(f));
  $('#lPw').textContent=m==='login'?'비밀번호':'새 비밀번호 (8자 이상)';$('#auPw').autocomplete=m==='login'?'current-password':'new-password';
  $('#auGo').textContent=M.go;$('#aLinks').innerHTML=M.links.map(([k,t])=>`<button type="button" class="lk" data-m="${k}">${t}</button>`).join('');
}
function notice(t,wait){document.body.classList.add('out');$('#aMsg').textContent=t;$('#aFields').hidden=true;$('#aWait').hidden=!wait}
$('#aLinks').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(b)screen(b.dataset.m)});
$('#aForm').addEventListener('submit',async e=>{
  e.preventDefault();const A=backend.sb.auth,F=MODE[mode].f,mail=$('#auMail').value.trim(),pw=$('#auPw').value,err=t=>$('#aErr').textContent=t,m0=mode;
  if(F.includes('fName')&&!$('#auName').value.trim())return err('이름을 입력해 주세요.');
  if(F.includes('fMail')&&!/^\S+@\S+\.\S+$/.test(mail))return err('이메일 주소를 확인해 주세요.');
  if(F.includes('fPw')&&!pw)return err('비밀번호를 입력해 주세요.');
  if(F.includes('fPw2')){if(pw.length<8)return err('비밀번호는 8자 이상으로 정해 주세요.');if(pw!==$('#auPw2').value)return err('두 비밀번호가 다릅니다.')}
  err('');$('#auGo').disabled=true;const back=location.href.split(/[?#]/)[0];
  try{
    let r;
    if(m0==='login')r=await A.signInWithPassword({email:mail,password:pw});
    if(m0==='signup')r=await A.signUp({email:mail,password:pw,options:{data:{name:$('#auName').value.trim()},emailRedirectTo:back}});
    if(m0==='forgot')r=await A.resetPasswordForEmail(mail,{redirectTo:back});
    if(m0==='newpw')r=await A.updateUser({password:pw});
    if(r.error)throw r.error;
    if(m0==='forgot'){screen('login');$('#aMsg').textContent='메일을 보냈습니다. 받은 메일의 링크를 눌러 주세요.';return}
    if(m0==='signup'&&!r.data.session){screen('login');$('#aMsg').textContent='확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해 주세요.';return}
    if(m0==='newpw'){history.replaceState(null,'',back);toast('비밀번호를 저장했습니다.')}
    await enter();
  }catch(x){err(backend.msg(x))}finally{$('#auGo').disabled=false}
});
async function enter(){
  const {data:{session}}=await backend.sb.auth.getSession();
  if(!session){screen('login');return}
  backend.uid=session.user.id;
  let me;try{me=await backend.me()}catch(e){notice(backend.msg(e),true);return}
  if(!me){notice('사용자 정보가 없습니다. Supabase에서 schema.sql을 실행했는지 확인해 주세요.',true);return}
  if(me.status!=='active'){notice(me.status==='pending'?`${me.name||me.email}님, 가입이 접수되었습니다.\n관리자가 승인하면 쓸 수 있습니다.`:'사용이 중지된 계정입니다. 관리자에게 문의해 주세요.',true);return}
  const adm=me.role==='admin';$('#who').textContent=$('#gWho').textContent=`${me.name||me.email}${adm?' (관리자)':''}`;
  $('#navUsers').hidden=$('#gUsers').hidden=!adm;document.body.classList.remove('out');
  if(started){render();return}started=true;
  try{boot=sessionStorage.getItem('mytask_boot')||'';if(!boot){boot=String(Date.now());sessionStorage.setItem('mytask_boot',boot)}}catch(e){boot='1'}
  await render();showAlert();if(adm)backend.users().then(setPending).catch(()=>{});
}
async function logout(){await flushDraft();if(Object.keys(st.unsaved).length&&!confirm('저장하지 못한 주간보고 수정 내용이 있습니다. 그래도 로그아웃할까요?'))return;st.unsaved={};await backend.sb.auth.signOut({scope:'local'});location.reload()}
$('#outS').onclick=$('#gOut').onclick=$('#auOut').onclick=logout;$('#auRe').onclick=enter;
$('#gPw').onclick=()=>{$('#gmask').classList.remove('on');screen('newpw');$('#aLinks').innerHTML='<button type="button" class="lk" id="pwX">취소</button>';$('#pwX').onclick=()=>enter()};
if(window.top!==window.self)notice('다른 사이트 안에서는 열 수 없습니다.');
else if(backend.problem)notice(backend.problem);
else{
  let rec=backend.recovery;
  backend.sb.auth.onAuthStateChange((ev)=>{
    if(ev==='PASSWORD_RECOVERY'){rec=true;setTimeout(()=>screen('newpw'),0)}
    if(ev==='SIGNED_OUT'&&started)location.reload();
  });
  backend.sb.auth.getSession().then(({data})=>rec&&data.session?screen('newpw'):enter());
}
// 자정이 지나면 날짜 갱신
let lastDay=today();setInterval(()=>{if(started&&today()!==lastDay){lastDay=today();render().then(()=>showAlert())}},60000);
