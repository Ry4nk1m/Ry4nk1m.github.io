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
  setTimeout(tick, 60000 - now.getTime() % 60000);
}
tick();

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

// Sleeping cat
(() => {
  const nap=document.querySelector('#nap');
  const alertFace=nap.querySelector('.eyes');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let bedtime,blink;
  function look(event){
   const box=alertFace.getBoundingClientRect();
   const x=event.clientX-box.left-box.width/2;
   const y=event.clientY-box.top-box.height/2;
   const distance=Math.hypot(x,y,36);
   nap.style.setProperty('--dx', (x/distance*1.5)+'px');
   nap.style.setProperty('--dy', (y/distance*.68)+'px');

  }
  function sleep(){
   clearTimeout(bedtime);
   clearTimeout(blink);
   window.removeEventListener('pointermove',look);
   nap.classList.remove('awake','blink');
   nap.setAttribute('aria-label','Wake the sleeping cat');
   nap.style.removeProperty('--dx');
   nap.style.removeProperty('--dy');
  }
  nap.addEventListener('click',event=>{
   sleep();
   nap.classList.add('awake');
   nap.setAttribute('aria-label','Keep the cat awake');
   if(event.detail && event.pointerType!=='touch')look(event);
   window.addEventListener('pointermove',look,{passive:true});
   if(!reduced.matches){
    blink=setTimeout(()=>{
     nap.classList.add('blink');
     blink=setTimeout(()=>nap.classList.remove('blink'),135);
    },2350);
   }
   bedtime=setTimeout(sleep,5000);
  });
  document.querySelector('#replay').addEventListener('click',sleep);
})();
