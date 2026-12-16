import {request,streamChat} from './api.js';
import {esc,icon,iconSvg,dateTime,makePanel,updateChat,toolNames,working} from './panels.js';

const $ = (id) => document.getElementById(id);
const shell = $('world-app');
const root = $('panel-root');
const bubble = $('proactive');
let bubbleWidth=0, bubbleHeight=0;
new ResizeObserver(([entry])=>{
  if (!bubble.hidden) {
    const {inlineSize,blockSize}=entry.borderBoxSize[0];
    bubbleWidth=inlineSize;bubbleHeight=blockSize;positionTargets();
  }
}).observe(bubble);
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const terminal = new Set(['completed','failed','cancelled']);
const actions = {
  house:['Enter My World','door','enter'], door:['Return to World','door','exit'],
  villager:['Talk to your twin','villager','villager'], memory:['Memory Chest','chest','memory'],
  artifacts:['Artifact Chest','chest','artifacts'], writer:['Writer','writer','writer'], research:['Research','research','research'],
  analyzer:['Analyzer','analyzer','analyzer'], planner:['Planner','planner','planner'],
  'memory-tool':['Memory Retrieval','memory','memory-tool'], automation:['Automation','automation','automation']
};
import {load,save} from './preferences.js';
const state = {
  view:'world', shownView:'world', panel:null, tool:null, mood:'idle', event:null, arrived:null,
  unread:load('unread',false), reducedMotion:load('motion',motionPreference.matches), transitioning:false,
  data:{memories:[],artifacts:[],events:[],tasks:[],tools:[]}, task:null, taskStarting:false,
  selected:null, editor:null, panelError:'', filters:{search:'',category:''}, toolDraft:null,
  chat:{messages:load('chat',[]),useMemories:load('use-memories',true),used:[],partial:'',error:'',controller:null,candidates:[],event:null,streaming:null,extracting:false}
};
let outdoors;
let scene, renderedPanel=null, closeTimer, toastTimer, actionTimer, taskTimer, currentHover=null;
let returnFocus=null, pendingPanel=null, refreshVersion=0, eventVersion=0, eventBusy=false, taskBusy=false;
const acknowledged = new Set();
const markers = new Map();
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML=iconSvg(el.dataset.icon);
const markerHost = $('scene-controls');
for (const [id,[title,glyph,act]] of Object.entries(actions)) {
  if (id==='house') continue;
  const button=document.createElement('button');
  button.type='button'; button.dataset.act=act; button.dataset.target=id;
  button.className=`scene-target${id==='door'?' exit':id==='villager'?' twin':''}`;
  button.title=title; button.setAttribute('aria-label',title);
  button.innerHTML=icon(glyph)+(id==='door'?'<span>Exit</span>':'');
  button.addEventListener('pointerenter',()=>hover(id));
  button.addEventListener('pointerleave',()=>hover(null));
  button.addEventListener('focus',()=>hover(id));
  button.addEventListener('blur',()=>hover(null));
  markerHost.append(button); markers.set(id,button);
}

