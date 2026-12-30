// Duck flight radar for the TV board. Reads public NWS Level II scans from Fort Polk, keeps birds, drops rain and
// ground clutter, and writes one small picture per scan. Runs on GitHub Actions. No packages to install.
const fs=require('fs'),zlib=require('zlib'),path=require('path');let done;
globalThis.self=globalThis;globalThis.postMessage=m=>done(m);const NB=Buffer;
(0,eval)(fs.readFileSync(path.join(__dirname,'decoder.js'),'utf8'));
const OUT=process.argv[2]||'out',NOW=+process.argv[3]||Date.now(),B='https://unidata-nexrad-level2.s3.amazonaws.com/',M=6e4;
const COL=[[0,0,0],[253,230,138],[251,191,36],[249,115,22],[226,60,44],[205,60,130]],W=509,H=556,SW=382,SH=417;
// Minutes from sunrise or sunset. SHOW is what the TV plays, from before the first birds lift until they are down. READ is what gets scored:
// ten winters of ranks were built on it, and a wider one scored no better (tested Dec 29, 2026).
const SHOW={m:[-86,0],e:[10,100]},READ={m:[-62,-17],e:[16,80]};
const T=new Int32Array(256).map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n});
const crc=b=>{let c=-1;for(const x of b)c=T[(c^x)&255]^(c>>>8);return (c^-1)>>>0};
const chunk=(t,d)=>{const o=NB.alloc(12+d.length);o.writeUInt32BE(d.length,0);o.write(t,4,'latin1');d.copy(o,8);o.writeUInt32BE(crc(o.subarray(4,8+d.length)),8+d.length);return o};
// Stored at three quarters size, still finer than the radar's own detail, so the longer flight fits in the TV's memory
const png=g=>{const h=NB.alloc(13);h.writeUInt32BE(SW,0);h.writeUInt32BE(SH,4);h[8]=8;h[9]=6;const r=NB.alloc((SW*4+1)*SH);for(let y=0;y<SH;y++)for(let x=0;x<SW;x++){const k=g[Math.floor((y+.5)*H/SH)*W+Math.floor((x+.5)*W/SW)];if(k){const o=y*(SW*4+1)+1+x*4;r[o]=COL[k][0];r[o+1]=COL[k][1];r[o+2]=COL[k][2];r[o+3]=255}}
 return NB.concat([NB.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',zlib.deflateSync(r,{level:9})),chunk('IEND',NB.alloc(0))])};
// Smooth temperature colors from airport readings, drawn small; the TV stretches it to fit.
const RAMP=[[0,[92,48,140]],[20,[70,66,170]],[32,[44,104,190]],[42,[36,146,176]],[52,[46,150,104]],[62,[150,160,58]],[72,[206,150,44]],[82,[208,98,42]],[95,[186,44,50]]];
const hue=f=>{let i=1;while(i<RAMP.length-1&&f>RAMP[i][0])i++;const [a,p]=RAMP[i-1],[b,q]=RAMP[i],k=Math.max(0,Math.min(1,(f-a)/(b-a)));return p.map((v,j)=>Math.round((v+(q[j]-v)*k)*.72))};
const CITY=[['Alexandria',31.31,-92.44],['Baton Rouge',30.45,-91.15],['Shreveport',32.51,-93.75],['Jackson',32.3,-90.18],['Lafayette',30.22,-92.02],['Monroe',32.51,-92.12],['Lake Charles',30.23,-93.22],['Natchez',31.56,-91.4],['Lufkin',31.34,-94.73],['Camp',31.095,-92.069]];   // Marksville airport, close enough for the number on the map
async function temps(old){if(old&&NOW/1000-old.t<900&&fs.existsSync(`${OUT}/${old.f}`))return old;const S=[];let newest=0;
 for(const n of ['LA','MS','TX','AR','AL','OK'])try{for(const x of (await(await get('https://mesonet.agron.iastate.edu/api/1/currents.json?network='+n+'_ASOS')).json()).data){const t=Math.min(Date.parse(x.utc_valid),NOW);if(x.tmpf==null||!(NOW-t<100*M)||x.lat<26.5||x.lat>36||x.lon<-98||x.lon>-86)continue;S.push([x.lat,x.lon,x.tmpf]);newest=Math.max(newest,t)}}catch(e){console.log(String(e))}
 if(S.length<40)return old;const near=(la,lo,s)=>{const w=[];let a=0,b=0;for(const [y,x,v] of S){const d=((y-la)**2+((x-lo)*Math.cos(la*Math.PI/180))**2)/(s*s);if(d<30){const k=Math.exp(-d/2)+1e-5/(1+d);a+=k*v;b+=k}else{const k=1e-5/(1+d);a+=k*v;b+=k}}return a/b};
 // drop readings far from their neighbors
 for(let i=S.length-1;i>=0;i--){const [y,x,v]=S.splice(i,1)[0];if(Math.abs(near(y,x,.6)-v)<9)S.splice(i,0,[y,x,v])}
 const w=155,h=153,R=32768,X0=7695.4044,Y0=13070.3876,r=NB.alloc((w*3+1)*h);
 for(let j=0;j<h;j++){const la=Math.atan(Math.sinh(Math.PI*(1-2*(Y0+(j+.5)*4)/R)))*180/Math.PI;for(let i=0;i<w;i++){const c=hue(near(la,(X0+(i+.5)*4)/R*360-180,.42)),o=j*(w*3+1)+1+i*3;r[o]=c[0];r[o+1]=c[1];r[o+2]=c[2]}}
 const H=NB.alloc(13);H.writeUInt32BE(w,0);H.writeUInt32BE(h,4);H[8]=8;H[9]=2;const f=`t${Math.round(NOW/1000)}.png`;
 fs.writeFileSync(`${OUT}/${f}`,NB.concat([NB.from([137,80,78,71,13,10,26,10]),chunk('IHDR',H),chunk('IDAT',zlib.deflateSync(r,{level:9})),chunk('IEND',NB.alloc(0))]));
 return {t:Math.round(newest/1000),f,n:S.length,c:Object.fromEntries(CITY.map(([n,a,o])=>[n,Math.round(near(a,o,.18))]))}}
const day=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
const plus=(d,n)=>new Date(Date.parse(d+'T12:00Z')+n*864e5).toISOString().slice(0,10);
function sun(d,rise,la=31.1,lo=-92){const Y=+d.slice(0,4),N=Math.round((Date.parse(d+'T00:00Z')-Date.UTC(Y,0,1))/864e5)+1,g=2*Math.PI/365*(N-1+.75),r=Math.PI/180;
 const eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g)),de=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g);
 const ha=Math.acos(Math.cos(90.833*r)/(Math.cos(la*r)*Math.cos(de))-Math.tan(la*r)*Math.tan(de))/r;return Date.parse(d+'T00:00Z')+(720-4*lo-eq+(rise?-4*ha:4*ha))*M}
