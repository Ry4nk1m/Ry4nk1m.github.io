(() => {
  const dialog = document.querySelector('#earth');
  const canvas = dialog.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const replay = document.querySelector('#replay');
  const hint = dialog.querySelector('#controls');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (!ctx || !dialog.showModal || typeof earthRuns === 'undefined' ) return;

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
  let w,h,radius,cell,row,scale;
  let bitmap,buffer,stamps,gw,gh,origin;
  // Rasterize each character once at the display size. Store only inked pixels.
  function makeStamps(){
    const strip=document.createElement('canvas');
    strip.width=gw*glyphs.length;strip.height=gh;
    const pen=strip.getContext('2d',{willReadFrequently:true});
    pen.textBaseline='middle';pen.textAlign='center';pen.fillStyle=ink;
    pen.font='bold '+(gw*1.25)+'px Menlo,monospace';
    [...glyphs].forEach((g,i)=>pen.fillText(g,gw*(i+.5),gh/2,gw));
    const rgba=pen.getImageData(0,0,strip.width,gh).data;
    return [...glyphs].map((_,i)=>{
      const offsets=[],opacity=[];
      for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
        const a=rgba[4*(y*strip.width+i*gw+x)+3];
        if(a){offsets.push(4*(y*canvas.width+x)+3);opacity.push(a)}
      }
      return {offsets:new Int32Array(offsets),opacity:new Uint8Array(opacity)};
    });
  }
  function stamp(at,k,alpha){
    const {offsets,opacity}=stamps[k];
    for(let n=0;n<offsets.length;n++)buffer[at+offsets[n]]=opacity[n]*alpha;
  }
  const glyphs=' .:;*+ox%#@';
  function resize(){
    w=dialog.clientWidth; h=dialog.clientHeight;
    radius=Math.min(w*.432,(h-(h>680?294:h>520?226:162))*.5,h*.33,355);radius=Math.max(56,radius);
    // Bound the number of samples on wide screens and high-DPI displays.
    cell=Math.max(4,Math.ceil(radius/(w<600?42:61)),Math.sqrt(w*h/54000));
    scale=Math.min(devicePixelRatio,2,Math.sqrt(3100000/(w*h)));
    gw=Math.round(cell*scale);gh=Math.round(cell*1.45*scale);
    cell=gw/scale;row=gh/scale;
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    ink=getComputedStyle(dialog).color;
    ctx.fillStyle=ink;ctx.fillRect(0,0,1,1);
    const color=ctx.getImageData(0,0,1,1).data;
    bitmap=ctx.createImageData(canvas.width,canvas.height);
    buffer=bitmap.data;
    for(let p=0;p<buffer.length;p+=4){
      buffer[p]=color[0];buffer[p+1]=color[1];buffer[p+2]=color[2];
    }
    origin=4*(Math.floor((canvas.height-gh)/2)*canvas.width+Math.floor((canvas.width-gw)/2));
    stamps=makeStamps();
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
    const from=yaw;
    const delta=Math.atan2(Math.sin(lon-from),Math.cos(lon-from));
    const extra=680*ease(clamp((Math.abs(delta)/rad-55)/120));
    const t=clamp(flight/(1670+extra));
    const centerLon=from+delta*ease(t)-8*rad*(1.67+extra/1000)*t*(1-t)**2;
    const centerLat=pitch+(lat-pitch)*ease(t);
    const time=flight-extra;
    const q=clamp((time-180)/3020);
    const zoom=q*q*q*(10+q*(6*q-15));
    const target=Math.min(w*.62,h*.98)/.116;
    const R=radius*mag*Math.pow(target/(radius*mag),zoom);
    const lines=ease(clamp((time-1670)/740));
    const reveal=ease(clamp((time-2070)/920));
    const dissolve=clamp((time-3550)/1380);
    const c=Math.cos(centerLat),s=Math.sin(centerLat);
    const cx=w/2,cy=h/2;
    // Clear only the alpha channel. One bitmap upload replaces thousands of draw calls.
    for(let p=3;p<buffer.length;p+=4)buffer[p]=0;
    const step=cell,dy=row;
    const stride=step*10000/R;
    const half=Math.min(18,Math.max(2,Math.round(stride*.34)));
    for(let j=-Math.floor(Math.min(R,cy-dy/2)/dy);j<=Math.min(R,cy-dy/2)/dy;j++){
      const y=j*dy/R;
      const bound=Math.floor(Math.min(cx-step/2,R*Math.sqrt(Math.max(0,1-y*y)))/step);
      const start=origin-4*j*gh*canvas.width;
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
            const previous=alpha;
            const previousGlyph=k;
            const hash=((i*127+j*397+i*j*13)%97+97)%97/97;
            k=edge?5:1;
            alpha=lines*(edge ? .74 : .36);
            if(va){
              k=hash<.16?8:hash<.85?9:10;
              alpha=.12+.86*reveal;
            }
            alpha*=1-ease(clamp((Math.max(Math.abs(mx),Math.abs(my))-2070)/460));
            if(previous>.015){
              if(previous>alpha)k=previousGlyph;
              alpha+=previous*(1-alpha);
            }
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
        stamp(start+4*i*gw,k,alpha);
      }
    }
    ctx.putImageData(bitmap,0,0);
    if(!leaving)project(cx,cy,R,c,s);
    hint.style.opacity=1-clamp(flight/240);
    dialog.style.setProperty('--veil',1-ease(clamp((dissolve-.2)/.8)));
    return time;
  }