function announce(text) {$('scene-status').textContent=text;}
function toast(text) {
  clearTimeout(toastTimer);
  const el=$('toast');el.textContent=text;el.hidden=false;
  toastTimer=setTimeout(()=>el.hidden=true,4300);
}
function hover(id) {
  currentHover=id;
  shell.classList.toggle('house-hover',id==='house');
  const tip=$('object-tip');
  tip.textContent=outdoors?.label(id) || actions[id]?.[0] || '';
  tip.hidden=!id || state.transitioning || !!state.panel;
}
function positionTargets() {
  if (!scene) return;
  if (state.shownView==='house' && !markerHost.hidden) {
    const width=shell.clientWidth, height=shell.clientHeight;
    const edge=state.panel==='chat' ? root.querySelector('.drawer')?.getBoundingClientRect().left ?? width : width;
    for (const [id,button] of markers) {
      const pos=scene.project(id);
      button.hidden=!pos || pos.x<5 || pos.x>edge-5 || pos.y<5 || pos.y>height-5;
      if (pos && !button.hidden) {
        button.style.left=`${pos.x|0}px`;
        button.style.top=`${(pos.y-(id==='villager'?12:id==='memory'||id==='artifacts'?10:0))|0}px`;
      }
    }
  }
  outdoors?.position(scene);
  if (currentHover && !$('object-tip').hidden) {
    const pos=scene.project(currentHover);
    if (pos) {$('object-tip').style.left=`${pos.x|0}px`;$('object-tip').style.top=`${pos.y|0}px`;}
  }
  if (!bubble.hidden) {
    const pos=scene.project('bubble');
    if (pos) {
      const margin=bubbleWidth/2+9;
      bubble.style.left=`${Math.max(margin,Math.min(shell.clientWidth-margin,pos.x))|0}px`;
      bubble.style.top=`${Math.min(shell.clientHeight-12,Math.max(bubbleHeight+22,pos.y))|0}px`;
    }
  }
}
function renderScene() {
  const inHouse=state.shownView==='house';
  shell.dataset.view=state.shownView;
  shell.classList.toggle('journey',state.transitioning);
  shell.classList.toggle('reduced-motion',state.reducedMotion);
  $('world-hud').hidden=inHouse || state.transitioning || !!state.panel;
  $('house-hud').hidden=!inHouse || state.transitioning;
  const blocked=state.panel && state.panel!=='chat';
  markerHost.hidden=!inHouse || state.transitioning || !!blocked;
  $('settings').hidden=state.transitioning || !!state.panel;
  markers.get('artifacts').classList.toggle('unread',state.unread);
  $('house-subtitle').textContent=state.chat.controller?'Your twin is thinking…':'Choose an object to interact.';
  const beacon=$('task-beacon');
  beacon.hidden=!inHouse || state.transitioning || !!state.panel || !state.task || (state.task.status==='completed' && !state.unread);
  if (!beacon.hidden) {
    const task=state.task;
    const signature=`${task.id}:${task.status}`;
    if(beacon.dataset.task!==signature){
      beacon.dataset.task=signature;
      const tool=toolNames[task.tool_id] || task.tool_id;
      const button=working(task)?'<button class="pixel-button secondary" data-act="cancel-task">Cancel</button>':task.status==='completed'?'<button class="pixel-button secondary" data-act="task-artifact">Open result</button>':'';
      beacon.innerHTML=`${icon(task.tool_id)}<div><strong>${esc(tool)}</strong><span>${esc(task.error || task.status)}</span></div>${button}`;
    }
  }
  outdoors?.update();
  scene?.setState({view:state.view,panel:state.panel,tool:working(state.task)?state.task.tool_id:state.tool,mood:state.mood,event:outdoors?.busy()?null:state.event,unread:state.unread,reducedMotion:state.reducedMotion,environment:outdoors?.data});
  if (state.panel) hover(null);
  const event=state.event;
  bubble.hidden=inHouse || state.transitioning || !!state.panel || outdoors?.busy() || !event || state.arrived!==event.id;
  if (event && bubble.dataset.event!==event.id) {
    bubble.dataset.event=event.id;
    const type=String(event.type).replaceAll('_',' ');
    bubble.innerHTML=`<strong id="event-label">${esc(event.mock?'DEMO EVENT':type.toUpperCase())}</strong><p id="event-message">${esc(event.message)}</p><div class="actions"><button class="pixel-button" data-act="talk-event">${icon('villager')} Talk</button>${event.related_task_id?'<button class="pixel-button secondary" data-act="event-details">Open result</button>':'<button class="pixel-button secondary" data-act="event-details">Details</button>'}<button class="pixel-button secondary" data-act="dismiss-event">Dismiss</button></div>`;
  }
  positionTargets();
}
function renderPanel(refresh=true) {
  const panel=state.panel;
  if (!panel) {
    if (renderedPanel) {
      if (renderedPanel==='chat') state.chat.draft=$('chat-input')?.value || '';
      renderedPanel=null;
      root.firstElementChild?.classList.add('closing');
      root.firstElementChild?.setAttribute('inert','');
      clearTimeout(closeTimer);
      closeTimer=setTimeout(()=>{if (!state.panel) root.replaceChildren();},180);
    }
    return;
  }
  clearTimeout(closeTimer);
  const previous=renderedPanel;
  if (previous==='chat' && panel!=='chat') state.chat.draft=$('chat-input')?.value || '';
  if (panel!==previous || (refresh && panel!=='chat')) {
    const body=root.querySelector('.panel-body');
    const scroll=previous===panel ? body?.scrollTop : 0;
    const active=document.activeElement;
    const search=previous===panel && active?.id==='memory-search';
    const cursor=search && active===document.activeElement?active.value.length:0;
    root.innerHTML=makePanel(state);
    if (panel==='chat') $('chat-input').value=state.chat.draft || '';
    if (scroll) root.querySelector('.panel-body').scrollTop=scroll;
    if (search) {const input=$('memory-search');input.focus();try{input.setSelectionRange(cursor,cursor);}catch{}}
    renderedPanel=panel;
  }
  if (panel==='chat') updateChat(root,state);
}
function render(refresh=true) {renderScene();renderPanel(refresh);}
function setMood(mood, duration=0) {
  clearTimeout(actionTimer);state.mood=mood;
  if (duration) actionTimer=setTimeout(()=>{if (state.mood===mood){state.mood='idle';renderScene();}},duration);
  renderScene();
}
function open(panel, focus=true) {
  if (state.transitioning) return;
  if (!state.panel) returnFocus=document.activeElement;
  state.panel=panel;state.selected=null;state.editor=null;state.panelError='';
  if (panel==='artifacts') {state.unread=false;save('unread',false);}
  render();
  if (focus) (panel==='chat'?$('chat-input'):root.querySelector('.close'))?.focus({preventScroll:true});
}
function close(restore=true) {
  state.panel=null;state.panelError='';render();
  if (restore && returnFocus?.isConnected && !returnFocus.closest('[hidden]')) returnFocus.focus({preventScroll:true});
  returnFocus=null;
}
function arrive(view) {
  if (state.view!==view) return;
  state.shownView=view;state.transitioning=false;
  announce(view==='house'?`Entered ${document.querySelector('#house-hud h1').textContent}.`:'Returned to the World.');
  render();
  const after=pendingPanel;pendingPanel=null;
  if (after) after();
  else if (view==='house') markers.get('villager')?.focus({preventScroll:true});
  else document.querySelector('[data-act="enter"]')?.focus({preventScroll:true});
}
function travel(view,after=null) {
  if (state.transitioning || (view==='house' && outdoors?.busy())) return;
  if (state.shownView===view) {after?.();return;}
  if (state.panel) close(false);
  hover(null);pendingPanel=after;state.transitioning=true;state.view=view;
  renderScene();
  if (!scene) arrive(view);
}
function arrivalMessage(id) {
  if (state.event?.id !== id) return;
  state.arrived=id;renderScene();announce(state.event.message);
}
function openTool(id, draft=null) {state.tool=id;state.toolDraft=draft;open('tool');}
function select(id) {
  if (state.transitioning || (state.panel && state.panel!=='chat')) return;
  if (state.shownView==='world' && outdoors?.select(id)) return;
  if (id==='house') travel('house');
  else if(id==='door') travel('world');
  else if(id==='villager') {
    if (state.shownView==='world') {
      if (state.event) void handleEvent('talk');
      return;
    }
    if (!state.chat.controller && !working(state.task)) setMood('interacting',1350);
    open('chat');
  } else if(id==='memory' || id==='artifacts') open(id);
  else if(actions[id]) openTool(id==='memory-tool'?'memory':id);
}

