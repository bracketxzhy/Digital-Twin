const iconPaths = {
  sprout:'<path fill="#273c24" d="M7 15h3V8h5V2H9v2H7v3H5V4H0v2h2v2h2v3h3z"/><path fill="#a9cd6e" d="M8 14h1V8h4V6h1V3h-4v2H8zM1 5h3v2h2v4H4V9H3V8H1z"/>',
  door:'<path fill="#2a271e" d="M2 1h12v15H2z"/><path fill="#bb8a4e" d="M3 2h10v13H3z"/><path fill="#69472c" d="M5 3h6v5H5zm0 7h6v4H5z"/><path fill="#e6bc71" d="M6 4h4v3H6zm0 7h4v2H6zm5-2h2v1h-2z"/>',
  settings:'<path fill="#e9e5ce" d="M6 1h4v2h2V2h2v3h-1v1h2v4h-2v1h1v3h-2v-1h-2v2H6v-2H4v1H2v-3h1v-1H1V6h2V5H2V2h2v1h2zm0 5v4h4V6z" fill-rule="evenodd"/>',
  chest:'<path fill="#4d3524" d="M1 3h14v11H1z"/><path fill="#b78345" d="M2 4h12v4H2zm0 6h12v3H2z"/><path fill="#efbf63" d="M2 4h12v1H2zm5 4h2v4H7z"/><path fill="#805734" d="M2 12h12v1H2z"/>',
  villager:'<path fill="#493428" d="M3 1h10v13H3z"/><path fill="#c28c67" d="M4 2h8v11H4z"/><path fill="#764b39" d="M4 5h8v2H4zm3 3h3v4H7z"/><path fill="#f3e7bc" d="M4 7h3v2H4zm5 0h3v2H9z"/><path fill="#547c31" d="M5 7h1v2H5zm5 0h1v2h-1z"/><path fill="#e0a57a" d="M7 8h2v3H7z"/>',
  writer:'<path fill="#504437" d="M2 14h2v-2h2v-2h3V8h2V6h2V4h1V1h-4v2H8v2H6v2H5v3H3v2H2z"/><path fill="#fcf4df" d="M11 2h2v2h-1v2h-2v2H8v2H6V7h1V5h2V3h2z"/><path fill="#b8b2a0" d="M4 11h2v1H4zm3-3h3v1H7z"/>',
  research:'<path fill="#7b725c" d="M1 1h1v14H1zM7 1h2v14H7zm7 0h1v14h-1zM1 1h14v1H1zm0 6h14v2H1zm0 7h14v1H1zM3 3h2v2H3zm2 2h2v2H5zm4 4h2v2H9zm2 2h2v2h-2zM3 11h2v2H3zm8-8h2v2h-2z"/><path fill="#fcf7da" d="M2 2h12v1H2zm0 6h12v1H2zm0 5h12v1H2zM7 2h1v12H7z"/>',
  analyzer:'<path fill="#513c28" d="M1 13h2v-2h2V9h2V7h2V5h2V4H9V2h4v2h2v5h-2V7h-2v2H9v2H7v2H5v2H1z"/><path fill="#64b9aa" d="M5 1h6v1h3v2h1v4h-2V5h-2V4H8V3H5z"/><path fill="#a9784d" d="M3 12h2v-2h2V8h2V6h2v2H9v2H7v2H5v2H3z"/>',
  planner:'<path fill="#4a3b2c" d="M2 2h12v13H2z"/><path fill="#925541" d="M2 2h3v13H2zm3 0h8v9H5z"/><path fill="#f4dfaa" d="M5 11h8v3H5z"/><path fill="#c08d5d" d="M7 4h4v4H7z"/>',
  memory:'<path fill="#4e493b" d="M4 2h8v2h2v8h-2v2H4v-2H2V4h2z"/><path fill="#d4c9a9" d="M5 3h6v2h2v6h-2v2H5v-2H3V5h2z"/><path fill="#9f4641" d="M6 9h2V7h2V5h2v3h-2v2H8v2H6z"/>',
  automation:'<path fill="#552b28" d="M2 8h2V5h3V3h4v2h2v2h2v6h-4v2H5v-2H2z"/><path fill="#b44e3d" d="M4 8h2V6h3V4h2v3h2v5h-3v2H6v-2H4z"/><path fill="#eb8966" d="M5 8h2V6h3v2H8v2H5zm5 2h2v2h-2z"/>',
  note:'<path fill="#6d5840" d="M3 1h8v2h2v2h1v10H3z"/><path fill="#f2e0ac" d="M4 2h6v4h3v8H4z"/><path fill="#9e8561" d="M6 7h5v1H6zm0 2h5v1H6zm0 2h3v1H6z"/>',
  spark:'<path fill="#8b662e" d="M7 1h2v4h2v2h4v2h-4v2H9v4H7v-4H5V9H1V7h4V5h2z"/><path fill="#f1cb67" d="M7 5h2v2h2v2H9v2H7V9H5V7h2z"/>',
  close:'<path fill="#eee7cb" d="M3 3h2v2h2v2h2V5h2V3h2v2h-2v2H9v2h2v2h2v2h-2v-2H9V9H7v2H5v2H3v-2h2V9h2V7H5V5H3z"/>'
};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const icon = (name) => `<span data-icon="${esc(name)}" aria-hidden="true">${iconSvg(name)}</span>`;
export const iconSvg = (name) => `<svg viewBox="0 0 16 16" aria-hidden="true">${iconPaths[name] || iconPaths.note}</svg>`;
export const dateTime = (s) => s && isFinite(Date.parse(s)) ? new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short'}).format(new Date(s)) : '—';
export const categories = ['Personal Profile','Preferences','Experience','Knowledge','Relationships','Projects','Interaction History'];
export const toolNames = {writer:'Writer',research:'Research',analyzer:'Analyzer',planner:'Planner',memory:'Memory Retrieval',automation:'Automation'};
export const working = (task) => Boolean(task && ['queued','pending','running'].includes(task.status));