// One reading per flight for each area: the highest scan, ranked against ten winters of clear December and January days (ranks.json).
// Grand Cote's evening also carries what the next clear dawn did after evenings like it. Rain, haze or missing scans: no rank.
const AREA=['Grand Cote','Spring Bayou','Catahoula Lake','Duck Lake','Dewey Wills'],RK=JSON.parse(fs.readFileSync(path.join(__dirname,'ranks.json')));
const rank=(k,a,v)=>{const b=RK[k=='m'?'am':'pm'][a],x=+(+v).toPrecision(3);return Math.floor(100*b.filter(y=>y<x).length/b.length+.5)};
const mid=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n%2?s[n>>1]:(s[n/2-1]+s[n/2])/2};
function reading(k,fr,done){const f=fr.filter(x=>x.v);if(!f.length)return null;const top=AREA.map((_,i)=>Math.max(...f.map(x=>x.v[i]))),haze=Math.max(...f.map(x=>x.z)),rain=f.map(x=>x.q);
 const ok=f.length>=(k=='m'?3:4)&&haze<20&&(k=='m'?mid(rain)<=4:Math.max(...rain)<=3),o={done:done?1:0,ok:ok?1:0,haze,scans:f.length,peak:Object.fromEntries(AREA.map((a,i)=>[a,top[i]]))};
 if(ok){o.rank=Object.fromEntries(AREA.map((a,i)=>[a,rank(k,a,top[i])]));if(k=='e'){const i=RK.odds.cuts.findIndex(c=>top[0]<c),j=i<0?RK.odds.cuts.length:i;o.odds={busy:RK.odds.busy[j],top:RK.odds.top[j],n:RK.odds.n[j]}}}return o}
