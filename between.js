// Estimates what the bird echo looked like between two real scans. Finds how each patch of echo moved,
// slides both scans along that motion and blends them. These are estimates, not radar scans.
const S=4;
function small(g,W,H){const w=Math.ceil(W/S),h=Math.ceil(H/S),o=new Float32Array(w*h);for(let y=0;y<H;y++)for(let x=0;x<W;x++)o[(y/S|0)*w+(x/S|0)]+=g[y*W+x]/16;return blur(o,w,h,2.2)}
function blur(a,w,h,s){const R=Math.ceil(s*2.5),k=[];let t=0;for(let i=-R;i<=R;i++){k.push(Math.exp(-i*i/2/s/s));t+=k[i+R]}let b=new Float32Array(w*h),c=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let i=-R;i<=R;i++)v+=k[i+R]*a[y*w+Math.min(w-1,Math.max(0,x+i))];b[y*w+x]=v/t}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let i=-R;i<=R;i++)v+=k[i+R]*b[Math.min(h-1,Math.max(0,y+i))*w+x];c[y*w+x]=v/t}return c}
// motion from A to B, in small cells
function flow(A,B,w,h,o={}){const Q=o.reach||10,P=o.win||9,step=4,gw=Math.ceil(w/step),gh=Math.ceil(h/step),fx=new Float32Array(gw*gh),fy=new Float32Array(gw*gh),c=new Float32Array(gw*gh);
 for(let j=0;j<gh;j++)for(let i=0;i<gw;i++){const cx=i*step+2,cy=j*step+2;let e=0;for(let y=-P;y<=P;y+=2)for(let x=-P;x<=P;x+=2){const X=cx+x,Y=cy+y;if(X>=0&&Y>=0&&X<w&&Y<h)e+=A[Y*w+X]**2+B[Y*w+X]**2}
  if(e<.05)continue;let best=1e9,bx=0,by=0,zero=0;
  for(let v=-Q;v<=Q;v++)for(let u=-Q;u<=Q;u++){let s=0;for(let y=-P;y<=P;y+=2)for(let x=-P;x<=P;x+=2){
    // split the move evenly so both scans are treated the same
    const X=cx+x,Y=cy+y,x1=X-(u>>1),y1=Y-(v>>1),x2=x1+u,y2=y1+v,a=x1<0||y1<0||x1>=w||y1>=h?0:A[y1*w+x1],b=x2<0||y2<0||x2>=w||y2>=h?0:B[y2*w+x2];s+=(a-b)**2}
   s=s/e+(o.pen??.0025)*(u*u+v*v);if(s<best){best=s;bx=u;by=v}if(!u&&!v)zero=s}
  const k=j*gw+i;fx[k]=bx;fy[k]=by;c[k]=e*Math.max(.05,1-best)}
 const wt=blur(c,gw,gh,1.6),X=blur(fx.map((v,i)=>v*c[i]),gw,gh,1.6),Y=blur(fy.map((v,i)=>v*c[i]),gw,gh,1.6);
 for(let i=0;i<wt.length;i++){X[i]/=wt[i]+1e-3;Y[i]/=wt[i]+1e-3}return{X,Y,gw,gh,step}}
const bil=(a,w,h,x,y)=>{x=Math.max(0,Math.min(w-1.001,x));y=Math.max(0,Math.min(h-1.001,y));const i=x|0,j=y|0,p=x-i,q=y-j,k=j*w+i;return(a[k]*(1-p)+a[k+1]*p)*(1-q)+(a[k+w]*(1-p)+a[k+w+1]*p)*q};
// blended level (0 to 5) and cover (0 to 1) at fraction u, on a w2 by h2 picture
function between(gA,gB,W,H,f,u,w2,h2){const L=new Float32Array(w2*h2),C=new Float32Array(w2*h2),k=W/w2,m=H/h2,n=2;
 const at=(g,x,y)=>{const i=Math.floor(x),j=Math.floor(y);return i<0||j<0||i>=W||j>=H?0:g[j*W+i]};
 for(let y=0;y<h2;y++)for(let x=0;x<w2;x++){const cx=(x+.5)*k,cy=(y+.5)*m,qx=(cx/S-2)/f.step,qy=(cy/S-2)/f.step,dx=bil(f.X,f.gw,f.gh,qx,qy)*S,dy=bil(f.Y,f.gw,f.gh,qx,qy)*S;let l=0,c=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const X=cx+(i-.5)*k/n,Y=cy+(j-.5)*m/n,a=at(gA,X-u*dx,Y-u*dy),b=at(gB,X+(1-u)*dx,Y+(1-u)*dy);if(a){l+=a*(1-u);c+=1-u}if(b){l+=b*u;c+=u}}
  if(c){L[y*w2+x]=l/c;C[y*w2+x]=c/(n*n)}}
 return{L,C}}
module.exports={small,blur,flow,between};