function btn(text, act, kind='', id='') {
  return `<button type="button" class="pixel-button ${kind}" data-act="${act}"${id ? ` data-id="${esc(id)}"` : ''}>${text}</button>`;
}
const warn = msg => msg ? `<p class="error" role="alert">${esc(msg)}</p>` : '';
const empty = msg => `<p class="empty">${msg}</p>`;
const options = (values, active) => values.map(n=>`<option${n===active?' selected':''}>${esc(n)}</option>`).join('');
const meta = (label, value) => `<span>${label}: ${esc(value)}</span>`;
const source = (v) => typeof v === 'object' && v !== null ? JSON.stringify(v) : v || 'Manual';
const badge = (text, warm=false) => `<span class="badge${warm?' warn':''}">${esc(text)}</span>`;
const checks = rec => `<div class="actions"><label><input type="checkbox" name="important" ${rec.important?'checked':''}> Important</label><label><input type="checkbox" name="enabled" ${rec.enabled!==false?'checked':''}> Include in context</label></div>`;
const close = `<button type="button" class="pixel-button close" data-act="close" aria-label="Close panel">${icon('close')}</button>`;
function head(title, sub, art) {
  return `<header class="panel-head"><div><h2 id="panel-title">${icon(art)} ${esc(title)}</h2><p>${esc(sub)}</p></div>${close}</header>`;
}
function modal(title, sub, art, body, small=false) {
  return `<div class="overlay" data-act="backdrop"><section role="dialog" aria-modal="true" aria-labelledby="panel-title" class="panel${small?' panel-small':''}">${head(title,sub,art)}<div class="panel-body">${body}</div></section></div>`;
}
function slots(items, selected, act, icons) {
  let markup = items.map(rec=>`<button type="button" title="${esc(rec.title)}" data-act="${act}" data-id="${esc(rec.id)}" aria-pressed="${selected===rec.id}" data-off="${rec.enabled===false}" data-star="${!!rec.important}">${icon(icons(rec))}<span>${esc(rec.title)}</span></button>`).join('');
  for (let n=items.length;n<Math.max(6,Math.ceil(items.length/6)*6);n++) markup += '<button type="button" disabled aria-hidden="true"></button>';
  return `<div class="inventory">${markup}</div>`;
}
const categoryIcons = { 'Personal Profile':'villager','Preferences':'spark','Experience':'analyzer','Knowledge':'planner','Relationships':'sprout','Projects':'chest','Interaction History':'note'};