function showFallback() {
  shell.classList.add('fallback');
  $('scene-failure').hidden=false;
  for(const button of markers.values()) button.hidden=false;
  if(state.event) state.arrived=state.event.id;
  if(state.transitioning) arrive(state.view);else renderScene();
}
try {
  const {createScene}=await import('./scene.js');
  const canvas=$('world-canvas');
  scene=createScene(canvas,{onHover:hover,onSelect:select,onArrive:arrive,onArrivalMessage:arrivalMessage,onFrame:positionTargets,onReached:(id,stage)=>outdoors?.reached(id,stage)});
  canvas.addEventListener('webglcontextlost',()=>{
    const lost=scene;scene=null;lost?.destroy();
    hover(null);showFallback();
  },{once:true});
} catch (e) {
  console.warn('Voxel renderer unavailable:',e.message);
  showFallback();
}

const post = (path,body={}) => request(path,{method:'POST',body});
const put = (path,body) => request(path,{method:'PUT',body});
const del = (path) => request(path,{method:'DELETE'});
const item = (field,id=state.selected) => state.data[field].find(r=>r.id===id);
function upsert(field,record) {
  const list=state.data[field];
  const i=list.findIndex(r=>r.id===record.id);
  if (i<0) list.unshift(record);else list[i]=record;
}
function chooseEvent(events) {
  const current=state.event;
  state.data.events=events;
  const ready=events.filter(e=>!acknowledged.has(e.id));
  state.event=ready.find(e=>e.id===current?.id) || ready[0] || null;
  if (state.event?.id!==current?.id) state.arrived=null;
  if (!scene && state.event) state.arrived=state.event.id;
  renderScene();
}
async function syncData(resume=false) {
  const version=++refreshVersion;
  const eventAtStart=eventVersion;
  const data=await request('/twin');
  if (version!==refreshVersion) return;
  for (const key of ['memories','artifacts','tools','tasks']) state.data[key]=data[key] || [];
  if (eventAtStart===eventVersion) chooseEvent(data.events || []);
  if (resume && !state.task && !state.taskStarting) {
    state.task=state.data.tasks.find(working) || null;
    if (state.task) {setMood('working');pollTask();}
  }
  render(false);
}
async function pollEvents() {
  if (document.hidden || eventBusy) return;
  eventBusy=true;
  const version=eventVersion;
  try {
    const result=await request('/events',{timeout:4500});
    if (version===eventVersion) chooseEvent(Array.isArray(result)?result:result.events || []);
  } catch {} finally {eventBusy=false;}
}
async function handleEvent(kind) {
  const event=state.event;
  if (!event || state.eventSubmitting) return;
  state.eventSubmitting=true;
  try {
    const result=await post(`/events/${event.id}/ack`,{status:kind==='dismiss'?'dismissed':'read'});
    acknowledged.add(event.id);eventVersion++;
    chooseEvent(state.data.events.filter(e=>e.id!==event.id));
    if (kind==='dismiss') {
      toast('Message dismissed.');
      document.querySelector('[data-act="enter"]')?.focus({preventScroll:true});
      return;
    }
    if (result.status==='dismissed') {toast('This message was dismissed in another tab.');return;}
    travel('house',async()=>{
      if (kind==='details' && event.related_task_id) {
        open('artifacts');
        const find = () => state.data.artifacts.find(a=>a.task_id===event.related_task_id);
        let artifact=find();
        if(!artifact) {
          try {await syncData();} catch(e) {toast(e.message);return;}
          if(state.panel!=='artifacts' || state.selected) return;
          artifact=find();
        }
        if (artifact) state.selected=artifact.id;
        else state.panelError='This result is no longer in the Artifact Chest.';
        renderPanel();root.querySelector('.close')?.focus({preventScroll:true});
      } else {
        state.chat.event=event;
        if(!working(state.task) && !state.chat.controller) setMood('interacting',1350);
        open('chat');
        if(kind==='details') announce(`${event.message} ${dateTime(event.created_at)}`);
      }
    });
  } catch(e) {toast(e.message);} finally {state.eventSubmitting=false;}
}