const places=[
  [
    "New York City",
    "USA",
    40.73,
    -74,
    [
      [
        "China Town",
        "🏮",
        "Oct 24, 2026",
        "photos/new-york-city-1.jpg"
      ],
      [
        "Brooklyn Bridge",
        "Aura farming on the BB",
        "Oct 24, 2026",
        "photos/new-york-city-2.jpg"
      ],
      [
        "Central Park",
        "Pose?",
        "Oct 24, 2026",
        "photos/new-york-city-3.jpg"
      ],
      [
        "Brooklyn",
        "One Dollar Ultra",
        "Oct 23, 2026",
        "photos/new-york-city-4.jpg"
      ]
    ],
    0
  ],
  [
    "Virginia",
    "USA",
    37.54,
    -78.68,
    [
      [
        "Old Rag Mountain",
        "I can see my house from here?",
        "Aug 18, 2026",
        "photos/virginia-1.jpg"
      ]
    ],
    0
  ],
  [
    "Toronto",
    "Canada",
    43.6534817,
    -79.3839347,
    [
      [
        "Toronto",
        "Too young to put it all on black",
        "Jun 19, 2024",
        "photos/toronto-1.jpg"
      ],
      [
        "Niagara Falls",
        "Wow water!",
        "Jun 18, 2024",
        "photos/toronto-2.jpg"
      ]
    ],
    0
  ],
  [
    "Florida",
    "USA",
    28.5383,
    -81.3792,
    [
      [
        "Universal Studios Orlando",
        "Guess where this is",
        "Jan 25, 2024",
        "photos/hawaii-3.jpg"
      ]
    ],
    0
  ],
  [
    "Hawaii",
    "USA",
    21.304547,
    -157.855676,
    [
      [
        "Honolulu",
        "Note to self, bring a selfie cam on the hike",
        "Dec 9, 2022",
        "photos/hawaii-2.jpg"
      ],
      [
        "USS Missouri",
        "Kim bros in Hawaii",
        "Dec 5, 2022",
        "photos/hawaii-1.jpg"
      ]
    ],
    1
  ]
];
const $=s=>dialog.querySelector(s),peek=$('#peek'),journal=$('#journal'),strip=$('#strip');
const restPitch=23*rad;
let settleAt=Infinity,initialPitch=restPitch;
function scheduleLevel(){
 initialPitch=pitch;
 settleAt=performance.now()+5000;
}
let yaw=-44*rad,pitch=restPitch,mag=1,leaving=false,launch=0,raf,last,drag=null,focus=null,hover=-1,current=0,speed=-6*rad,glide=null,hideTimer;
const placeLabel=i=>places[i].slice(0,2).filter(Boolean).join(', ');
const pins=[],thumbs=[],images=[];
const delta=a=>Math.atan2(Math.sin(a),Math.cos(a));
const cache=new Map();
function develop(dest,i){
 const photo=images[i];
 const token=dest.token=(dest.token||0)+1;
 const small=dest.parentElement===peek,W=small?420:960,H=W*2/3;
 dest.width=W;dest.height=H;
 const pen=dest.getContext('2d');
 if(!photo.naturalWidth){photo.addEventListener('load',()=>{if(dest.token===token)develop(dest,i)},{once:true});return}
 const key=i+'-'+W;
 if(!cache.has(key)){
  const tile=small?6:9,cols=Math.ceil(W/tile),rows=Math.ceil(H/(tile*1.35));
  const sample=document.createElement('canvas');sample.width=cols;sample.height=rows;
  const g=sample.getContext('2d'), f=(small?Math.max:Math.min)(W/photo.naturalWidth,H/photo.naturalHeight);
  // Match cover in the tooltip and contain in the journal, including portrait photos.
  const dw=photo.naturalWidth*f,dh=photo.naturalHeight*f;
  const x0=(W-dw)/2,y0=(H-dh)/2;
  g.drawImage(photo,x0*cols/W,y0*rows/H,dw*cols/W,dh*rows/H);
  let px;
  try{px=g.getImageData(0,0,cols,rows).data}
  catch(error){
    if(error.name!=='SecurityError')throw error;
    // A local file preview can prohibit canvas reads across sibling files.
    if(small)pen.drawImage(photo,x0,y0,dw,dh);else dest.hidden=true;
    return;
  }
  const base=document.createElement('canvas');base.width=W;base.height=H;
  const b=base.getContext('2d');b.fillStyle='#10100f';b.fillRect(0,0,W,H);
  b.textAlign='center';b.textBaseline='middle';b.font='bold '+(tile*1.34)+'px Menlo,monospace';
  const order=[],ramp=' .:;+ox%#@';
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
   const n=(y*cols+x)*4,l=(px[n]*.26+px[n+1]*.64+px[n+2]*.10)/255;
   b.fillStyle='rgba(250,248,241,'+(.55+l*.45)+')';
   b.fillText(ramp[Math.round(clamp((l-.06)*1.28)*9)],(x+.5)*W/cols,(y+.5)*H/rows);
   const a=Math.floor(x*W/cols),v=Math.floor(y*H/rows);
   order.push([a,v,Math.floor((x+1)*W/cols)-a,Math.floor((y+1)*H/rows)-v,.46*x/cols+.18*y/rows+.36*Math.random()]);
  }
  const full=small?document.createElement('canvas'):null;
  if(full){full.width=W;full.height=H;full.getContext('2d').drawImage(photo,x0,y0,dw,dh)}
  cache.set(key,{base,full,order:order.sort((a,b)=>a[4]-b[4])});
 }
 const {base,full,order}=cache.get(key);
 pen.drawImage(base,0,0);
 let n=0;const start=performance.now();
 function paint(now){
  if(token!==dest.token||!dest.isConnected)return;
  const t=reduce.matches?1:clamp((now-start-(small?380:540))/(small?1050:1440));
  if(t===1){if(small)pen.drawImage(full,0,0);else dest.hidden=true;return}
  while(n<order.length&&order[n][4]<=t){
   const [x,y,a,b]=order[n++];if(small)pen.drawImage(full,x,y,a,b,x,y,a,b);else pen.clearRect(x,y,a,b);
  }
  requestAnimationFrame(paint);
 }
 paint(start);
}
function unpeek(){
 if(glide)scheduleLevel();
 clearTimeout(hideTimer);hover=-1;glide=null;
 pins.forEach(b=>b.classList.remove('active'));peek.hidden=true;
 thumbs.forEach(b=>b.classList.remove('active'));
}
function delayHide(){clearTimeout(hideTimer);hideTimer=setTimeout(unpeek,280)}
function preview(i,button){
 if(drag||focus||leaving||journal.open)return;
 clearTimeout(hideTimer);
 const fromStrip=button.parentElement===strip;
 if(hover===i&&glide?.fromStrip===fromStrip)return;
 const turn=delta(places[i][3]*rad-yaw);
 glide={fromStrip,start:performance.now(),lon:yaw,lat:pitch,turn,duration:820+Math.abs(turn)*310};
 pins.forEach((b,k)=>b.classList.toggle('active',k===i));
 hover=i;peek.hidden=false;
 thumbs.forEach((b,k)=>b.classList.toggle('active',k===i));
 const size=places[i][4].length;
 if(size>1)peek.dataset.photos=size;else delete peek.dataset.photos;
 peek.querySelector('span').textContent=placeLabel(i)+' ↗';
 develop(peek.querySelector('canvas'),i);
 // Keep the card by the pin. For a hidden location, show it above
 // the thumbnail until the globe brings that pin around.
 const r=button.getBoundingClientRect();
 glide.pw=peek.offsetWidth;glide.ph=peek.offsetHeight;
 glide.side=fromStrip?(r.left+r.width/2<w/2?1:-1):(r.left>w/2?-1:1);
 glide.x=r.left+r.width/2-glide.pw/2;
 glide.y=r.top-glide.ph-14;
 glide.pinned=false;
 positionCard(i);
}
function positionCard(i){
 const g=glide;
 if(!g||i!==hover||(g.pinned&&peek.matches(':hover')))return;
 const pin=pins[i],gap=26;
 const visible=!pin.hidden&&Number(pin.style.opacity)>.35;
 if(visible){
  const r=pin.getBoundingClientRect(),x=r.left+19,y=r.top+19;
  let left=x+(g.side===1?gap:-gap-g.pw);
  let top=y-g.ph*.55;
  if(left<12||left+g.pw>w-12){
   left=x-g.pw/2;
   top=y>g.ph+gap+10?y-g.ph-gap:y+gap;
  }
  const f=g.fromStrip&&!reduce.matches?.24:1;
  g.x+=(left-g.x)*f;g.y+=(top-g.y)*f;
  g.pinned=true;
 }
 peek.style.left=Math.max(12,Math.min(w-g.pw-12,g.x))+'px';
 peek.style.top=Math.max(10,Math.min(h-g.ph-10,g.y))+'px';
}
peek.onpointerenter=()=>clearTimeout(hideTimer);peek.onpointerleave=delayHide;
peek.onclick=()=>select(hover);
places.forEach(([city,country,la,lo,album],i)=>{
 const img=new Image();img.src=album[places[i][5]][3];images.push(img);
 for(const host of [$('#marks'),strip]){
  const b=document.createElement('button');b.ariaLabel='Explore '+placeLabel(i)+(album.length>1?', '+album.length+' photos':'');
  if(host===strip&&album.length>1)b.dataset.photos=album.length;
  if(host===strip){thumbs.push(b);b.append(img);img.alt=placeLabel(i)}
  else{pins.push(b);b.innerHTML='<i></i><span class=leader></span>';b.firstChild.style.animationDelay=-i*.43+'s'}
  b.onpointerenter=e=>{if(e.pointerType==='mouse')preview(i,b)};
  b.onpointerleave=delayHide;
  b.onfocus=()=>{if(b.matches(':focus-visible'))preview(i,b)};
  b.onblur=delayHide;b.onclick=()=>select(i);host.append(b);
 }
});
function project(cx,cy,R,c,s){
 const pts=[];
 pins.forEach((b,i)=>{
  const a=places[i][2]*rad,d=places[i][3]*rad-yaw;
  const z=Math.sin(a)*s+Math.cos(a)*Math.cos(d)*c;
  b.hidden=z<.06;
  if(b.hidden)return;
  const x=cx+R*Math.cos(a)*Math.sin(d),y=cy-R*(Math.sin(a)*c-Math.cos(a)*Math.cos(d)*s);
  b.style.opacity=clamp((z-.06)/.15);
  pts.push({b,i,x,y,u:x,v:y});
 });
 // Separate nearby targets while keeping a fine line to each true coordinate.
 for(let k=0;k<8;k++)for(let i=0;i<pts.length;i++)for(let j=0;j<i;j++){
  const a=pts[i],b=pts[j],dx=a.u-b.u,dy=a.v-b.v,len=Math.hypot(dx,dy)||.001;
  if(len>=40)continue;
  const f=(40-len)/len/2;
  a.u+=dx*f;a.v+=dy*f;b.u-=dx*f;b.v-=dy*f;
 }
 for(const {b,i,x,y,u,v} of pts){
  b.style.transform='translate('+(u-19)+'px,'+(v-19)+'px)';
  const line=b.lastChild;
  line.style.width=Math.max(0,Math.hypot(x-u,y-v)-8)+'px';
  line.style.transform='translateX(50%) rotate('+Math.atan2(y-v,x-u)+'rad) translateX(8px)';
  if(hover===i)positionCard(i);
 }
}
function select(i){
 if(i<0||leaving)return;
 unpeek();current=i;
 const d=delta(places[i][3]*rad-yaw);
 focus={start:performance.now(),a:yaw,b:pitch,d,target:places[i][2]*rad,duration:reduce.matches?1:580+Math.abs(d)*185};
}
let photoIndex=0,swipe=null;
const film=$('#film');
// Drag horizontally on touch or mouse. Leave vertical page scrolling to the browser.
let pan=null;
film.onpointerdown=e=>{
 if(e.isPrimary&&e.button===0&&film.scrollWidth>film.clientWidth)
  pan={id:e.pointerId,x:e.clientX,left:film.scrollLeft};
};
film.onpointermove=e=>{
 if(!pan||e.pointerId!==pan.id)return;
 const dx=e.clientX-pan.x;
 if(!film.hasPointerCapture(pan.id)){
  if(Math.abs(dx)<5)return;
  film.setPointerCapture(pan.id);
  film.classList.add('panning');
 }
 film.scrollLeft=pan.left-dx;
};
function endPan(){
 pan=null;
 film.classList.remove('panning');
}
film.onpointerup=film.onpointercancel=endPan;
film.onlostpointercapture=e=>{if(e.target===film)endPan()};
film.onpointerleave=e=>{if(e.pointerType==='mouse'&&pan&&!film.hasPointerCapture(pan.id))endPan()};
film.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY)||film.scrollWidth<=film.clientWidth)return;
 const dir=Math.sign(e.deltaY);
 if(dir<0?film.scrollLeft<=0:film.scrollLeft+film.clientWidth>=film.scrollWidth-1)return;
 e.preventDefault();
 film.scrollBy({left:dir*(film.children[1].offsetLeft-film.children[0].offsetLeft),behavior:reduce.matches?'instant':'smooth'});
},{passive:false});
function buildFilm(album){
 film.replaceChildren();film.scrollLeft=0;
 film.hidden=album.length<2;
 if(film.hidden)return;
 album.forEach(([title,,date,url],i)=>{
  const b=document.createElement('button'),thumb=new Image();
  b.type='button';
  b.setAttribute('aria-label',[title,date,(i+1)+' of '+album.length].filter(Boolean).join(', '));
  thumb.src=url;thumb.alt='';thumb.draggable=false;
  b.append(thumb);
  b.onclick=()=>{if(i!==photoIndex)showPhoto(i)};
  film.append(b);
 });
}
function markPhoto(animate=false){
 for(const [i,b] of Array.from(film.children).entries())b.setAttribute('aria-pressed',String(i===photoIndex));
 const selected=film.children[photoIndex];
 if(!selected||!film.clientWidth)return;
 const left=selected.offsetLeft, right=left+selected.offsetWidth;
 if(left<film.scrollLeft||right>film.scrollLeft+film.clientWidth)
  film.scrollTo({left:left+(selected.offsetWidth-film.clientWidth)/2,behavior:animate&&!reduce.matches?'smooth':'instant'});
}
function showPhoto(index,reveal=false){
 const [city,country,,,album]=places[current];
 photoIndex=(index+album.length)%album.length;
 markPhoto(!reveal);
 const [title,note,url,data]=album[photoIndex];
 $('#count').textContent=(photoIndex+1)+' / '+album.length;
 $('#browse').hidden=album.length<2;
 $('#meta').textContent=[placeLabel(current),url].filter(Boolean).join(' · ');
 $('#caption h2').hidden=!title;$('#caption p').hidden=!note;$('#caption h2').textContent=title;$('#caption p').textContent=note;
 $('#source').textContent='';$('#browse').parentElement.hidden=album.length===1;
 const surface=$('#picture canvas'),img=$('#picture img');
 surface.hidden=!reveal;img.hidden=false;
 if(reveal){
  surface.ariaLabel=title||city;img.src=data;img.alt=title||city;
  const requested=surface.token=(surface.token||0)+1;
  const overlay=surface.getContext('2d');
  overlay.fillStyle='#10100f';overlay.fillRect(0,0,surface.width,surface.height);
  img.decode().catch(()=>{}).then(()=>{
   if(requested===surface.token)develop(surface,current);
  });
 }else{
  surface.token++;
  img.src=data;img.alt=title||city;
  if(!reduce.matches)img.animate([{opacity:.45},{opacity:1}],{duration:220});
 }
}
function show(){
 if(!journal.open)journal.showModal();
 journal.scrollTop=0;
 buildFilm(places[current][4]);
 showPhoto(places[current][5],true);
}
$('#filmPrev').onclick=$('#edgePrev').onclick=$('#prevPhoto').onclick=()=>showPhoto(photoIndex-1);
$('#filmNext').onclick=$('#edgeNext').onclick=$('#nextPhoto').onclick=()=>showPhoto(photoIndex+1);
const picture=$('#picture');
let draggedPhoto=false;
function expandPhoto(expand){
 journal.classList.toggle('expanded',expand);
 if(!expand)markPhoto();
 picture.setAttribute('aria-label',expand?'Return to photo details':'Expand photo');
 const surface=picture.querySelector('canvas');
 surface.token=(surface.token||0)+1;
 surface.hidden=true;
 journal.scrollTop=0;
 picture.focus({preventScroll:true});
}
picture.onclick=e=>{
 if(e.detail&&draggedPhoto)return;
 expandPhoto(!journal.classList.contains('expanded'));
};
journal.oncancel=e=>{
 if(journal.classList.contains('expanded')){
  e.preventDefault();
  expandPhoto(false);
 }
};
picture.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 draggedPhoto=false;
 picture.setPointerCapture(e.pointerId);
 swipe={x:e.clientX,y:e.clientY,id:e.pointerId};
};
picture.onpointerup=e=>{
 if(!swipe||e.pointerId!==swipe.id)return;
 const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
 swipe=null;
 draggedPhoto=Math.hypot(dx,dy)>9;
 if(places[current][4].length>1&&Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.4)showPhoto(photoIndex+(dx<0?1:-1));
};
picture.onpointercancel=()=>{swipe=null;draggedPhoto=true};
$('#back').onclick=()=>journal.close();
journal.onclose=()=>{journal.classList.remove('expanded');picture.setAttribute('aria-label','Expand photo');unpeek();scheduleLevel();speed=-1*rad;draw(0,0)};
journal.onkeydown=e=>{
 if(places[current][4].length>1&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){
  e.preventDefault();showPhoto(photoIndex+(e.key==='ArrowRight'?1:-1));
  if(film.contains(document.activeElement))film.children[photoIndex].focus({preventScroll:true});
 }
};
journal.onclick=e=>{if(e.target===journal){const r=journal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)journal.close()}};
canvas.onpointerdown=e=>{
 if(leaving||focus||e.button!==0)return;
 unpeek();canvas.setPointerCapture(e.pointerId);
 drag={x:e.clientX,y:e.clientY,a:yaw,b:pitch,moved:false};
};
canvas.onpointermove=e=>{
 if(!drag)return;
 const x=e.clientX-drag.x,y=e.clientY-drag.y;
 if(Math.hypot(x,y)>4)drag.moved=true;
 if(drag.moved){yaw=drag.a-x/radius;pitch=Math.max(-1.4,Math.min(1.4,drag.b+y/radius))}
};
canvas.onpointerup=()=>{if(!drag)return;const moved=drag.moved;drag=null;if(moved){scheduleLevel();speed=-1*rad}};
canvas.onpointercancel=()=>{drag=null;scheduleLevel()};
function enter(){
 if(leaving)return;
 if(reduce.matches)return close();
 unpeek();focus=null;leaving=true;launch=performance.now();dialog.classList.add('leaving');
}
function close(){cancelAnimationFrame(raf);unpeek();dialog.close();drag=focus=null}
function frame(now){
 if(!dialog.open||document.hidden)return;
 raf=requestAnimationFrame(frame);
 if(journal.open||now-last<(leaving?10:30))return;
 const dt=Math.min(65,now-last);last=now;
 if(leaving){if(draw(0,now-launch)>=4930)close();return}
 if(focus){
  const t=ease(clamp((now-focus.start)/focus.duration));
  yaw=focus.a+focus.d*t;pitch=focus.b+(focus.target-focus.b)*t;mag=1+.25*t;
  draw(0,0);
  if(t===1){focus=null;show()}
  return;
 }
 if(mag>1)mag=reduce.matches?1:Math.max(1,mag-dt*.00052);
 if(!drag&&!reduce.matches){
  const seconds=dt/1000;
  if(!glide){
   // Level the tilt independently so longitude keeps moving.
   if(now>=settleAt){
    const t=clamp((now-settleAt)/2600);
    pitch=initialPitch+(restPitch-initialPitch)*ease(t);
    if(t===1)settleAt=Infinity;
   }
   // Ease back to the idle spin after the pointer leaves.
   speed+=(-6*rad-speed)*(1-Math.exp(-seconds*3));
   yaw+=speed*seconds;
  }else if(glide.fromStrip){
   // A short dwell avoids chasing every thumbnail when crossing the strip.
   const elapsed=now-glide.start;
   const t=ease(clamp((elapsed-130)/glide.duration));
   const drift=elapsed*.0016*rad;
   yaw=glide.lon+glide.turn*t-drift;
   pitch=glide.lat+(places[hover][2]*rad-glide.lat)*t;
   speed=-1.6*rad;
  }else{
   // A small arc keeps a moving landmark under the pointer.
   const phase=(now-glide.start)/1750;
   yaw=glide.lon-1.25*rad*Math.sin(phase);
   speed=-1.25*rad*Math.cos(phase)/1.75;
  }
 }
 draw(0,0);
}
function start(){
 if(dialog.open)return;
 yaw=-92*rad;pitch=32*rad;speed=-6*rad;mag=1;leaving=false;last=performance.now();
 unpeek();scheduleLevel();dialog.classList.remove('leaving');dialog.showModal();canvas.focus();resize();draw(0,0);raf=requestAnimationFrame(frame);
}
$('#enter').onclick=enter;dialog.oncancel=e=>{if(e.target===dialog){e.preventDefault();close()}};
replay.onclick=start;replay.hidden=false;document.querySelector('#location').hidden=true;
window.onresize=()=>{if(dialog.open){unpeek();resize();draw(0,leaving?performance.now()-launch:0)}};
document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(raf);if(dialog.open&&!document.hidden)raf=requestAnimationFrame(frame)});
start();
})();