function memory(s) {
  const matches = s.data.memories.filter(rec => (!s.filters.category || rec.category===s.filters.category) && `${rec.title} ${rec.content}`.toLowerCase().includes(s.filters.search.toLowerCase().trim()));
  const selected = s.data.memories.find(r=>r.id===s.selected);
  const editing = s.editor==='new' ? {category:s.filters.category || categories[0]} : s.editor==='edit' ? selected : null;
  let detail = '';
  if (editing) {
    detail = `<form class="item-detail" data-form="memory"><h3>${s.editor==='new'?'New memory':'Edit memory'}</h3><label class="label">Title<input class="field" name="title" required maxlength="120" value="${esc(editing.title)}"></label><label class="label">Category<select name="category" class="field">${options(categories,editing.category)}</select></label><label class="label">What should your twin remember?<textarea class="field" name="content" required maxlength="6000" rows="4">${esc(editing.content)}</textarea></label>${checks(editing)}<div class="actions"><button type="submit" class="pixel-button">Save memory</button>${btn('Cancel','cancel-edit','secondary')}</div></form>`;
  } else if (selected) {
    detail = `<div class="item-detail"><h3>${esc(selected.title)}</h3><div class="actions">${badge(selected.category)}${badge(selected.enabled===false?'Disabled':'Enabled')}${selected.important?badge('Important',true):''}</div><p>${esc(selected.content)}</p><p class="stamp">${meta('Source',source(selected.source))}<br>${meta('Created',dateTime(selected.created_at))}<br>${meta('Updated',dateTime(selected.updated_at))}</p><div class="actions">${btn('Edit','edit')}${btn(selected.important?'Unmark':'Mark important','star-memory','secondary')}${btn(selected.enabled===false?'Enable':'Disable','toggle-memory','secondary')}${btn('Delete','delete-memory','danger')}</div></div>`;
  }
  return modal('Memory Chest','Things your twin knows about you.','chest',`${warn(s.panelError)}<div class="filter-bar"><input class="field" type="search" id="memory-search" aria-label="Search memories" placeholder="Search memories…" value="${esc(s.filters.search)}"><select class="field" id="memory-category" aria-label="Filter category"><option value="">All categories</option>${options(categories,s.filters.category)}</select>${btn('+ New memory','new-memory')}</div>${slots(matches,s.selected,'select-memory',r=>categoryIcons[r.category] || 'note')}${matches.length?'':empty(s.data.memories.length?'No memories match your filters.':'Empty chest. Add a memory or review suggestions from a conversation.')}${detail}`);
}

function artifacts(s) {
  const selected = s.data.artifacts.find(r=>r.id===s.selected);
  let detail = '';
  if (selected && s.editor==='edit') {
    detail = `<form class="item-detail" data-form="artifact"><h3>Edit artifact</h3><label class="label">Name<input class="field" name="title" required maxlength="120" value="${esc(selected.title)}"></label><label class="label">Content<textarea class="field" name="content" required maxlength="30000" rows="8">${esc(selected.content)}</textarea></label><div class="actions"><button class="pixel-button" type="submit">Save artifact</button>${btn('Cancel','cancel-edit','secondary')}</div></form>`;
  } else if (selected) {
    detail = `<div class="item-detail"><h3>${esc(selected.title)}</h3><div class="actions">${badge(selected.type || toolNames[selected.tool_id] || 'Artifact')}${badge(selected.status || 'Saved')}</div><pre class="artifact-preview">${esc(selected.content)}</pre><p class="stamp">${meta('Created',dateTime(selected.created_at))}<br>${meta('Task',selected.task_id || '—')}</p><div class="actions">${btn('Copy','copy-artifact')}${btn('Download','download-artifact','secondary')}${btn('Edit','edit','secondary')}${selected.tool_id?btn('Run again','rerun','secondary'):''}${btn('Delete','delete-artifact','danger')}</div></div>`;
  }
  return modal('Artifact Chest','Things your twin has made for you.','chest',`${warn(s.panelError)}${slots(s.data.artifacts,s.selected,'select-artifact',r=>r.tool_id||'note')}${s.data.artifacts.length?'':empty('Empty chest. Run an item from the Tool Wall to create your first artifact.')}${detail}`);
}