// TV apps before 1.9 only show the words after "Most birds over", so the last scans of a finished flight carry the reading there. Newer ones use w and r.
function words(k,fr,r){for(const f of fr)f.a=f.w;if(!r||!r.done||!r.ok)return;const g=r.peak['Grand Cote'],n=g<10?g.toFixed(1):String(Math.round(g));
 for(const f of fr.slice(-2)){const at=f.w||'no one area',far=at.replace(' Lake','')+'. Grand Cote ';f.a=k=='m'?(at=='Grand Cote'?'Grand Cote, beat ':far+'beat ')+r.rank['Grand Cote']+' of 100'+(at=='Grand Cote'?' dawns':''):(at=='Grand Cote'?'Grand Cote, read ':far+'read ')+n}}
// The outlook: how busy the next dawn should be, area by area, and how each call turned out (outlook.js). Its record is log.json, kept with the pictures.
const O=require('./outlook.js');
const xs=r=>O.NAMES.map(n=>r.area[n]);
async function read(key){const buf=await(await get(B+key,{headers:{Range:'bytes=0-3200000'}})).arrayBuffer();let r;done=x=>r=x;self.onmessage({data:{id:key,buf}});if(r.err)throw Error(r.err);return r}
async function list(a,b){const keys=[];for(const u of new Set([a,b].map(x=>new Date(x).toISOString().slice(0,10).replace(/-/g,'/')))){const x=await(await get(`${B}?list-type=2&prefix=${u}/KPOE/&max-keys=1000`)).text();for(const m of x.matchAll(/<Key>([^<]*?(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)_V0\d)<\/Key>/g)){const q=Date.UTC(m[2],m[3]-1,m[4],m[5],m[6],m[7]);if(q>=a&&q<=b)keys.push([q,m[1]])}}return keys.sort((x,y)=>x[0]-y[0])}
async function grab(a,b,have=[]){const o=[];for(const [q,key] of await list(a,b)){const t=Math.round(q/1000),h=have.find(f=>f.t==t&&f.x);if(h){o.push({t,x:h.x,z:h.z,q:h.q});continue}try{const r=await read(key);o.push({t,x:xs(r),z:r.haze,q:r.rain})}catch(e){console.log('skip',key,String(e))}}return o}
// wind at 6 AM, about 300 ft up, for the last few days and the next two
async function winds(){try{const h=(await(await get('https://api.open-meteo.com/v1/forecast?latitude=31.1&longitude=-92.05&hourly=wind_speed_100m&past_days=3&forecast_days=3&timezone=Etc%2FGMT%2B6&wind_speed_unit=mph')).json()).hourly,o={};h.time.forEach((t,i)=>{if(t.endsWith('T06:00')&&h.wind_speed_100m[i]!=null)o[t.slice(0,10)]=h.wind_speed_100m[i]});return o}catch(e){console.log('wind',String(e));return {}}}
async function outlook(idx){const td=day(NOW);if(!/-(12|01)-/.test(td))return null;let L={rows:{},calls:{}};const F=OUT+'/log.json';if(fs.existsSync(F))L=JSON.parse(fs.readFileSync(F));
 const rows={...O.H.days};for(const [d,r] of Object.entries(L.rows))rows[d]={...rows[d],...r};let W;const wind=async d=>{W=W||await winds();return W[d]};
 const put=(d,o)=>{L.rows[d]={...L.rows[d],...o};rows[d]={...rows[d],...o}},T0=Object.keys(O.H.days).sort().pop();
 const evening=(d,sc)=>{const s=sc.filter(f=>f.t*1000>=sun(d,false)+16*M&&f.t*1000<=sun(d,false)+80*M),[e,eq]=O.sum(s,4);put(d,{e,eq})};
 const morning=async(d,sc)=>{const s=sun(d,true),w=(a,b)=>sc.filter(f=>f.t*1000>=s+a*M&&f.t*1000<=s+b*M),[x,dq]=O.sum(w(-62,-17),3),[l,lq]=O.sum(w(-30,0),3),v=await wind(d);put(d,{d:x,dq,l,lq,...(v==null?{}:{w:v})})};
 // days a run was missed, two at a time
 let n=0;for(let d=T0;d<=td&&n<2;d=plus(d,1)){if(!('eq' in (rows[d]||{}))&&NOW>sun(d,false)+95*M&&idx.e?.day!=d){n++;evening(d,await grab(sun(d,false)+16*M,sun(d,false)+80*M))}
  if(!('lq' in (rows[d]||{}))&&!('dq' in (rows[d]||{}))&&NOW>sun(d,true)+13*M&&idx.m?.day!=d){n++;await morning(d,await grab(sun(d,true)-62*M,sun(d,true)))}}
 const e=idx.e,m=idx.m;
 if(e&&e.day>=T0&&!('eq' in (rows[e.day]||{}))&&NOW>sun(e.day,false)+93*M)evening(e.day,e.frames);
 if(m&&m.day>T0&&!('lq' in (rows[m.day]||{}))&&NOW>sun(m.day,true)+13*M)await morning(m.day,m.frames);
 // the call for the next dawn, made once and never changed. One made after that dawn's flight began is marked late and not scored
 const eves=Object.keys(rows).filter(d=>'eq' in rows[d]).sort(),eve=eves[eves.length-1],nx=plus(eve,1);
 if(rows[eve].eq>0&&!L.calls[nx]&&nx<=O.LAST){const c=O.call(rows,nx,await wind(nx),NOW,NOW>sun(nx,true)-62*M);if(c)L.calls[nx]=c}
 for(const [d,c] of Object.entries(L.calls))O.grade(rows,c,d);
 fs.writeFileSync(F,JSON.stringify(L));return O.show(rows,L.calls,eve)}
