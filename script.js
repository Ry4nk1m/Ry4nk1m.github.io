const root = document.documentElement;
const toggle = document.querySelector('.tools button');
function applyTheme(light) {
  root.classList.toggle('light', light);
  toggle.setAttribute('aria-pressed', String(light));
  toggle.title = light ? 'Switch to dark mode' : 'Switch to light mode';
}
try {
  applyTheme(localStorage.getItem('ryan-theme') === 'light');
} catch {
  applyTheme(false);
}
toggle.addEventListener('click', () => {
  const light = !root.classList.contains('light');
  applyTheme(light);
  try {
    localStorage.setItem('ryan-theme', light ? 'light' : 'dark');
  } catch { /* The current choice still works without storage. */ }
});
toggle.hidden = false;

const clock = document.querySelector('time');
const eastern = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
function tick() {
  const now = new Date();
  const value = eastern.format(now);
  [clock.firstElementChild.textContent, clock.lastElementChild.textContent] = value.split(':');
  clock.dateTime = value;
  clock.setAttribute('aria-label', value + ' Eastern Time');
  clock.hidden = false;
  updateGabs(now);
  setTimeout(tick, 60000 - now.getTime() % 60000);
}

const copyEmail = document.querySelector('#copy-email');
const copyStatus = document.querySelector('.email [role=status]');
const address = document.querySelector('.email a').href.slice('mailto:'.length);
let resetCopy;

copyEmail.hidden = false;
copyEmail.addEventListener('click', async () => {
  clearTimeout(resetCopy);
  copyEmail.classList.remove('copied');
  copyStatus.textContent = '';
  try {
    await navigator.clipboard.writeText(address);
  } catch {
    window.prompt('Copy my email address', address);
    return;
  }
  copyEmail.classList.add('copied');
  copyStatus.textContent = 'Email address copied';
  resetCopy = setTimeout(() => {
    copyEmail.classList.remove('copied');
    copyStatus.textContent = '';
  }, 1800);
});


// Gabs follows the Virginia calendar, including when the visitor is elsewhere.
const updateGabs = (() => {
const c = document.querySelector('#nap');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const date = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', month: '2-digit', day: '2-digit'
});
const names = ['', 'spring', 'summer', 'autumn', 'winter'];
const actions = ['', 'Sniff the flowers', 'Shake the palm', 'Catch a leaf', 'Warm her paws'];
const togglePose = (name,on) => c.classList.toggle(name,on);
let season, mode, awake = false;
function update(now) {
 const parts = Object.fromEntries(date.formatToParts(now).map(p=>[p.type,p.value]));
 const m = Number(parts.month), md = parts.month+'-'+parts.day;
 const hour = Number(eastern.format(now).slice(0,2));
 const nextMode = [0,6,9,12,17,21].findLastIndex(start=>hour>=start);
 const nextSeason = m<3||m===12 ? 4 : m<6 ? 1 : m<9 ? 2 : 3;
 const holiday = md>='10-24'&&md<='10-31' ? 'halloween'
   : md>='12-18'&&md<='12-25' ? 'christmas'
   : md==='01-01' ? 'newyear' : md==='07-04' ? 'july' : '';
 for(const name of ['halloween','christmas','newyear','july']){
  c.querySelector('.'+name).classList.toggle('selected',name===holiday);
 }
 if(mode===nextMode && season===nextSeason)return;
 mode=nextMode;
 season=nextSeason;
 for(const name of names.slice(1)){
  c.querySelector('.'+name).classList.toggle('selected',name===names[season]);
 }
 c.querySelector('.purr').textContent=mode===0?'Z Z Z':'z z Z';
 pose();
 refreshGarden();
}
const timers=new Set();
function later(fn,ms){const id=setTimeout(()=>{timers.delete(id);fn()},ms);timers.add(id)}
function clear(){stopSwat();timers.forEach(clearTimeout);timers.clear();for(const cl of ['blink','play','resting','drowsy'])togglePose(cl,false)}
function setAwake(on){
 awake=on;togglePose('awake',on);
 {
 c.setAttribute('aria-label',on?actions[season]:'Wake Gabs');
 c.style.removeProperty('--dx');c.style.removeProperty('--dy');
 }
}
function look(e){
 if(!awake||e.pointerType==='touch')return;
 {
 const b=c.querySelector('.eyes').getBoundingClientRect();
 const x=e.clientX-b.x-b.width/2,y=e.clientY-b.y-b.height/2,d=Math.hypot(x,y,36);
 c.style.setProperty('--dx',x/d*1.5+'px');c.style.setProperty('--dy',y/d*.68+'px');
 }
}
window.addEventListener('pointermove',look,{passive:true});
function blink(){
 if(!awake||reduced.matches)return;
 togglePose('blink',true);later(()=>togglePose('blink',false),mode===5?620:160);
 later(blink,mode===5?3600:6100)
}