const toolExamples = {writer:'Write a welcome email for a new teammate.',research:'Organize these source notes into a research brief…',analyzer:'Paste text or data and describe what to analyze…',planner:'Plan a three-day sprint for this project…',memory:'What do we know about my current project?',automation:'Outline a repeatable workflow for weekly reporting…'};
function taskBox(s) {
  const task=s.task;
  if (!task) return '';
  return `<div class="task-box"><div><strong>${esc(toolNames[task.tool_id] || task.tool_id)}: ${esc(task.status)}</strong>${task.error?`<p class="hint">${esc(task.error)}</p>`:''}</div>${working(task)?btn('Cancel','cancel-task','secondary'):task.status==='completed'?btn('Open artifact','task-artifact','secondary'):''}</div>`;
}
function tool(s) {
  const def = s.data.tools.find(t=>t.id===s.tool);
  const modelOnly = ['research','automation'].includes(s.tool);
  const disabled = working(s.task) || !!s.chat.controller;
  return modal(toolNames[s.tool] || 'Tool Wall',modelOnly ? 'Model only · no external actions' : s.tool==='memory' ? 'Local memory search' : 'Tool Wall',s.tool,`${warn(s.panelError)}<p>${esc(def?.description || 'Give your twin a specific task and save the result to the Artifact Chest.')}</p>${modelOnly ? '<p class="hint">The twin works from your input. It cannot browse the web or run external actions.</p>' : ''}${taskBox(s)}<form data-form="tool"><label class="label">${s.tool==='memory'?'Search query':'Task instructions'}<textarea class="field" name="input" rows="5" maxlength="12000" required placeholder="${esc(toolExamples[s.tool])}">${esc(s.toolDraft?.input)}</textarea></label>${s.tool==='memory'?'':`<label class="label">Output preferences (optional)<input class="field" name="preferences" maxlength="160" placeholder="Format, language, audience…" value="${esc(s.toolDraft?.preferences)}"></label><label><input name="use_memories" type="checkbox" ${s.toolDraft?.useMemories?'checked':''}> Include relevant memories</label>`}<div class="actions"><button class="pixel-button" type="submit" ${disabled?'disabled':''}>Run tool</button>${disabled?'<span class="hint">The twin is already working.</span>':''}</div></form>`,true);
}

function settings(s) {
  return modal('World Settings','Local homestead controls','settings',`${warn(s.panelError)}${s.agent?'<button type="button" class="pixel-button secondary" data-lighting>World time & lighting</button>':''}<label class="label"><span><input id="reduce-motion" type="checkbox" ${s.reducedMotion?'checked':''}> Reduce motion</span></label><p class="hint">Saved memories and artifacts stay in this local world. Enabled memories may be sent to the configured AI service when requested.</p><form data-form="reminder"><label class="label">Reminder<input class="field" name="message" maxlength="250" placeholder="What should your twin tell you?" required></label><div class="actions"><label class="label">In minutes <input class="field" name="minutes" type="number" min="1" max="10080" value="1" required></label><button class="pixel-button" type="submit">Set reminder</button></div></form><div class="item-detail"><p class="hint">Try the doorstep animation with a labeled demo message from the local server.</p>${btn('Trigger demo event','demo','secondary')}</div><div class="item-detail"><a href="/about" target="_blank" rel="noopener">About Digital Twin World ↗</a></div>`,true);
}

function chat(s) {
  return `<section class="drawer" role="region" aria-labelledby="panel-title"><header class="panel-head"><div><h2 id="panel-title">${icon('villager')} ${esc(s.agent?.name || 'Your Twin')}</h2><p><i class="status-dot" id="status-dot"></i><span id="chat-status" aria-live="polite"></span></p></div>${close}</header><div class="chat-context" id="chat-context"></div><div class="chat-messages" id="chat-messages" aria-label="Conversation" tabindex="0"></div><form class="chat-compose" data-form="chat"><div id="compose-error"></div><label for="chat-input" class="sr-only">Message your twin</label><textarea id="chat-input" class="field" name="prompt" maxlength="12000" rows="2" placeholder="Message your twin…"></textarea><div class="actions"><label><input type="checkbox" id="use-memories" checked> Use memories</label>${btn('Regenerate','regenerate','secondary')}${btn('Stop','stop','danger')}<button class="pixel-button" type="submit" id="send-chat">Send</button></div></form></section>`;
}

