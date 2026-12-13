import {ready,state,travel,close,select,openTool,renderPanel,chooseEvent} from './app.js';
import {icon} from './panels.js';
import {request} from './tour-data.js';

const $=id=>document.getElementById(id);
const glyph={D:[30,17,17,17,17,17,30],I:[31,4,4,4,4,4,31],G:[15,16,16,23,17,17,15],T:[31,4,4,4,4,4,4],A:[14,17,17,31,17,17,17],L:[16,16,16,16,16,16,31],W:[17,17,17,21,21,21,10],N:[17,25,25,21,19,19,17],O:[14,17,17,17,17,17,14],R:[30,17,17,30,20,18,17]};
const logo=$('logo');
let path='',x=1;
for(const letter of 'DIGITAL TWIN WORLD'){
  if(letter===' '){x+=3;continue;}
  glyph[letter].forEach((row,y)=>{for(let i=0;i<5;i++)if(row&(16>>i))path+=`M${x+i} ${y+1}h1v1h-1z`;});
  x+=6;
}
logo.setAttribute('viewBox',`0 0 ${x+1} 11`);
logo.innerHTML=`<path d="${path}" fill="#1b251c" stroke="#1b251c" stroke-width=".9" transform="translate(0 1.3)"/><path d="${path}" fill="#96754a" stroke="#243122" stroke-width=".8" transform="translate(0 .7)"/><path d="${path}" fill="#fff1ca" stroke="#273428" stroke-width=".7" paint-order="stroke"/>`;
const stops=[
  ['world','Outside','sprout','Click the house to meet your twin, or pick a stop below.'],
  ['house','House','door','Pick a chest, the villager, or any of the six tools on the wall.'],
  ['chat','Chat','villager','Talk to your twin. Sample replies use the book club memory.'],
  ['memory','Memories','chest','Keep, edit, or disable what your twin remembers.'],
  ['tool','Tools','writer','Run Writer to see your twin work on a sample invitation.'],
  ['artifacts','Results','note','Read, edit, or download a finished piece of work.'],
  ['event','Doorstep','spark','Your twin will step outside with a message.']
];
$('hotbar').innerHTML=stops.map(([id,title,glyph],i)=>`<button data-stop="${id}" title="${title} (${i+1})"><small>${i+1}</small>${icon(glyph)}<span>${title}</span></button>`).join('');
document.querySelector('.leaf').innerHTML=icon('sprout');
const guide=$('guide');
$('live-link').hidden=!['127.0.0.1','localhost'].includes(location.hostname);
$('guide-open').onclick=()=>guide.showModal();
$('guide-close').onclick=()=>guide.close();
$('guide-start').onclick=()=>{guide.close();go('house');};
const app=$('world-app');
let last='';
function sync(){
  const active=state.panel || (state.shownView==='world' && state.event ? 'event':state.shownView);
  const transition=state.transitioning;
  const key=active+transition+state.task?.status;
  if(key===last && (!state.panel || $('panel-title')?.querySelector('.tour-label')))return;
  last=key;
  const modal=!!state.panel;
  $('intro').hidden=active!=='world'||transition;
  document.querySelector('.tour-top').hidden=modal || transition;
  document.querySelector('.tour-bottom').hidden=modal || transition;
  $('tour-copy').textContent=stops.find(s=>s[0]===active)?.[3]||'';
  for(const button of $('hotbar').children)button.setAttribute('aria-pressed',String(button.dataset.stop===active));
  const panelTitle=$('panel-title');
  if(panelTitle && !panelTitle.querySelector('.tour-label'))panelTitle.insertAdjacentHTML('beforeend','<span class="tour-label">Sample</span>');
  if(state.panel==='settings')document.querySelector('.panel-body a[href="/about"]')?.parentElement.remove();
}
async function go(stop){
  if(state.transitioning)return;
  if(state.panel)close(false);
  if(stop==='event'){
    const event=await request('/events/demo',{method:'POST'});
    chooseEvent([event]);travel('world');
  }else if(stop==='world') travel('world');
  else travel('house',()=>{
    if(stop==='house')return;
    if(stop==='tool')openTool('writer',{input:'Write a short invitation for our Saturday book club.',useMemories:true});
    else if(stop==='chat')select('villager');
    else {
      select(stop);
      state.selected=state.data[stop==='memory'?'memories':'artifacts'][0]?.id || null;
      renderPanel();
    }
  });
}
await ready;
state.chat.used=state.data.memories.slice(0,1);
new MutationObserver(sync).observe(app,{childList:true,attributes:true,subtree:true,attributeFilter:['hidden','data-view','class']});
sync();
$('hotbar').onclick=e=>{const button=e.target.closest('[data-stop]');if(button)go(button.dataset.stop);};
document.addEventListener('keydown',e=>{
  if(guide.open || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.target.matches('input,textarea,select'))return;
  if(/^[1-7]$/.test(e.key))go(stops[Number(e.key)-1][0]);
});
