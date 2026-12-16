// This adapter is bundled only for the standalone tour. All changes vanish on refresh.
import {toolNames} from './panels.js';
const now=()=>new Date().toISOString();
let serial=0;
const make=fields=>({id:`tour-${++serial}`,created_at:now(),updated_at:now(),...fields});
const remember=(title,category,content)=>make({title,category,content,source:'Sample notebook',enabled:true,important:false});
const memories=[
  remember('Book club','Projects','Our book club meets at Oak Library on Saturday at 3 pm. This month the theme is travel writing.'),
  remember('Writing style','Preferences','Keep invitations warm and brief. Always include a time and place.'),
  remember('The reading room','Knowledge','The upstairs reading room seats twelve. The entrance faces the garden.'),
  remember('Trail journal','Experience','I spent a summer mapping footpaths near the old railway.'),
  remember('Maya','Relationships','Maya leads our reading group and picks a different theme each month.'),
  remember('About me','Personal Profile','I organize a neighborhood book club and write a small travel newsletter.')
];
memories[0].important=true;
const outputs={
  writer:['Book club invitation','Join us at Oak Library this Saturday at 3 pm for an afternoon of travel writing. Bring a passage that took you somewhere new. See you upstairs!'],
  research:['Reading room brief','Location: Oak Library, upstairs reading room.\nCapacity: twelve readers.\nOpen question: confirm the room booking before sharing the invitation.'],
  analyzer:['Attendance notes','Eight confirmed readers and two guests need ten seats. The upstairs room has twelve seats, leaving two available.'],
  planner:['Saturday agenda','3:00 — Welcome and introductions\n3:10 — Read a favorite passage\n3:35 — Group discussion\n3:55 — Pick next month’s book'],
  automation:['Invitation workflow','Draft the invitation → Review the guest list → Confirm the venue → Send manually → Collect replies. No external action was taken.'],
  memory:['Matching memories','']
};
const tools=Object.entries(toolNames).map(([id,name])=>({id,name,description:id==='memory'?'Search the sample memories in this window.':'Preview the '+name+' workflow with a fixed book club example. This tour does not call a model.'}));
const artifacts=['writer','planner','analyzer'].map(tool_id=>make({title:outputs[tool_id][0],content:outputs[tool_id][1],task_id:`sample-${tool_id}`,tool_id,input:'Help me prepare for our Saturday book club.',type:toolNames[tool_id],status:'Sample'}));
const data={memories,artifacts,tools,tasks:[],events:[]};
const chat=[{role:'user',content:'What did we decide for book club?'},{role:'assistant',content:'Saturday at 3 pm, upstairs at Oak Library. The theme is travel writing. Would you like to draft an invitation?'}];
export function load(key,fallback){return key==='chat'?chat:fallback;}
export function save(){}

export function createEnvironment({renderScene,toast}) {
  const time=document.getElementById('tour-time');
  const agent={id:'home',zone_id:'home'};
  const data={agent,agents:[agent],plots:[],nodes:[{id:'folder'},{id:'cloud'}],clock:{mode:time.value}};
  const features={
    gate:['Permission Gate','In the local app, grant or revoke folder access and review file activity here.'],
    'add-agent':['Add Agent','In the local app, add a neighbor with separate memories and permissions.'],
    'tree:folder':['Folder connector','Connect a folder in the local app to create a plot in the yard.'],
    'tree:cloud':['Cloud service','This tree marks a cloud connector that is not connected.']
  };
  return {
    data, busy:()=>false, fromChat:()=>false, update(){}, position(){},
    async start(){
      time.addEventListener('change',()=>{data.clock={mode:time.value};renderScene();});
      renderScene();
    },
    label:id=>features[id]?.[0],
    select(id){
      if(!features[id])return false;
      toast(features[id][1]);return true;
    }
  };
}
function event(message,taskId=null,due=Date.now()){
  const entry=make({message,type:taskId?'task_completed':'reminder',mock:true,related_task_id:taskId,status:'pending',due});
  data.events.push(entry);return entry;
}
function pending(){return data.events.filter(e=>e.status==='pending'&&e.due<=Date.now());}
function finish(task){
  if(task.status!=='running') return;
  const [title,text]=outputs[task.tool_id];
  const content=task.tool_id==='memory' ? memories.filter(m=>m.enabled&&`${m.title} ${m.content}`.toLowerCase().includes(task.input.toLowerCase())).map(m=>`${m.title}\n${m.content}`).join('\n\n') || 'No matches. Try “Book club”.' : text;
  const result=make({title,content,tool_id:task.tool_id,task_id:task.id,input:task.input,options:task.options,type:toolNames[task.tool_id],status:'Sample'});
  artifacts.unshift(result);task.status='completed';task.artifact_id=result.id;
  event(`Your sample is ready: ${title}. Take a look in the Artifact Chest.`,task.id);
}
export async function request(path,{method='GET',body={}}={}){
  const [,group,id,action]=path.split('/');
  const copy=structuredClone;
  if(group==='twin')return copy({...data,events:pending()});
  if(group==='events'){
    if(id==='demo')return copy(pending()[0]||event('Your book club invitation is ready. Open it before you head inside.',artifacts[0]?.task_id));
    if(action==='ack'){const e=data.events.find(e=>e.id===id);e.status=body.status;return copy(e);}
    return copy(pending());
  }
  if(group==='reminders')return copy(event(body.message,null,Date.now()+body.minutes*60000));
  if(group==='tasks'){
    if(!id){const task=make({...body,status:'running'});data.tasks.unshift(task);setTimeout(()=>finish(task),3200);return copy(task);}
    const task=data.tasks.find(t=>t.id===id);
    if(action==='cancel'&&task.status==='running')task.status='cancelled';
    return copy(task);
  }
  if(group==='memory-candidates')return {candidates:[{title:'Example: next meeting',category:'Projects',content:'The book club meets on Saturday at Oak Library.'}]};
  if(group==='memories'||group==='artifacts'){
    const items=data[group];
    if(method==='POST'){const entry=make({...body,source:body.source||'Tour editor'});items.unshift(entry);return copy(entry);}
    const index=items.findIndex(m=>m.id===id);
    if(index<0)throw Error('This sample no longer exists.');
    if(method==='DELETE'){items.splice(index,1);return null;}
    if(method==='PUT'){Object.assign(items[index],body,{updated_at:now()});return copy(items[index]);}
  }
  throw Error('This feature is only available in the local app.');
}
export async function streamChat(messages,useMemories,emit,signal){
  const memory=memories.find(m=>m.enabled&&m.title==='Book club');
  const text=useMemories&&memory ? `Sample reply: ${memory.content} Try the feather on the wall to preview a written invitation.` : 'Sample reply: In the full app, your configured model can answer this question. Open the Tool Wall to try a sample task.';
  emit({type:'meta',memories:useMemories&&memory?[memory]:[]});
  for(const word of text.split(' ')){
    await new Promise(resolve=>setTimeout(resolve,75));signal.throwIfAborted();emit({type:'delta',text:word+' '});
  }
  emit({type:'done'});
}
