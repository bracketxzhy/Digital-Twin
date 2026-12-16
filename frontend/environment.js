import {request} from './api.js';
import {load,save} from './preferences.js';
import {esc,icon,dateTime,working} from './panels.js';

const call=(path,body={},method='POST')=>request(path,{method,body});
const api='/environment';
const button=(text,action,key='',skin='secondary')=>`<button type="button" class="pixel-button ${skin}" data-world="${action}" data-key="${esc(key)}">${text}</button>`;
const submit=text=>`<button class="pixel-button" type="submit">${text}</button>`;
const field=(label,name,attrs='')=>`<label class="label">${label}<input class="field" name="${name}" required ${attrs}></label>`;
const options=(entries,value)=>Object.entries(entries).map(([k,v])=>`<option value="${esc(k)}" ${k===value?'selected':''}>${esc(v)}</option>`).join('');
const selectField=(label,name,entries,value)=>`<label class="label">${label}<select name="${name}" class="field">${options(entries,value)}</select></label>`;
const clocks={auto:'Local time',sunrise:'Sunrise · 07:00',day:'Day · 12:00',sunset:'Sunset · 18:00',night:'Night · 23:00'};
const operations={read:'Read file',modify:'Edit file',create:'Create file',search:'Search names',copy:'Copy to workspace'};
const modes={read:'Read files',create:'Create files',modify:'Modify files'};
const isRunning=m=>m && ['pending','processing','running'].includes(m.status);
const defaultClock={mode:'auto',hours:[6,8,17,19]};

