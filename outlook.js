// What the evening flight says about the next dawn, area by area. Used by main.js. No packages.
// flights.json holds ten winters (one row a day); log.json, kept with the pictures, holds every day since and every call as it was made.
// The odds are refitted from both each evening, so they learn as mornings are graded. How it was tested: project doc "Duck radar - evening forecast".
const fs=require('fs'),path=require('path'),H=JSON.parse(fs.readFileSync(path.join(__dirname,'flights.json')));
const NAMES=H.areas,CALL=['Grand Cote','Dewey Wills','Pomme de Terre','Lake Ophelia','Spring Bayou'],IX=CALL.map(n=>NAMES.indexOf(n));
const EV=[0,1,2,4,5,6,8,9,10],PD=[0,2,1],lg=x=>Math.log10(x+.03),mean=a=>a.reduce((s,x)=>s+x,0)/a.length,plus=(d,n)=>new Date(Date.parse(d+'T12:00Z')+n*864e5).toISOString().slice(0,10);
// this season's duck days on the refuges, 2026-27 brochures: Grand Cote Wed and Sat, Lake Ophelia Tue, Thu and Sat but not on its deer gun lotteries. Check every fall.
const SHUT=['2027-01-02','2027-01-03','2027-01-16','2027-01-17'],LAST='2027-01-31';
const open=(n,d)=>{const w=new Date(d+'T12:00Z').getUTCDay();if(n=='Grand Cote')return [3,6].includes(w);if(n=='Lake Ophelia')return [2,4,6].includes(w)&&!SHUT.includes(d);return true};
// one flight's highest reading per area, and how clear the screen was: 2 clear, 1 a little hazy, 0 no use
function sum(sc,min){if(sc.length<min)return [null,0];const hz=Math.max(...sc.map(s=>s.z)),r=sc.map(s=>s.q).sort((a,b)=>a-b),n=r.length,med=n%2?r[n>>1]:(r[n/2-1]+r[n/2])/2;
 return [NAMES.map((_,i)=>+Math.max(...sc.map(s=>s.x[i])).toPrecision(3)),hz<=10&&r[n-1]<=3?2:hz<20&&med<=4?1:0]}
function solve(A,b){const n=b.length;A=A.map((r,i)=>[...r,b[i]]);for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];for(let r=c+1;r<n;r++){const f=A[r][c]/A[c][c];if(f)for(let k=c;k<=n;k++)A[r][k]-=f*A[c][k]}}
 const x=Array(n).fill(0);for(let r=n-1;r>=0;r--){let s=A[r][n];for(let k=r+1;k<n;k++)s-=A[r][k]*x[k];x[r]=s/A[r][r]}return x}
// logistic fit with a penalty of 30 on every weight, picked by leaving out each winter in turn
function fit(F,t,lam=30){const n=F.length,k=F[0].length,m=[],s=[];for(let j=0;j<k;j++){const c=F.map(r=>r[j]);m[j]=mean(c);s[j]=Math.sqrt(mean(c.map(x=>(x-m[j])**2)))+1e-9}
 const Z=F.map(r=>[1,...r.map((x,j)=>(x-m[j])/s[j])]);let b=Array(k+1).fill(0);
 for(let it=0;it<25;it++){const A=b.map(()=>Array(k+1).fill(0)),g=Array(k+1).fill(0);for(let i=0;i<n;i++){const z=Z[i],p=1/(1+Math.exp(-z.reduce((a,x,j)=>a+x*b[j],0))),w=p*(1-p)+1e-6;for(let a=0;a<=k;a++){g[a]+=z[a]*(t[i]-p);for(let c=0;c<=k;c++)A[a][c]+=w*z[a]*z[c]}}
  for(let a=1;a<=k;a++){A[a][a]+=lam;g[a]-=lam*b[a]}const d=solve(A,g);b=b.map((x,i)=>x+d[i])}
 return f=>1/(1+Math.exp(-b.reduce((a,x,j)=>a+x*(j?(f[j-1]-m[j-1])/s[j-1]:1),0)))}
