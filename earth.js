(() => {
  const dialog = document.querySelector('#earth');
  const canvas = dialog.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const replay = document.querySelector('#replay');
  const hint = dialog.querySelector('#hint');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (!ctx || !dialog.showModal || typeof earthRuns === 'undefined' || reduce.matches) return;

  const land = new Uint8Array(2880*1440);
  const bytes = atob(earthRuns);
  let offset=0;
  for(let i=0;i<bytes.length;i+=2){
    const end=offset+bytes.charCodeAt(i)+256*bytes.charCodeAt(i+1);
    if(i%4) land.fill(1,offset,end);
    offset=end;
  }
  const rad=Math.PI/180, lat=37.85*rad, lon=-79.5*rad;
  const borders=new Path2D(stateLines),virginia=new Path2D(virginiaShape),country=new Path2D(usShape);
  let ink;
  const ease=t=>t*t*(3-2*t);
  const clamp=x=>Math.min(1,Math.max(0,x));
  let w,h,radius,cell,row,atlas,scale;
  const glyphs=' .:;*+ox%#@';
  function resize(){
    w=dialog.clientWidth; h=dialog.clientHeight;
    radius=Math.min(w*.43,h*.345,340);
    cell=Math.max(4,Math.ceil(radius/(w<600?42:61)));
    row=cell*1.45;
    scale=Math.min(devicePixelRatio,2);
    canvas.width=w*scale; canvas.height=h*scale;
    ctx.setTransform(scale,0,0,scale,0,0);
    ink=getComputedStyle(dialog).color;
    ctx.fillStyle=ink;
    // Cache character stamps so each frame needs no text layout.
    atlas=document.createElement('canvas');
    atlas.width=24*glyphs.length; atlas.height=32;
    const pen=atlas.getContext('2d');
    pen.font='bold 30px Menlo,monospace';
    pen.textBaseline='middle';pen.textAlign='center';pen.fillStyle=ink;
    [...glyphs].forEach((g,i)=>pen.fillText(g,24*i+12,16));
  }
  // Sample the projected map only for glyph selection. No vector layer is displayed.
  const mask=document.createElement('canvas');
  mask.width=mask.height=2560;
  const map=mask.getContext('2d',{willReadFrequently:true});
  map.translate(1280,1280);
  map.scale(.5,.5);
  map.fillStyle='#f00';map.fill(country,'evenodd');
  map.strokeStyle='#ff0';map.lineWidth=9;map.stroke(borders);
  map.fillStyle='#00f';map.fill(virginia,'evenodd');
  const pixels=map.getImageData(0,0,2560,2560).data;
  function sample(x,y){
    return Math.abs(x)<2560&&Math.abs(y)<2560?4*((1280+Math.floor(y/2))*2560+1280+Math.floor(x/2)):-1;
  }
  function draw(ms,flight){
    // Choose the nearest equivalent longitude, even after many rotations.
    const from=(-32-(8*Math.min(ms,launch)/1000)%360)*rad;
    const delta=Math.atan2(Math.sin(lon-from),Math.cos(lon-from));
    const extra=680*ease(clamp((Math.abs(delta)/rad-55)/120));
    const t=clamp(flight/(1670+extra));
    const centerLon=from+delta*ease(t)-8*rad*(1.67+extra/1000)*t*(1-t)**2;
    const centerLat=20*rad+(lat-20*rad)*ease(t);
    const time=flight-extra;
    const q=clamp((time-180)/3020);
    const zoom=q*q*q*(10+q*(6*q-15));
    const target=Math.min(w*.62,h*.98)/.116;
    const R=radius*Math.pow(target/radius,zoom);
    const lines=ease(clamp((time-1670)/740));
    const reveal=ease(clamp((time-2070)/920));
    const dissolve=clamp((time-3550)/1380);
    const c=Math.cos(centerLat),s=Math.sin(centerLat);
    const cx=w/2,cy=h/2;
    ctx.clearRect(0,0,w,h);
    const step=cell,dy=row;
    const stride=step*10000/R;
    const half=Math.min(18,Math.max(2,Math.round(stride*.34)));
    for(let j=-Math.floor(Math.min(R,cy)/dy);j<=Math.min(R,cy)/dy;j++){
      const y=j*dy/R;
      const bound=Math.floor(Math.min(cx,R*Math.sqrt(Math.max(0,1-y*y)))/step);
      for(let i=-bound;i<=bound;i++){
        let k=0,alpha=0;
        if(lines<1){
          const x=i*step/R, z=Math.sqrt(Math.max(0,1-x*x-y*y));
          const a=Math.asin(Math.min(1,Math.max(-1,y*c+z*s)))/rad;
          const b=(centerLon+Math.atan2(x,z*c-y*s))/rad;
          const u=Math.floor(((b%360+540)%360)*8),v=Math.min(1439,Math.floor((90-a)*8));
          const solid=land[v*2880+u];
          const light=clamp(.2+.7*z+.26*y-.36*x);
          const grid=Math.abs(a%15)<.55||Math.abs(b%15)<.55;
          k=solid?Math.round(4+light*5+Math.sin(a*.4+b*.3)):grid?3:light>.65?2:1;
          alpha=(1-lines)*(solid ? .38+.61*light:grid ? .48:.22+.13*light);
        }
        if(lines>0){
          const mx=i*stride,my=-y*10000;
          const p=sample(mx,my);
          if(p>=0&&pixels[p+3]){
            const va=pixels[p+2]>120;
            const edge=pixels[p+1]>80||pixels[sample(mx-half,my)+1]>100||
               pixels[sample(mx+half,my)+1]>100||pixels[sample(mx,my-half)+1]>100||
               pixels[sample(mx,my+half)+1]>100;
            if(alpha>.015){
              ctx.globalAlpha=alpha;
              ctx.drawImage(atlas,k*24,0,24,32,cx+(i-.5)*step,cy-(j+.5)*dy,step,dy);
            }
            const hash=((i*127+j*397+i*j*13)%97+97)%97/97;
            k=edge?5:1;
            alpha=lines*(edge ? .74 : .36);
            if(va){
              k=hash<.16?8:hash<.85?9:10;
              alpha=.12+.86*reveal;
            }
            alpha*=1-ease(clamp((Math.max(Math.abs(mx),Math.abs(my))-2070)/460));
            if(dissolve){
              // Thin out the marks from the center as the portfolio comes into view.
              const lag=.21*hash+.27*Math.min(1,Math.abs(i*step)/Math.min(cx,420));
              const fade=ease(clamp((dissolve-lag)/.46));
              if(fade>.6)k=1;
              else if(fade>.28&&va)k=4;
              alpha*=(1-fade)*(1-ease(clamp((dissolve-.15)/.52)));
            }
          }
        }
        if(alpha<.01)continue;
        ctx.globalAlpha=alpha;
        ctx.drawImage(atlas,k*24,0,24,32,cx+(i-.5)*step,cy-(j+.5)*dy,step,dy);
      }
    }
    ctx.globalAlpha=1;
    hint.style.opacity=1-clamp(flight/240);
    dialog.style.setProperty('--veil',1-ease(clamp((dissolve-.2)/.8)));
    dialog.querySelector('#skip').style.opacity=1-clamp(dissolve*3);
    return time;
  }
  let launch,elapsed,last,raf,painted;
  function close(){
    cancelAnimationFrame(raf);
    if(dialog.open)dialog.close();
  }
  function frame(now){
    if(!dialog.open||document.hidden)return;
    elapsed+=last?Math.min(64,Math.max(0,now-last)):0;last=now;
    const flight=elapsed-launch;

    try{
      if(elapsed-painted>=(flight<0?30:15)){
        if(draw(elapsed,flight)>=4930)return close();
        painted=elapsed;
      }

      raf=requestAnimationFrame(frame);
    }catch{close()}
  }
  function start(){
    if(reduce.matches||dialog.open)return;
    elapsed=last=painted=0; launch=Infinity;

    hint.textContent=matchMedia('(pointer:coarse)').matches?'Tap to zoom in':'Click to zoom in';
    try{
      dialog.showModal();
      resize();draw(0,-launch);
      raf=requestAnimationFrame(frame);
      try{sessionStorage.setItem('ryan-earth','seen')}catch{}
    }catch{close()}
  }
  dialog.querySelector('#fly').onclick=()=>{launch=Math.min(launch,elapsed)};
  dialog.querySelector('#skip').onclick=close;
  dialog.oncancel=close;
  replay.onclick=start;
  replay.hidden=false;
  document.querySelector('#location').hidden=true;
  window.addEventListener('resize',()=>{if(dialog.open){resize();draw(elapsed,elapsed-launch)}});
  reduce.addEventListener('change',()=>{
    if(reduce.matches)close();
    replay.hidden=reduce.matches;
    document.querySelector('#location').hidden=!reduce.matches;
  });
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(raf);last=0;
    if(!document.hidden&&dialog.open)raf=requestAnimationFrame(frame);
  });
  let seen=false;
  try{seen=sessionStorage.getItem('ryan-earth')==='seen'}catch{}
  if(!seen)start();
})();