const chatHistory = () => state.chat.messages.filter(x=>x.content.trim()).slice(-40).map(m=>({role:m.role,content:m.content.slice(0,20000)}));
function persistChat() {state.chat.messages=state.chat.messages.slice(-80);save('chat',state.chat.messages);}
async function chatSend(text, retry=false) {
  const chat=state.chat;
  if (chat.controller || working(state.task) || state.taskStarting) return;
  if (retry) {
    if (!chat.messages.some(m=>m.role==='user')) return;
    if(chat.messages.at(-1)?.role==='assistant') chat.messages.pop();
  } else {
    if (!text.trim()) return;
    if (outdoors?.fromChat(text.trim())) {chat.draft='';return;}
    chat.messages.push({role:'user',content:text.trim()});
    if ($('chat-input')) $('chat-input').value='';
  }
  chat.partial='';chat.error='';chat.used=[];chat.streaming=null;
  const controller=new AbortController();chat.controller=controller;
  persistChat();setMood('thinking');renderPanel(false);
  try {
    await streamChat(chatHistory(),chat.useMemories,msg=>{
      if (msg.type==='meta') {chat.used=msg.memories || [];chat.streaming=msg.streaming;}
      else if (msg.type==='delta') chat.partial+=msg.text;
      renderPanel(false);
    },controller.signal,chat.event?.id);
    if (chat.partial.trim()) chat.messages.push({role:'assistant',content:chat.partial});
    else chat.error='The provider returned an empty reply. Try regenerating it.';
  } catch (e) {
    if (chat.partial.trim()) chat.messages.push({role:'assistant',content:chat.partial,stopped:true});
    chat.error=controller.signal.aborted?'Generation stopped.':e.message;
  } finally {
    chat.controller=null;chat.partial='';persistChat();setMood('idle');renderPanel(false);
  }
}
async function extract() {
  const chat=state.chat;if (chat.extracting || chat.controller) return;
  chat.extracting=true;chat.error='';renderPanel(false);
  try {
    const result=await request('/memory-candidates',{method:'POST',body:{messages:chatHistory()},timeout:60000});
    chat.candidates=result.candidates || [];
    if (!chat.candidates.length) toast('No new long-term memories were suggested.');
  } catch(e) {chat.error=e.message;} finally {chat.extracting=false;renderPanel(false);}
}
async function acceptMemory(index) {
  const chat=state.chat;const candidate=chat.candidates[index];
  if (!candidate || chat.savingCandidate) return;
  chat.savingCandidate=true;
  try {upsert('memories',await post('/memories',{...candidate,source:'Confirmed from conversation'}));chat.candidates=chat.candidates.filter(c=>c!==candidate);toast('Saved to Memory Chest.');}
  catch(e) {chat.error=e.message;}
  finally {chat.savingCandidate=false;renderPanel(false);}
}