function pose(){
 clear();setAwake(false);
 togglePose('resting',mode===0);
}
let swatFrame=0, current=null;
const svgNS='http://www.w3.org/2000/svg';
const paw=document.createElementNS(svgNS,'g');
paw.setAttribute('class','paw');
c.querySelector('.head').before(paw);
function stopSwat(){
 cancelAnimationFrame(swatFrame);swatFrame=0;
 if(!current)return;
 const {palm,nut}=current;
  c.classList.remove('swatting','startled','warming');
  c.querySelector('.cocoa').removeAttribute('transform');
  c.querySelector('.cozy').removeAttribute('clip-path');
  c.querySelector('.head').style.transform='';
  c.querySelector('.head').style.transition='';
  c.querySelector('.eyes').style.transform='';
  for(const leaf of c.querySelectorAll('.leaf'))leaf.removeAttribute('style');

  gust=0;
  if(paw.hasAttribute('clip-path')){
   paw.previousElementSibling.remove();
   paw.removeAttribute('clip-path');
  }
  paw.replaceChildren();
  palm.removeAttribute('transform');nut.removeAttribute('transform');nut.style.opacity='';
 
 current=null;
}
// The paw slides behind the curl of the tail.
const toes=['   ###','  #   #',' #  #  #','#      ','# #    ',' #     ','  #####'];
function actor(){
  const clip=document.createElementNS(svgNS,'clipPath');
  clip.id='gabs-chest';
  const outline=document.createElementNS(svgNS,'path');
  outline.setAttribute('d','M-10 24H11V33H9L7 35V36L9 38L11 40H-10Z');
  clip.append(outline);paw.before(clip);
  paw.setAttribute('clip-path','url(#'+clip.id+')');
 const path=document.createElementNS(svgNS,'path');
 let d='';
 toes.forEach((row,y)=>[...row].forEach((v,x)=>{if(v==='#'&&x<7)d+='M'+x+' '+y+'h0'}));
 path.setAttribute('d',d);paw.append(path,document.createElementNS(svgNS,'path'));
 c.classList.add('swatting');
 return {c,paw,palm:c.querySelector('.palm'),nut:c.querySelector('.nut')};
}
const ease=x=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,x)));
// Toe position and wrist angle at rest, contact, impact and recoil.
const moves= [[0,11,33,0],[220,3,32,3],[420,-6,29,12],[900,-5,30,9],[1000,5,32,5],[1080,11,33,0]];
function reach({paw},t,keys){
 const j=keys.findIndex(k=>k[0]>t);
 paw.style.visibility=j>0?'visible':'hidden';
 if(j>0){
  const a=keys[j-1],b=keys[j],f=ease((t-a[0])/(b[0]-a[0]));
  const mix=k=>a[k]+f*(b[k]-a[k]);
  const x=mix(1),y=mix(2),angle=mix(3),rad=angle*Math.PI/180;
  paw.firstChild.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+')');
  let arm='';
  for(const edge of [[1,34],[5,37]]){
   const h=edge[0]+1,ax=x+6*Math.cos(rad)-h*Math.sin(rad),ay=y+6*Math.sin(rad)+h*Math.cos(rad);
   const length=Math.max(1,Math.round(Math.hypot(11-ax,edge[1]-ay)));
   for(let n=1;n<=length&&ax<11;n++){
    const u=n/length;
    arm+='M'+(ax+(11-ax)*u).toFixed(2)+' '+(ay+(edge[1]-ay)*u+Math.sin(rad)*3*u*(1-u)).toFixed(2)+'h0';
   }
  }
  paw.lastChild.setAttribute('d',arm);
 }
}
function drawPalm(a,t){
 const {c,palm,nut}=a;
 reach(a,t,moves);
 const shake=t<420?0:-5*Math.sin((t-420)/46)*Math.exp(-(t-420)/165);
 palm.setAttribute('transform','rotate('+shake+' -7 38)');
 const hit=12.5;
 const fall=Math.max(0,Math.min(1,(t-540)/360));
 const bounce=Math.max(0,Math.min(1,(t-900)/460));
 const dx=t<540?shake*.37:shake*.37*(1-fall)+5*bounce;
 const dy=hit*fall*fall+(21-hit)*bounce*bounce-12*bounce*(1-bounce);
 nut.setAttribute('transform','translate('+dx+' '+dy+') rotate('+(bounce*135)+' -2 16)');
 nut.style.opacity=t>1850?ease((t-1850)/260):1-ease((t-1610)/240);
 if(t>1850)nut.removeAttribute('transform');
 c.classList.toggle('startled',t>=900&&t<1060);
}
let gust=0;
function head(c,x,y,degrees){
 const h=c.querySelector('.head');
 h.style.transition='none';
 h.style.transform='translate('+x+'px,'+(y-3.7)+'px) rotate('+degrees+'deg)';
}
function sniff({c},t){
 const lean=ease(t/1050)-ease((t-1650)/450);
 const inhale=ease((t-1200)/400)-ease((t-1600)/160);
 const sneeze=ease((t-1600)/160)-ease((t-1760)/400);
 const twitch=lean*Math.sin(t/86)*.33;
 head(c,-6*lean-1.6*sneeze,2.6*lean-2*inhale+2*sneeze+twitch,-10*lean+6*inhale-7*sneeze);
 c.classList.toggle('startled',t>1470&&t<2030);
 gust=4*lean-8*sneeze+(t>1850?Math.sin((t-1850)/150)*2*Math.exp(-(t-1850)/430):0);
}
const catchKeys=[[0,11,33,0],[770,11,33,0],[1050,-3,27,13],[1300,-5,32,0],[2600,-5,32,0],[2820,-3,28,10],[3270,11,33,0]];
function catchLeaf(a,t){
 const {c}=a,leaf=c.querySelector('.leaf:nth-child(2)');
 const lift=ease(t/570),down=ease((t-570)/730),away=ease((t-2720)/1060);
 if(!a.origin){
  const style=getComputedStyle(leaf);
  const m=new DOMMatrix(style.transform==='none'?'':style.transform);
  a.origin={x:m.e,y:m.f,angle:Math.atan2(m.b,m.a)*180/Math.PI,opacity:+style.opacity};
 }
 const x=a.origin.x*(1-lift)+10*(lift-down)-19*away,y=a.origin.y*(1-lift)-14*lift+16*down-15*away;
 leaf.style.animation='none';
 leaf.style.opacity=a.origin.opacity+(1-a.origin.opacity)*lift-ease((t-3430)/350);
 leaf.style.transform='translate('+x+'px,'+y+'px) rotate('+(a.origin.angle*(1-lift)+130*(lift-down)-210*away)+'deg)';
 head(c,-1.8*down+1.8*away,1.7*(down-away)-lift+down,4*(lift-down));
 c.querySelector('.eyes').style.transform='translateY('+(-1.4*(lift-down+away))+'px)';
 reach(a,t,catchKeys);
}
function warm({c,paw},t){
 const first=ease(t/900)-ease((t-3680)/600);
 const second=ease((t-350)/900)-ease((t-3350)/650);
 const relax=ease((t-990)/900)-ease((t-3260)/770);
 head(c,-2.7*relax,2.3*relax,-4*relax);
 c.classList.toggle('startled',t>1450&&t<3480);
 // Catch the cup with the far paw, draw it closer, then hug it with the near paw.
 const pull=2.65*(ease((t-860)/640)-ease((t-3390)/440));
 c.classList.add('warming');
 c.querySelector('.cozy').setAttribute('clip-path',paw.getAttribute('clip-path'));
 c.querySelector('.cocoa').setAttribute('transform','translate('+pull+' 0)');
 const wrap=(name,f,x,y,angle)=>{
  const g=c.querySelector(name);
  g.style.opacity=Math.min(1,Math.max(0,(f-.22)*3));
  g.setAttribute('transform','translate('+(10+(x-10)*f+pull)+' '+(34+(y-34)*f-1.5*Math.sin(f*Math.PI))+') rotate('+(angle*f)+')');
 };
 wrap('.back-paw',first,-4.1,29.3,4);
 wrap('.front-paw',second,-6.3,34.15,-6);
}