const get=async(u,o)=>{for(let i=0;;i++)try{const r=await fetch(u,o);if(!r.ok)throw Error(r.status+' '+u);return r}catch(e){if(i>2)throw e;await new Promise(r=>setTimeout(r,3000))}};
// Estimated pictures between real scans, under half size, two to a gap. The TV plays them so the flight moves smoothly.
const BT=require('./between.js'),BW=228,BH=250,STEPS=2;   // kept small: all of both flights has to fit in the TV's memory, about 28 MB
const grid=p=>{const b=fs.readFileSync(p),d=[],w=b.readUInt32BE(16),h=b.readUInt32BE(20);for(let i=8;i<b.length;){const n=b.readUInt32BE(i);if(b.toString('latin1',i+4,i+8)=='IDAT')d.push(b.subarray(i+8,i+8+n));i+=12+n}const r=zlib.inflateSync(NB.concat(d)),g=new Uint8Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const o=Math.floor((y+.5)*h/H)*(w*4+1)+1+Math.floor((x+.5)*w/W)*4;if(r[o+3])g[y*W+x]=COL.findIndex(c=>c[1]==r[o+1]&&c[2]==r[o+2])}return g};
const soft=({L,C})=>{const h=NB.alloc(13);h.writeUInt32BE(BW,0);h.writeUInt32BE(BH,4);h[8]=8;h[9]=6;const r=NB.alloc((BW*4+1)*BH);
 for(let y=0;y<BH;y++)for(let x=0;x<BW;x++){const k=y*BW+x;if(!C[k])continue;const v=Math.max(1,Math.min(5,L[k])),i=Math.min(4,v|0),q=v-i,o=y*(BW*4+1)+1+x*4;for(let j=0;j<3;j++)r[o+j]=Math.round(COL[i][j]*(1-q)+COL[i+1][j]*q);r[o+3]=Math.round(255*Math.min(1,C[k]))}
 return NB.concat([NB.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',zlib.deflateSync(r,{level:9})),chunk('IEND',NB.alloc(0))])};
function fill(k,fr){for(let i=0;i<fr.length;i++){const a=fr[i],b=fr[i+1];if(!b||b.t-a.t>720){delete a.b;continue}
 const names=Array.from({length:STEPS},(_,n)=>`${k}${a.t}-${b.t}-${n+1}of${STEPS}.png`);if(names.every(n=>fs.existsSync(`${OUT}/${n}`))){a.b=names;continue}
 try{const A=grid(`${OUT}/${a.f}`),B=grid(`${OUT}/${b.f}`),f=BT.flow(BT.small(A,W,H),BT.small(B,W,H),128,139,{pen:.001,win:13,reach:12});names.forEach((n,j)=>fs.writeFileSync(`${OUT}/${n}`,soft(BT.between(A,B,W,H,f,(j+1)/(STEPS+1),BW,BH))));a.b=names}catch(e){delete a.b;console.log('between',String(e))}}}
(async()=>{fs.mkdirSync(OUT,{recursive:true});let old={};try{old=JSON.parse(fs.readFileSync(OUT+'/index.json'))}catch(e){}const idx={};
 for(const k of ['e','m']){const am=k=='m';let d=day(NOW),s=sun(d,am),a=s+SHOW[k][0]*M;if(NOW<a+8*M){d=plus(d,-1);s=sun(d,am);a=s+SHOW[k][0]*M}const b=s+SHOW[k][1]*M;
  const had=old[k]?.day==d?old[k].frames:[],keys=[],fr=[];
  for(const u of new Set([a,b].map(x=>new Date(x).toISOString().slice(0,10).replace(/-/g,'/')))){const x=await(await get(`${B}?list-type=2&prefix=${u}/KPOE/&max-keys=1000`)).text();for(const m of x.matchAll(/<Key>([^<]*?(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)_V0\d)<\/Key>/g)){const q=Date.UTC(m[2],m[3]-1,m[4],m[5],m[6],m[7]);if(q>=a&&q<=b)keys.push([q,m[1]])}}
  for(const [q,key] of keys.sort((x,y)=>x[0]-y[0])){const t=Math.round(q/1000),h=had.find(f=>f.t==t&&fs.existsSync(`${OUT}/${f.f}`));if(h&&h.v&&h.x&&fs.readFileSync(`${OUT}/${h.f}`).readUInt32BE(16)==SW){fr.push(h);continue}
   try{const buf=await(await get(B+key,{headers:{Range:'bytes=0-3200000'}})).arrayBuffer();let r;done=x=>r=x;self.onmessage({data:{id:key,buf}});if(r.err)throw Error(r.err);const n=`${k}${t}.png`;fs.writeFileSync(`${OUT}/${n}`,png(r.grid));const top=AREA.map(a=>[a,+r.area[a].toFixed(2)]).filter(x=>x[0]!='Duck Lake').sort((x,y)=>y[1]-x[1])[0];fr.push({t,f:n,w:top[1]<1.2?'':top[0],n:top[1],v:AREA.map(a=>+r.area[a].toFixed(2)),x:xs(r),z:r.haze,q:r.rain})}catch(e){console.log('skip',key,String(e))}}
  fill(k,fr);const r=reading(k,fr.filter(f=>f.t*1000>=s+READ[k][0]*M&&f.t*1000<=s+READ[k][1]*M),NOW>s+(READ[k][1]+13)*M);words(k,fr,r);
  idx[k]=fr.length?{day:d,sun:Math.round(s/1000),r,frames:fr}:old[k]}
 try{const o=await outlook(idx);if(o){idx.o=o;const c=o.a.find(x=>x.open&&x.p!=null);
  // TV apps before 1.9 get the call in the words after "Most birds over"
  if(c&&!o.graded&&idx.e&&idx.e.day==o.eve&&idx.e.r?.done&&idx.e.r.ok)for(const f of idx.e.frames.slice(-2))f.a=(f.w||'no one area').replace(' Lake','')+'. Dawn: '+c.n.replace(' de Terre','')+' '+c.p+'%'}}catch(e){console.log('outlook',e.stack);if(old.o)idx.o=old.o}
 idx.t=await temps(old.t);
 fs.writeFileSync(OUT+'/index.json',JSON.stringify(idx));const keep=new Set(['index.json',...Object.values(idx).flatMap(o=>o?(o.f?[o.f]:(o.frames||[]).flatMap(f=>[f.f,...(f.b||[])])):[])]);
 // GitHub can hand a TV the old list for some minutes after a push, and the app never asks twice for a picture. So a picture stays an hour after it leaves the list
 let gone={};try{gone=JSON.parse(fs.readFileSync(OUT+'/gone.json'))}catch(e){}const left={};
 for(const f of fs.readdirSync(OUT))if(/\.png$/.test(f)&&!keep.has(f)){const t=gone[f]||NOW;if(NOW-t>60*M)fs.unlinkSync(`${OUT}/${f}`);else left[f]=t}
 fs.writeFileSync(OUT+'/gone.json',JSON.stringify(left));console.log(JSON.stringify(idx));
 // GitHub starts timed runs late or skips them, so a run that begins near a flight stays on until the flight is over.
 // Seconds until the next look go in a file; none means finished.
 let again=0;for(const am of [true,false]){const w=SHOW[am?'m':'e'],s=sun(day(NOW),am),a=s+w[0]*M,b=s+w[1]*M;if(NOW>=a&&NOW<b+16*M)again=75;else if(NOW<a&&NOW>a-100*M)again=Math.max(75,Math.min(900,Math.round((a-NOW)/1000)))}
 if(again)fs.writeFileSync('again',String(again));else fs.rmSync('again',{force:true})})();