function model(rows){const L=Object.entries(rows),pd=L.filter(([,r])=>r.dq>0).map(([,r])=>r.d),PM=PD.map(i=>mean(pd.map(d=>lg(d[i])))),WM=mean(L.filter(([,r])=>r.w!=null).map(([,r])=>r.w));
 const feat=(d,w)=>{const q=rows[plus(d,-1)];if(!q||!(q.eq>0))return null;return [...EV.map(i=>lg(q.e[i])),...(q.dq>0?[...PD.map(i=>lg(q.d[i])),0]:[...PM,1]),(w==null?WM:w)/10]};
 const make=(k,test)=>{const F=[],t=[];for(const [d,r] of L)if(r[k+'q']==2){const f=feat(d,r.w);if(f){F.push(f);t.push(test(r[k])?1:0)}}return fit(F,t)};
 // the whole circle: the mean rank of the five areas, busy = its top third
 const clear=L.filter(([,r])=>r.dq==2).map(([,r])=>r.d),col=IX.map(i=>clear.map(d=>d[i]).sort((a,b)=>a-b)),all=d=>mean(IX.map((i,j)=>{const c=col[j];let lo=0,hi=0;for(const x of c){if(x<d[i])lo++;if(x<=d[i])hi++}return (lo+hi)/2/c.length})),ra=clear.map(all).sort((a,b)=>a-b),ca=ra[Math.floor(ra.length*2/3)];
 const D=IX.map(i=>make('d',v=>v[i]>=H.cut.d[i])),S=IX.map(i=>make('l',v=>v[i]>=H.cut.l[i])),A=make('d',v=>all(v)>=ca);
 return {n:L.filter(([d,r])=>r.dq==2&&feat(d,0)).length,call:(d,w)=>{const f=feat(d,w);return f&&{all:A(f),d:D.map(g=>g(f)),l:S.map(g=>g(f))}},busy:d=>all(d)>=ca}}
// local movement on an evening: three groups, each ranked 0 to 100 against ten winters of clear evenings
const GR=[['Grand Cote and Bunkie',[0,9,8]],['Dewey Wills and Catahoula',[2,3,4]],['Spring Bayou side',[1,5,6]]],gv=e=>GR.map(g=>mean(g[1].map(i=>lg(e[i])))),RE=Object.values(H.days).filter(r=>r.eq==2).map(r=>gv(r.e)),RC=GR.map((_,j)=>RE.map(v=>v[j]).sort((a,b)=>a-b));
const pct=(c,x)=>{let n=0;while(n<c.length&&c[n]<x)n++;return Math.floor(100*n/c.length+.5)},moved=e=>gv(e).map((x,j)=>pct(RC[j],x)),TOT=RE.map(v=>v.reduce((s,x,j)=>s+pct(RC[j],x),0)).sort((a,b)=>a-b);
const P=x=>Math.round(100*x);
// a call for the dawn of day d, made from the evening before
function call(rows,d,w,now,late){const m=model(Object.fromEntries(Object.entries(rows).filter(([k])=>k<d))),c=m.call(d,w);if(!c)return null;return {made:Math.round(now/1000),late:late?1:0,wind:w==null?null:Math.round(w),n:m.n,all:P(c.all),d:c.d.map(P),l:c.l.map(P)}}
function grade(rows,c,d){const r=rows[d];if(!r||c.g||!('lq' in r)||!('dq' in r))return;c.g={d:r.dq==2?IX.map(i=>r.d[i]>=H.cut.d[i]?1:0):null,l:r.lq==2?IX.map(i=>r.l[i]>=H.cut.l[i]?1:0):null,all:r.dq==2?(model(rows).busy(r.d)?1:0):null}}
function score(calls){let n=0,b=0,u=0,hi=0,hit=0,lo=0,quiet=0;for(const c of Object.values(calls)){if(c.late||!c.g||!c.g.d)continue;n++;c.d.forEach((p,i)=>{const t=c.g.d[i];b+=(p/100-t)**2;u+=(1/3-t)**2;if(p>=50){hi++;hit+=t}else if(p<25){lo++;quiet+=1-t}})}return {n,hi,hit,lo,quiet,skill:n?+(1-b/u).toFixed(2):null}}
// what the TV shows
function show(rows,calls,eve){const d=plus(eve,1);if(d>LAST)return null;const c=calls[d],past=[];for(let i=6;i>=0;i--){const q=plus(eve,-i),r=rows[q],g=r&&r.eq>0?moved(r.e):null;past.push({day:q,g,r:g?pct(TOT,g[0]+g[1]+g[2]):null})}
 return {eve,day:d,ok:c?1:0,made:c?c.made:null,all:c?c.all:null,groups:GR.map(g=>g[0]),past,a:CALL.map((n,i)=>({n,p:c?c.d[i]:null,l:c?c.l[i]:null,open:open(n,d)?1:0,g:c&&c.g&&c.g.d?c.g.d[i]:null,s:c&&c.g&&c.g.l?c.g.l[i]:null})).sort((x,y)=>(y.p||0)-(x.p||0)),graded:c&&c.g?1:0,late:c&&c.late?1:0,score:score(calls)}}
module.exports={H,NAMES,CALL,IX,sum,model,call,grade,show,score,plus,open,moved,LAST};
