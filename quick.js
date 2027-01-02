/* 빠른 입력 자동 인식: 문장 속 날짜·시간·분류·우선순위·메모를 찾아 칸을 채웁니다.
   예) "내일 오후 3시 AR 리뷰 #JP ERP !높음 // 재무팀 요청" */
(function(g){
  const pad=n=>String(n).padStart(2,'0');
  const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const add=(d,n)=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()+n);return x};
  const DOW='일월화수목금토';
  const P='(?:까지|에|부터|중|엔|에는)?';
  const END='(?=\\s)';
  function parseQuick(text,cats,base){
    const now=base||new Date(),t0=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const mon=add(t0,-((t0.getDay()+6)%7));
    const r={};let s=' '+String(text||'').replace(/\s+/g,' ')+' ';
    const take=(re,fn)=>{if(!re.test(s))return;s=s.replace(re,(...a)=>{const v=fn(...a);return v===false?a[0]:' '})};
    // 메모: " // " 뒤의 글
    take(/\s\/\/\s?(.*)$/,(m,x)=>{if(!x.trim())return false;r.memo=x.trim()});
    // 분류: #분류 (등록된 분류 이름은 띄어쓰기가 있어도 인식)
    const low=s.toLowerCase();
    const known=(cats||[]).slice().sort((a,b)=>b.length-a.length).find(c=>{const i=low.indexOf(' #'+c.toLowerCase());return i>=0&&/\s/.test(s[i+2+c.length]||' ')});
    if(known){const i=low.indexOf(' #'+known.toLowerCase());r.category=known;s=s.slice(0,i)+' '+s.slice(i+2+known.length)}
    else take(/\s#(\S+)/,(m,x)=>{r.category=x});
    // 우선순위: !높음 !긴급 !1 / !보통 / !낮음
    take(new RegExp('\\s!(높음|긴급|중요|상|1|보통|중|2|낮음|하|3)'+END),(m,x)=>{r.priority=/높음|긴급|중요|상|1/.test(x)?1:/낮음|하|3/.test(x)?3:2});
    // 날짜
    const setD=d=>{r.due_date=iso(d)};
    const md=(m,d)=>{m=+m;d=+d;if(m<1||m>12||d<1||d>31)return false;let x=new Date(t0.getFullYear(),m-1,d);if(x.getMonth()!==m-1)return false;if(x<add(t0,-30))x=new Date(t0.getFullYear()+1,m-1,d);setD(x)};
    const rules=[
      [new RegExp('\\s(\\d{4})[-.](\\d{1,2})[-.](\\d{1,2})'+P+END),(m,y,a,b)=>{const x=new Date(+y,+a-1,+b);if(x.getMonth()!==+a-1)return false;setD(x)}],
      [new RegExp('\\s(\\d{1,2})\\s?월\\s?(\\d{1,2})\\s?일'+P+END),(m,a,b)=>md(a,b)],
      [new RegExp('\\s(\\d{1,2})/(\\d{1,2})'+P+END),(m,a,b)=>md(a,b)],
      [new RegExp('\\s(오늘|금일|내일|명일|모레|글피)'+P+END),(m,w)=>setD(add(t0,{오늘:0,금일:0,내일:1,명일:1,모레:2,글피:3}[w]))],
      [new RegExp('\\s(이번|금|다음|담|다다음)\\s?주\\s?([일월화수목금토])(?:요일)?'+P+END),(m,w,d)=>setD(add(mon,({이번:0,금:0,다음:7,담:7,다다음:14}[w])+(DOW.indexOf(d)+6)%7))],
      [new RegExp('\\s(다음|담|다다음)\\s?주'+P+END),(m,w)=>setD(add(mon,w==='다다음'?14:7))],
      [new RegExp('\\s([일월화수목금토])요일'+P+END),(m,d)=>setD(add(t0,(DOW.indexOf(d)-t0.getDay()+7)%7))],
      [new RegExp('\\s(\\d{1,2})\\s?(일|주)\\s?(후|뒤)'+P+END),(m,n,u)=>setD(add(t0,+n*(u==='주'?7:1)))],
    ];
    for(const [re,fn] of rules){if(r.due_date)break;take(re,fn)}
    // 시간: 오후 3시, 15시 30분, 3시 반, 15:30
    const setT=(h,mi,ap)=>{h=+h;mi=+(mi||0);if(ap==='오후'||ap==='저녁'||ap==='밤'){if(h<12)h+=12}else if(ap==='오전'||ap==='아침'){if(h===12)h=0}else if(h>=1&&h<=7)h+=12;
      if(h>23||mi>59)return false;r.due_time=`${pad(h)}:${pad(mi)}`};
    take(new RegExp('\\s(?:(오전|오후|저녁|아침|밤)\\s?)?(\\d{1,2})\\s?시(?:\\s?(\\d{1,2})\\s?분|\\s?(반))?'+P+END),(m,ap,h,mi,half)=>setT(h,half?30:mi,ap));
    if(!r.due_time)take(new RegExp('\\s(?:(오전|오후)\\s?)?([01]?\\d|2[0-3]):([0-5]\\d)'+P+END),(m,ap,h,mi)=>setT(h,mi,ap||'24'));
    const title=s.replace(/\s+/g,' ').trim();
    r.title=title||String(text||'').trim();
    return r;
  }
  g.parseQuick=parseQuick;
  if(typeof module!=='undefined')module.exports=parseQuick;
})(typeof window!=='undefined'?window:globalThis);