export function makePanel(s) {
  return ({memory,artifacts,tool,settings,chat})[s.panel]?.(s) || '';
}

export function updateChat(root,s) {
  const chat = s.chat;
  const status = working(s.task) ? `Working · ${toolNames[s.task.tool_id] || s.task.tool_id}` : chat.controller ? (chat.partial?'Replying…':'Thinking…') : 'Available to talk';
  root.querySelector('#chat-status').textContent = status;
  root.querySelector('#status-dot').classList.toggle('busy',!!chat.controller || working(s.task));
  root.querySelector('#use-memories').checked=chat.useMemories;
  root.querySelector('[data-act="stop"]').hidden=!chat.controller;
  root.querySelector('[data-act="regenerate"]').disabled=!!chat.controller || working(s.task) || !chat.messages.some(m=>m.role==='user');
  root.querySelector('#send-chat').disabled=!!chat.controller || working(s.task);
  root.querySelector('#compose-error').innerHTML = warn(chat.error);
  const context = root.querySelector('#chat-context');
  const names = chat.used.map(m=>m.title).join(', ');
  const task = taskBox(s);
  const notice = chat.event ? `<div class="stamp">${badge(chat.event.mock?'DEMO':chat.event.type,true)} ${esc(chat.event.message)} <span aria-label="Event time">${esc(dateTime(chat.event.created_at))}</span> ${btn('Clear','clear-chat-event','secondary')}</div>` : '';
  const candidateButton = chat.messages.some(m=>m.role==='user') && !chat.controller ? `<button type="button" class="pixel-button secondary" data-act="extract" ${chat.extracting?'disabled':''}>${chat.extracting?'Finding candidates…':'Find memories to save'}</button>` : '';
  const contextHtml = `<p class="stamp">${names?`Used memories: ${esc(names)}`:'No personal memory used in the latest turn.'}${chat.streaming===false?' · Non-streaming response':''}</p>${notice}${task}${candidateButton}${s.agent?'<button type="button" class="pixel-button secondary" data-folder-task>File task</button>':''}`;
  if (context.dataset.markup!==contextHtml) {context.innerHTML=contextHtml;context.dataset.markup=contextHtml;}
  const list = root.querySelector('#chat-messages');
  const isBottom = list.scrollHeight-list.scrollTop-list.clientHeight<65;
  const pending = list.querySelector('#pending-message>div');
  if (chat.controller && pending) {
    pending.textContent=chat.partial || 'Thinking…';
    if(isBottom) list.scrollTop=list.scrollHeight;
    return;
  }
  let listHtml = chat.messages.map(m=>`<article class="message ${m.role==='user'?'user':''}"><strong>${m.role==='user'?'YOU':'YOUR TWIN'}${m.stopped?' · STOPPED':''}</strong><div>${esc(m.content)}</div></article>`).join('');
  if (chat.controller) listHtml += `<article class="message pending" id="pending-message"><strong>YOUR TWIN</strong><div>${esc(chat.partial || 'Thinking…')}</div></article>`;
  if (!listHtml) listHtml = empty('Your twin is listening. Ask a question, or tell them something about yourself.');
  if (chat.candidates.length) listHtml += `<h3>Suggested memories</h3>${chat.candidates.map((m,i)=>`<article class="candidate"><strong>${esc(m.title)}</strong><p>${esc(m.content)}</p><p class="stamp">${esc(m.category)} · not saved yet</p><div class="actions">${btn('Save','accept-memory','',String(i))}${btn('Skip','skip-memory','secondary',String(i))}</div></article>`).join('')}`;
  if (list.dataset.markup !== listHtml) {list.innerHTML=listHtml;list.dataset.markup=listHtml;if(isBottom || chat.candidates.length) list.scrollTop=list.scrollHeight;}
}