async function settleTask(next) {
  state.task=next;upsert('tasks',next);
  if (next.status==='completed') {
    if (state.panel!=='artifacts') {state.unread=true;save('unread',true);}
    setMood('celebrating',2400);
    toast('Task complete. Find the result in the Artifact Chest.');
    syncData().then(()=>{if(state.panel==='artifacts' && !state.editor) renderPanel();}).catch(e=>toast(e.message));
  } else if (next.status==='failed') {setMood('idle');toast(next.error || 'Task failed. Try again.');}
  else if (next.status==='cancelled') {setMood('idle');toast('Task cancelled.');}
  render(false);
}
function pollTask() {
  clearTimeout(taskTimer);
  if (!working(state.task)) return;
  const id=state.task.id;
  taskTimer=setTimeout(async()=>{
    if (taskBusy || state.task?.id!==id || !working(state.task)) return;
    taskBusy=true;
    try {
      const next=await request(`/tasks/${id}`);
      if (state.task?.id===id && working(state.task)) {
        if (terminal.has(next.status)) await settleTask(next);
        else if (next.status!==state.task.status) {state.task=next;render(false);}
      }
    } catch (e) {if(working(state.task)) toast(e.message);}
    finally {taskBusy=false;pollTask();}
  },700);
}
async function runTool(form) {
  if (working(state.task) || state.taskStarting || state.chat.controller) return;
  const data=new FormData(form);
  const input=String(data.get('input')).trim(), preferences=String(data.get('preferences') || '').trim();
  if (!input) return;
  const tool=state.tool;
  state.toolDraft={input,preferences,useMemories:data.get('use_memories')==='on'};
  state.taskStarting=true;
  const submit=form.querySelector('[type="submit"]');submit.disabled=true;
  try {
    state.task=await post('/tasks',{tool_id:tool,input,options:preferences?{preferences}:{},use_memories:state.toolDraft.useMemories});
    upsert('tasks',state.task);
    if (state.panel==='tool') close(false);
    setMood('working');toast(`${toolNames[tool]} task queued.`);pollTask();
  } catch(e) {state.panelError=e.message;renderPanel();}
  finally {state.taskStarting=false;submit.disabled=false;}
}
async function cancelTask() {
  const id=state.task?.id;if (!working(state.task) || !id) return;
  try {const next=await post(`/tasks/${id}/cancel`);if (state.task?.id===id && working(state.task)) await settleTask(next);}
  catch(e){toast(e.message);}
}
function taskArtifact(id=state.task?.artifact_id) {
  if (!id) return;
  open('artifacts');state.selected=id;renderPanel();
  if (!item('artifacts',id)) syncData().then(()=>{
    if (state.panel==='artifacts' && state.selected===id) {
      if (!item('artifacts',id)) state.panelError='This artifact is no longer in the chest.';
      renderPanel();
    }
  }).catch(e=>toast(e.message));
}
async function changeRecord(act) {
  const field=act.includes('artifact')?'artifacts':'memories';
  const rec=item(field);
  if (!rec) return;
  if (act.startsWith('delete-')) {
    if (!window.confirm(`Delete “${rec.title}”?`)) return;
    await del(`/${field}/${rec.id}`);
    state.data[field]=state.data[field].filter(x=>x.id!==rec.id);state.selected=null;
    if (field==='artifacts' && rec.id===state.task?.artifact_id) state.task=null;
  } else {
    const next={title:rec.title,content:rec.content,category:rec.category,enabled:rec.enabled,important:rec.important};
    if(act==='star-memory') next.important=!rec.important;
    if(act==='toggle-memory') next.enabled=rec.enabled===false;
    upsert(field,await put(`/${field}/${rec.id}`,next));
  }
  state.panelError='';renderPanel();
}
function downloadArtifact(rec) {
  const url=URL.createObjectURL(new Blob([rec.content],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=`${rec.title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,100) || 'artifact'}.txt`;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

shell.addEventListener('click',async e=>{
  const button=e.target.closest('[data-act]');if (!button || button.disabled) return;
  const act=button.dataset.act,id=button.dataset.id;
  if(act==='backdrop'){if(e.target===button) close();return;}
  if(button.dataset.target) {select(button.dataset.target);return;}
  try {
    switch(act) {
      case 'enter': travel('house');break;
      case 'settings': open('settings');break;
      case 'close': close();break;
      case 'talk-event': await handleEvent('talk');break;
      case 'event-details': await handleEvent('details');break;
      case 'dismiss-event': await handleEvent('dismiss');break;
      case 'demo': {
        button.disabled=true;
        try {const event=await post('/events/demo');eventVersion++;close(false);if(state.shownView!=='world') travel('world');chooseEvent([event,...state.data.events.filter(x=>x.id!==event.id)]);}finally{button.disabled=false;}
        break;
      }
      case 'select-artifact': case 'select-memory': state.selected=id;state.editor=null;state.panelError='';renderPanel();break;
      case 'new-memory': state.selected=null;state.editor='new';state.panelError='';renderPanel();root.querySelector('[name="title"]')?.focus();break;
      case 'edit': state.editor='edit';state.panelError='';renderPanel();root.querySelector('[name="title"]')?.focus();break;
      case 'cancel-edit': state.editor=null;state.panelError='';renderPanel();break;
      case 'star-memory': case 'toggle-memory': case 'delete-memory': case 'delete-artifact': await changeRecord(act);break;
      case 'copy-artifact': {const rec=item('artifacts');if (rec){await navigator.clipboard.writeText(rec.content);toast('Artifact copied.');}break;}
      case 'download-artifact': {const rec=item('artifacts');if (rec) downloadArtifact(rec);break;}
      case 'rerun': {const rec=item('artifacts');if (rec) openTool(rec.tool_id,{input:rec.input,preferences:rec.options?.preferences,useMemories:rec.use_memories});break;}
      case 'cancel-task': await cancelTask();break;
      case 'task-artifact': taskArtifact();break;
      case 'clear-chat-event': state.chat.event=null;renderPanel(false);break;
      case 'stop': state.chat.controller?.abort();break;
      case 'regenerate': await chatSend('',true);break;
      case 'extract': await extract();break;
      case 'accept-memory': await acceptMemory(Number(id));break;
      case 'skip-memory': state.chat.candidates.splice(Number(id),1);renderPanel(false);break;
    }
  } catch (err) {if (state.panel && state.panel!=='chat'){state.panelError=err.message;renderPanel();}else toast(err.message);}
});
root.addEventListener('submit',async e=>{
  const form=e.target.closest('[data-form]');if (!form) return;e.preventDefault();
  const kind=form.dataset.form;
  if (kind==='chat'){await chatSend($('chat-input').value);return;}
  if (kind==='tool'){await runTool(form);return;}
  const values=new FormData(form);
  const submit=form.querySelector('[type="submit"]');if (submit.disabled) return;submit.disabled=true;
  try {
    if (kind==='reminder') {
      await post('/reminders',{message:values.get('message'),minutes:Number(values.get('minutes'))});
      form.reset();toast('Reminder scheduled. It will appear on the doorstep when due.');
    } else {
      const fields={title:values.get('title'),content:values.get('content')};
      if(kind==='memory') Object.assign(fields,{category:values.get('category'),important:values.has('important'),enabled:values.has('enabled')});
      const group=kind==='memory'?'memories':'artifacts';
      const rec=state.editor==='new'?await post(`/${group}`,fields):await put(`/${group}/${state.selected}`,fields);
      upsert(group,rec);
      if(state.panel===(kind==='memory'?'memory':'artifacts')) {
        state.selected=rec.id;state.editor=null;state.panelError='';renderPanel();
      }
      toast(kind==='memory'?'Memory saved.':'Artifact saved.');
    }
  } catch (err) {state.panelError=err.message;toast(err.message);}
  finally{submit.disabled=false;}
});
root.addEventListener('input',e=>{
  if(e.target.id==='memory-search'){state.filters.search=e.target.value;renderPanel();}
});
root.addEventListener('change',e=>{
  if(e.target.id==='memory-category'){state.filters.category=e.target.value;renderPanel();$('memory-category')?.focus();}
  if(e.target.id==='reduce-motion'){state.reducedMotion=e.target.checked;save('motion',state.reducedMotion);renderScene();}
  if(e.target.id==='use-memories'){state.chat.useMemories=e.target.checked;save('use-memories',state.chat.useMemories);}
});
document.addEventListener('keydown',e=>{
  if (document.querySelector('dialog[open]')) return;
  if (e.key==='Escape') {
    if(state.panel) close();else if(state.shownView==='house') travel('world');
  }
  if (e.key.toLowerCase()==='e' && !state.panel && !state.transitioning && state.shownView==='world' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) travel('house');
  if (e.key==='Enter' && e.target.id==='chat-input' && !e.shiftKey && !e.isComposing) {e.preventDefault();e.target.form.requestSubmit();}
  if(e.key==='Tab' && state.panel && state.panel!=='chat') {
    const focusables=[...root.querySelectorAll('.panel button:not(:disabled),.panel input:not(:disabled),.panel select,.panel textarea')].filter(x=>!x.closest('[hidden]'));
    const first=focusables[0],last=focusables.at(-1);
    if (first && ((e.shiftKey && document.activeElement===first)||(!e.shiftKey && document.activeElement===last))) {
      e.preventDefault();(e.shiftKey?last:first).focus();
    }
  }
});
window.addEventListener('pagehide',(e)=>{if(!e.persisted){clearInterval(eventTimer);clearTimeout(taskTimer);scene?.destroy();}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden) pollEvents();});
const eventTimer=setInterval(pollEvents,3500);
render();
export const ready=syncData(true).catch(e=>toast(e.message));
if ($('environment-root')) {
  const {createEnvironment}=await import('./environment.js');
  outdoors=createEnvironment({state,renderScene,toast,syncData,close,travel,hasScene:()=>!!scene});
  outdoors.start().catch(e=>toast(e.message));
}
export {state,travel,open,openTool,close,select,renderPanel,chooseEvent};