export function createEnvironment({state,renderScene,toast,syncData,close,travel,hasScene}) {
  const root=document.getElementById('environment-root');
  root.innerHTML=`<div id="outdoor-controls" hidden><div id="world-id"></div><div id="world-actions">${button(icon('door')+' Gate','gate')}${button(icon('villager')+' Agents','agents')}${button(icon('sprout')+' Resources','nodes')}${button(icon('spark')+' Time','clock')}</div></div><aside id="walk-status" hidden></aside><dialog aria-labelledby="outdoor-title"></dialog>`;
  const controls=root.querySelector('#outdoor-controls'),dialog=root.querySelector('dialog'),progress=root.querySelector('aside');
  const data={clock:load('clock',defaultClock),plots:[],resources:[],agents:[],nodes:[],messages:[],audit:[],job:null,gateOpen:false};
  let selectedJob=null,letter=null,letterTimer,releaseTimer,executing=false,arrived=false,updating=false;
  const find=(list,id)=>data[list].find(r=>r.id===id);
  const busy=()=>!!data.job;
  const label=id=>{
    if(!id)return '';
    const [kind,key]=id.split(':');
    if(kind==='gate')return 'Permission Gate';
    if(kind==='add-agent')return 'Add Agent';
    if(kind==='plot'){
      const r=find('plots',key);return r?`${r.name} · Folder · ${r.permissions.join(' + ')} · Authorized`:'Connect a folder';
    }
    if(kind==='agent'){const a=find('agents',key);return a?`Enter ${a.name}’s house · ${a.role}`:'Agent';}
    if(kind==='tree'){const n=find('nodes',key);return n?`${n.name} · ${n.status}`:'External resources';}
    return '';
  };
  function update(){
    controls.hidden=!data.agent||state.shownView!=='world'||state.transitioning||!!state.panel||busy();
    progress.hidden=!data.job||state.shownView!=='world';
  }
  function draw(){
    root.querySelector('#world-id').innerHTML=`${icon('villager')}<span>${esc(data.agent.name)}<small>${data.plots.length} authorized plot${data.plots.length===1?'':'s'} · ${esc(clocks[data.clock.mode])}</small></span>`;
    const j=data.job;
    if(j){
      const caption={gate:arrived?'Waiting for permission':'Walking to the gate',travel:`Heading to ${selectedJob?.name}`,working:executing?'Working on file…':'Review file',delivery:'Bringing the file home',returning:j.operation==='copy'&&selectedJob?.status==='delivery'?'Carrying file home':'Returning home',celebrating:'Completed',meeting:letter?.id?'Waiting for a reply':'Walking to meet '+find('agents',j.peer_id)?.name};
      progress.innerHTML=`${icon(j.operation==='ask'?'villager':'chest')} <span>${esc(caption[j.stage])}</span>${arrived && ['gate','working'].includes(j.stage)&&!executing?button('Review','resume'):''}${j.stage==='meeting'?button('Conversation','history'):''}${!['returning','celebrating'].includes(j.stage)&&!executing?button('Cancel','cancel'):''}`;
    }
    renderScene();
  }
  function panel(title,html){
    dialog.innerHTML=`<section class="panel"><header class="panel-head"><h2 id="outdoor-title">${icon('sprout')}${esc(title)}</h2><button type="button" class="pixel-button close" aria-label="Close" data-world="close">${icon('close')}</button></header><div class="panel-body">${html}<p role="alert" class="error" hidden></p></div></section>`;
    if(!dialog.open)dialog.showModal();
    dialog.querySelector('.close').focus({preventScroll:true});
  }
  function fail(e){
    if(!dialog.open){toast(e.message);return;}
    const el=dialog.querySelector('.error');el.hidden=false;el.textContent=e.message;el.scrollIntoView({block:'nearest'});
  }
  async function refresh(){
    const [people,env]=await Promise.all([request('/agents'),request(api)]);
    const {job,...world}=env;
    Object.assign(data,people,world);
    state.agent=data.agent;
    document.querySelector('#house-hud h1').textContent=data.agent.id==='home'?'Oak House':`${data.agent.name}’s house`;
    draw();return job;
  }
  async function start(){
    const job=await refresh();
    if(job){selectedJob=job;resumeJob();}
    else {
      const pending=data.messages.find(m=>m.sender_id===data.agent.id&&isRunning(m));
      if(pending){letter=pending;move('meeting',{id:pending.id,peer_id:pending.receiver_id,operation:'ask'});}
      else if(location.hash==='#inside'){
        window.history.replaceState(null,'',location.pathname+location.search);
        travel('house');
      }
    }
  }
  function gate(){
    panel('Permission Gate',`<p><b>${esc(data.agent.name)}</b> can only use the folders you grant. Each folder gets its own plot.</p><div class="actions">${button('+ Connect folder','connect','','')}${button('File task','file')}${button('Access log','audit')}</div>
      ${data.resources.map(r=>`<div class="item-detail"><b>${esc(r.name)}</b> · ${r.status==='authorized'?esc(r.permissions.join(' + ')):'Revoked or expired'}<p class="stamp">${esc(r.path)}</p><div class="actions">${r.status==='authorized'?button('Use plot','file',r.id):''}${button('Permissions','edit-grant',r.id)}${r.status==='authorized'?button('Revoke','revoke',r.id,'danger'):''}</div></div>`).join('')||'<p class="empty">No folders connected yet.</p>'}<p class="hint">Private workspace · ${esc(data.workspace)}</p>`);
  }
  function rights(record,job){
    const checked=new Set([...(record?.permissions||[]),...(job?.required||[])]);
    if(!checked.size)checked.add('read');
    const target=job||record;
    panel(job?'Permission Request':'Edit permissions',`<p><b>${esc(data.agent.name)} → ${esc(target.name)}</b></p><p class="stamp">${esc(target.path)}</p>
      <p>${job?`Reason: ${esc(operations[job.operation]||'Connect this folder to a plot')} ${esc(job.filename)}.`:'Choose exactly what this agent can do.'}</p>
      <form data-env="grant" data-resource="${esc(record?.id||'')}"><fieldset><legend>Folder access</legend>${Object.entries(modes).map(([k,v])=>`<label><input type="checkbox" name="permissions" value="${k}" ${checked.has(k)?'checked':''}> ${v}</label>`).join('')}</fieldset>
      <p class="hint">Direct .txt and .md files only. Editing requires Read and a separate overwrite confirmation. No subfolders or deletion.</p>
      ${selectField('Access duration','duration',{session:'This server session',persistent:'Until revoked'},record?.duration)}<div class="actions">${job?button('Deny','deny','','danger'):button('Back','gate')}${submit(job?'Grant Access':'Save permissions')}</div></form>`);
  }
  let instructions='';
  function fromChat(text){
    const action=text.match(/\b(read|edit|update|modify|revise|rewrite|copy|create|search)\b/i)?.[1]?.toLowerCase();
    const file=text.match(/\b[\w()-]+\.(?:txt|md)\b/i)?.[0] || (/\breadme\b/i.test(text)?'README.md':'');
    if(!action || !file || busy())return false;
    const operation=({edit:'modify',update:'modify',rewrite:'modify',revise:'modify'})[action]||action;
    const matches=data.resources.filter(r=>text.toLowerCase().includes(r.name.toLowerCase()));
    const chosen=matches.length===1?matches[0]:null;
    const name=text.match(/\b(?:my|the)\s+([\w-]+)\s+(?:project|folder)\b/i)?.[1]||'';
    close();travel('world',()=>folderForm(chosen?.id||'',false,{name,filename:file,operation,instructions:text}));
    return true;
  }
  function folderForm(id='',connect=false,draft={}){
    instructions=draft.instructions||'';
    const resource=find('resources',id);
    panel(connect?'Connect a folder':'File task',`<form data-env="file" data-resource="${esc(id)}">${resource?`<b>${esc(resource.name)}</b><p class="stamp">${esc(resource.path)}</p>`:field('Plot name','name',`maxlength="40" value="${esc(draft.name)}" placeholder="Project notes"`)+field('Absolute path to an existing local folder','path','maxlength="512" autocomplete="off"')}
      ${connect?'<input type="hidden" name="operation" value="connect">':selectField('Operation','operation',operations,draft.operation)+field('File name or search term','filename',`maxlength="150" placeholder="README.md" value="${esc(draft.filename)}"`)+`<label class="label" id="new-content" hidden>New file content<textarea name="content" class="field" rows="5" maxlength="64000"></textarea></label>`}
      <p class="hint">Choose a single folder, not a drive. Only direct UTF-8 .md and .txt files are supported. Only the optional AI draft step sends text to your model, with your permission.</p>
      <div class="actions">${button('Back','gate')}${submit(connect?'Request access':'Start task')}</div></form>`);
    const op=dialog.querySelector('[name=operation]');
    if(!connect){const toggle=()=>dialog.querySelector('#new-content').hidden=op.value!=='create';op.onchange=toggle;toggle();}
  }
  function audit(){panel('Recent access',`${button('Back','gate')}${data.audit.map(a=>`<div class="item-detail"><b>${esc(a.action)} · ${esc(a.status)}</b><p>${esc(a.name)} ${esc(a.filename)}</p><small>${esc(dateTime(a.created_at))}</small></div>`).join('')||'<p>No activity yet.</p>'}`);}
  function nodes(){panel('External resources',`<div class="actions">${button('Connect folder','connect','','')}${button('Add resource','add-node')}</div>${data.nodes.map(n=>`<div class="env-row"><span>${esc(n.name)}<small>${esc(n.status)}</small></span>${button('Details','tree',n.id)}</div>`).join('')}`);}
  function node(n){
    if(!n)return nodes();
    panel(n.name,`<p>${esc(n.type)} · ${esc(n.status)}</p><p>${n.type==='folder'?'Select a local folder and review the requested rights at the gate.':'This connector is not configured. Adding a tree does not grant access or send data. A provider connector and explicit permission are required.'}</p><div class="actions">${button('All resources','nodes')}${n.type==='folder'?button('Request access','connect','',''):''}</div>`);
  }
  function clock(){
    panel('World time',`<form data-env="clock">${selectField('Lighting','mode',clocks,data.clock.mode)}<div class="form-row">${['Sunrise','Day','Sunset','Night'].map((k,i)=>field(`${k} begins (hour)`,'hour',`type="number" min="0" max="23" value="${data.clock.hours[i]}"`)).join('')}</div><p class="hint">Local time follows this computer’s clock. Choose a phase for a lighting preview, not a weather report.</p>${submit('Apply time')}</form>`);
  }
  function agents(){
    panel('Agents',`<b>${esc(data.agent.name)} · ${esc(data.agent.role)}</b><p class="stamp">Workspace: ${esc(data.workspace)}</p><div class="actions">${button('Messages','history')}${button(data.agent.a2a_enabled?'Disable communication':'Enable communication','opt')}</div>${data.agents.filter(a=>a.id!==data.agent.id).map(a=>`<div class="env-row"><span>${esc(a.name)}<small>${esc(a.role)} · ${a.zone_id===data.agent.zone_id?'Shared zone':'Separate zone'}</small></span>${button('Visit','agent',a.id)}</div>`).join('')}<p class="hint">Use the wooden + sign beside the front door to add an agent. Each agent needs separate grants.</p>`);
  }
  function agent(a){
    if(!a)return agents();
    panel(a.name,`<p>${esc(a.role)} · ${a.zone_id===data.agent.zone_id?'Shared zone':'Separate zone'}</p><div class="actions">${button('Switch agent','switch',a.id)}${button('History','history')}</div>${data.agent.a2a_enabled && a.a2a_enabled!==false?`<form data-env="ask" data-peer="${esc(a.id)}"><label class="label">Request assistance<textarea class="field" rows="5" name="content" maxlength="3000" required placeholder="Review this short project description…"></textarea></label><p class="hint">Only include text you want both agents and the configured model to see. No files or private memories are attached.</p>${submit('Send request')}</form>`:'<p>Communication is disabled.</p>'}`);
  }
  function newAgent(){panel('Create New Agent',`<form data-env="agent">${field('Agent name','name','maxlength="32"')}${field('Agent role','role','maxlength="100"')}${field('Workspace label','workspace','pattern="[A-Za-z0-9_]{1,24}" value="notes"')}${selectField('Permission zone','zone',{same:'Existing zone',new:'Create new zone'})}<fieldset><legend>Memory · start fresh or import selected</legend>${state.data.memories.filter(m=>m.enabled).map(m=>`<label><input type="checkbox" name="memory_ids" value="${esc(m.id)}"> ${esc(m.title)}</label>`).join('')||'Start fresh'}</fieldset><div class="actions">${button('Cancel','agents')}${submit('Create Agent')}</div></form>`);}
  function history(){
    panel('Agent communication',`${data.messages.map(m=>`<article class="item-detail"><b>${esc(find('agents',m.sender_id)?.name)} → ${esc(find('agents',m.receiver_id)?.name)}</b> · ${esc(m.status)}<p>${esc(m.content)}</p>${m.reply?`<h3>Reply</h3><p>${esc(m.reply)}</p>`:''}${m.result?`<h3>Follow-up</h3><p>${esc(m.result)}</p>`:''}${m.error?`<p>${esc(m.error)}</p>`:''}<small>${esc(dateTime(m.created_at))}</small></article>`).join('')||'<p>No messages yet.</p>'}${button('Refresh','history')}`);
  }
  function move(stage,props={}){
    arrived=false;
    data.job={...data.job,...props,stage};draw();
    const id=data.job.id;
    if(!hasScene())queueMicrotask(()=>reached(id,stage));
  }
  function back(success=false){move('returning',{success,carrying:selectedJob?.status==='delivery'});}
  function release(){
    selectedJob=null;letter=null;data.job=null;arrived=false;executing=false;draw();
  }
  function resumeJob(){
    const j=selectedJob;
    move(j.status==='pending'?'gate':'travel',{id:j.id,operation:j.operation,plot_id:j.resource_id});
  }
  function review(){
    const j=selectedJob;
    panel('Review changes',`<p><b>${esc(j.name)} / ${esc(j.filename)}</b></p><details><summary>Original text</summary><pre>${esc(j.original)}</pre></details><details><summary>Ask your twin to draft an edit</summary><form data-env="draft">${field('Instructions','instructions',`maxlength="2000" value="${esc(instructions.slice(0,2000))}" placeholder="Improve the introduction…"`)}<label><input type="checkbox" required> Send the original file text and instructions to my configured model. This replaces only the draft below.</label><div>${submit('Generate draft')}</div></form></details><form data-env="overwrite"><label class="label">Replacement text<textarea name="content" rows="9" maxlength="64000" class="field">${esc(j.content||j.original)}</textarea></label><label><input type="checkbox" required name="confirm"> Replace this existing file on disk</label><div class="actions">${button('Cancel task','cancel')}${submit('Confirm overwrite')}</div></form>`);
  }
  async function result(j){
    selectedJob=j;
    if(j.status==='review'){arrived=true;draw();review();return;}
    if(j.status==='delivery'){back();return;}
    if(j.artifact_id){state.unread=true;save('unread',true);await syncData();}
    if(j.operation==='read'||j.operation==='search')panel(j.filename||'Search results',`<pre>${esc(j.output?.content||'No text found.')}</pre>${button('Done','close')}`);
    else toast(j.output?.saved_path?'Saved to workspace and Artifact Chest.':'File task completed.');
    await refresh();
    if(j.operation==='copy')celebrate();else back(true);
  }
  function celebrate(){move('celebrating');clearTimeout(releaseTimer);releaseTimer=setTimeout(release,1300);}
  async function run(path,body={}){
    executing=true;draw();
    try {const j=await call(`${api}/jobs/${selectedJob.id}/${path}`,body);executing=false;await result(j);}
    catch(e){executing=false;toast(e.message);if(data.job?.stage==='returning')release();else back();}
  }
  async function reached(id,stage){
    if(!data.job ||id!==data.job.id||stage!==data.job.stage||arrived)return;
    arrived=true;draw();
    if(stage==='gate') rights(find('resources',selectedJob.resource_id),selectedJob);
    if(stage==='travel'){
      if(selectedJob.status==='delivery'){back();return;}
      move('working');
      if(selectedJob.status==='review'){arrived=true;draw();review();}
      else await run('execute');
    }
    if(stage==='meeting'){
      try {
        if(!letter.id){executing=true;draw();letter=await call('/messages',letter);executing=false;draw();}
        await checkMessage();
      }catch(e){executing=false;toast(e.message);back();}
    }
    if(stage==='returning'){
      if(selectedJob?.status==='delivery'){selectedJob.status='delivering';await run('deliver');}
      else if(data.job.success)celebrate();else release();
    }
  }
  async function checkMessage(){
    if(!letter?.id||data.job?.stage!=='meeting')return;
    const people=await request('/agents');
    if(!letter||data.job?.stage!=='meeting')return;
    Object.assign(data,people);
    letter=find('messages',letter.id)||letter;
    if(isRunning(letter)){letterTimer=setTimeout(()=>checkMessage().catch(e=>{toast(e.message);back();}),1000);return;}
    history();back(letter.status==='completed');
  }
  async function cancel(denied=false){
    if(executing)return;
    clearTimeout(letterTimer);
    if(letter?.id)await call(`/messages/${letter.id}/cancel`);
    if(selectedJob)selectedJob=await call(`${api}/jobs/${selectedJob.id}/${denied?'deny':'cancel'}`);
    dialog.close();toast(denied?'Permission denied. No file was accessed.':'Task cancelled.');back();
  }
  function select(id){
    if(busy())return true;
    if(!label(id))return false;
    const [kind,key]=id.split(':');
    if(kind==='gate')gate();
    else if(kind==='add-agent'){
      if(data.agents.length>=4)toast('This world already has four agents.');else newAgent();
    }else if(kind==='tree')node(find('nodes',key));
    else if(kind==='agent'&&find('agents',key))enterHouse(key);
    else if(kind==='plot')folderForm(find('plots',key)?.id);
    return true;
  }
  function enterHouse(key){
    if(state.chat.controller || state.chat.extracting){toast('Finish the current conversation request before switching agents.');return;}
    location.assign(`/?agent=${encodeURIComponent(key)}#inside`);
  }
  async function action(act,key){
    const r=find('resources',key);
    switch(act){
      case 'close':dialog.close();break;
      case 'gate':await refresh();gate();break;
      case 'audit':await refresh();audit();break;
      case 'nodes':nodes();break;
      case 'tree':node(find('nodes',key));break;
      case 'agents':await refresh();agents();break;
      case 'agent':agent(find('agents',key));break;
      case 'switch':enterHouse(key);break;
      case 'history':await refresh();history();break;
      case 'opt':await call('/agents/current',{a2a_enabled:!data.agent.a2a_enabled},'PATCH');await refresh();agents();break;
      case 'add-node':panel('Add resource',`<form data-env="node">${field('Resource name','name','maxlength="38"')}${selectField('Resource type','type',{cloud:'Cloud service',application:'Application'})}<p class="hint">A new tree is an unconnected entry, not an authorization.</p>${submit('Add tree')}</form>`);break;
      case 'clock':clock();break;
      case 'file':folderForm(key);break;
      case 'connect':folderForm('',true);break;
      case 'edit-grant':rights(r);break;
      case 'revoke':await call(`${api}/resources/${key}/revoke`);await refresh();gate();break;
      case 'deny':await cancel(true);break;
      case 'cancel':await cancel();break;
      case 'resume':if(selectedJob?.status==='review')review();else rights(find('resources',selectedJob.resource_id),selectedJob);break;
    }
  }
  function available(){
    if(busy()||working(state.task)||state.chat.controller||state.taskStarting)throw Error('Finish the current task before starting another.');
  }
  async function submitForm(form){
    const f=new FormData(form),v=Object.fromEntries(f),key=form.dataset.resource;
    switch(form.dataset.env){
      case 'clock':{
        const hours=f.getAll('hour').map(Number);
        if(hours.some((h,i)=>i&&h<=hours[i-1]))throw Error('Enter increasing hours from sunrise to night.');
        data.clock={mode:v.mode,hours};save('clock',data.clock);dialog.close();draw();break;
      }
      case 'node':await call(`${api}/nodes`,v);await refresh();nodes();break;
      case 'agent':await call('/agents',{name:v.name,role:v.role,workspace:v.workspace,new_zone:v.zone==='new',memory_ids:f.getAll('memory_ids')});await refresh();agents();break;
      case 'ask':available();letter={receiver_id:form.dataset.peer,content:v.content};dialog.close();move('meeting',{id:crypto.randomUUID(),peer_id:letter.receiver_id,operation:'ask'});break;
      case 'file':{
        available();
        if(key)v.resource_id=key;
        selectedJob=await call(`${api}/jobs`,v);dialog.close();resumeJob();break;
      }
      case 'grant':{
        const rights={permissions:f.getAll('permissions'),duration:v.duration};
        if(!rights.permissions.length)throw Error('Select at least one permission.');
        if(!busy()){await call(`${api}/resources/${key}`,rights,'PUT');await refresh();gate();break;}
        selectedJob=await call(`${api}/jobs/${selectedJob.id}/grant`,rights);
        dialog.close();data.gateOpen=true;await refresh();
        setTimeout(()=>{data.gateOpen=false;draw();},1250);
        if(selectedJob.status==='completed'){toast('Folder connected.');back(true);}else resumeJob();break;
      }
      case 'draft':{
        const submitter=form.querySelector('[type=submit]');
        submitter.disabled=true;submitter.textContent='Drafting…';
        try {
          const draft=await request(`${api}/jobs/${selectedJob.id}/draft`,{method:'POST',timeout:70000,body:{instructions:v.instructions,share_text:true}});
          selectedJob.content=draft.content;
          const edit=dialog.querySelector('[data-env=overwrite]');
          edit.elements.content.value=draft.content;edit.elements.confirm.checked=false;
          form.closest('details').open=false;edit.elements.content.focus();
        } finally {submitter.disabled=false;submitter.textContent='Generate draft';}
        break;
      }
      case 'overwrite':dialog.close();await run('confirm',{content:v.content,revision:selectedJob.revision,overwrite:true});break;
    }
  }
  async function handle(fn){
    if(updating)return;updating=true;
    try{await fn();}catch(e){fail(e);}finally{updating=false;}
  }
  root.addEventListener('click',e=>{const b=e.target.closest('[data-world]');if(b)handle(()=>action(b.dataset.world,b.dataset.key));});
  dialog.addEventListener('submit',e=>{e.preventDefault();handle(()=>submitForm(e.target));});
  document.getElementById('panel-root').addEventListener('click',e=>{
    if(e.target.closest('[data-lighting]')){close();clock();}
    if(e.target.closest('[data-folder-task]')){close();travel('world',()=>folderForm());}
  });
  const exchange=document.createElement('div');
  exchange.className='proactive';exchange.hidden=true;root.append(exchange);
  function position(scene){
    const p=data.job?.stage==='meeting'&&letter?.id&&!dialog.open&&scene.project('bubble');
    exchange.hidden=!p;
    if(p){
      exchange.textContent=`${data.agent.name} → ${find('agents',data.job.peer_id)?.name}: Waiting for a reply…`;
      exchange.style.left=`${Math.max(155,Math.min(innerWidth-155,p.x))}px`;
      exchange.style.top=`${Math.max(100,p.y)}px`;
    }
  }
  return {data,start,update,label,busy,select,reached,fromChat,position};
}