function interact(active){
 current=actor();
 paw.style.visibility=(active===1||active===4)?'hidden':'visible';
 const start=performance.now(),draw=[null,sniff,drawPalm,catchLeaf,warm][active];
 const duration=[0,3100,4240,3800,4300][active];
 function frame(now){
  const elapsed=now-start;
  if(elapsed>=(reduced.matches?1200:duration)){stopSwat();return}
  const t=reduced.matches?[0,1520,885,2000,2200][active]:elapsed/(active===2?2:1);
  draw(current,t);
  swatFrame=requestAnimationFrame(frame);
 }
 swatFrame=requestAnimationFrame(frame);
}
c.addEventListener('click',e=>{
 if(swatFrame)return;
 const hit=awake;
 clear();setAwake(true);
 if(e.detail)look(e);
 togglePose('play',mode===4);togglePose('drowsy',mode===5);
 if(hit)interact(season);
 later(blink,hit?4800:2200);later(pose,10000);
});
document.querySelector('#replay').addEventListener('click',pose);

const stems=[...c.querySelectorAll('.stem')].map(stem=>[...stem.children].map(node=>({node,h:+node.dataset.h,f:node.dataset.h/stem.dataset.height})));
let frameId;
function refreshGarden(){
 cancelAnimationFrame(frameId);
 if(season!==1||reduced.matches||document.hidden||!inView||document.querySelector('#earth').open)return;
 const start=performance.now();
 function frame(now){
  const t=(now-start)/1000;
  stems.forEach((stem,i)=>{
    const u=2*Math.PI*(t-.23*i)/16;
    const breeze=(phase,width)=>Math.exp(width*(Math.cos(u-phase)-1));
    const wind=1.75*breeze(.94,4.5)-.36*breeze(2.26,5)+1.18*breeze(4.35,3.8);
    for(const {node,h,f} of stem){
     const bend=(wind*(.92+.08*Math.sin(2*u+i*.37))+gust*(i===2?1:.42))*f*f;
     const tilt=2*bend/Math.max(1,h);
     node.setAttribute('transform','translate('+bend+' '+(bend*tilt*.32)+') rotate('+(tilt*57)+' 0 '+(-h)+')');
    }
   });
  frameId=requestAnimationFrame(frame);
 }
 frameId=requestAnimationFrame(frame);
}

let inView=true;
if('IntersectionObserver' in window){
 new IntersectionObserver(([entry])=>{
  inView=entry.isIntersecting;
  refreshGarden();
 }).observe(c);
}
new MutationObserver(refreshGarden).observe(document.querySelector('#earth'),{attributes:true,attributeFilter:['open']});
reduced.addEventListener('change',()=>{
 pose();
 for(const {node} of stems.flat())node.removeAttribute('transform');
 refreshGarden();
});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)update(new Date());
 refreshGarden();
});
window.addEventListener('pageshow',()=>update(new Date()));
return update;
})();
tick();
