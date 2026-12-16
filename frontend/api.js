const prefix = '/api';
const agent = new URLSearchParams(location.search).get('agent') || 'home';

function reason(status) {
  if (status === 503) return 'The AI service is not configured or its protocol is unsupported.';
  if (status === 504) return 'The AI service timed out. Try again.';
  if (status === 502) return 'The configured AI service returned an error or could not be reached.';
  return `The server could not complete this request (${status}).`;
}

async function send(path, {method='GET', body, signal, timeout=12000}={}) {
  const deadline = AbortSignal.timeout(timeout);
  try {
    const res = await fetch(prefix + path, {
      method, signal: signal ? AbortSignal.any([deadline, signal]) : deadline,
      headers: {'X-Agent-Id':agent, 'X-World-Action':'interactive', ...(body===undefined?{}:{'Content-Type':'application/json'})},
      body: body === undefined ? undefined : JSON.stringify(body), cache:'no-store'
    });
    if (!res.ok) {
      const detail = (await res.json().catch(() => null))?.detail;
      throw new Error(typeof detail === 'string' ? detail : reason(res.status));
    }
    return res;
  } catch (err) {
    if (deadline.aborted) throw new Error('Request timed out. Try again.');
    if (err instanceof TypeError) throw new Error('Cannot reach the local world server.');
    throw err;
  }
}

export async function request(path, options) {
  const res = await send(path, options);
  return res.status === 204 ? null : res.json();
}

export async function streamChat(messages, useMemories, onPacket, signal, eventId) {
  const res = await send('/chat/stream', {method:'POST', body:{messages,use_memories:useMemories,event_id:eventId}, signal, timeout:95000});
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let leftover = '', done = false;
  const handle = (line) => {
    if (!line.trim()) return;
    const msg = JSON.parse(line);
    if (msg.type === 'error') throw new Error(msg.message || 'Generation failed.');
    if (msg.type === 'done') done = true;
    onPacket(msg);
  };
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      const lines = (leftover + part.value).split('\n');
      leftover = lines.pop();
      lines.forEach(handle);
    }
    handle(leftover);
    if (!done) throw new Error('The reply ended before the server reported completion.');
  } catch (err) {
    if (err.name === 'TimeoutError') throw new Error('The reply timed out. You can regenerate it.');
    throw err;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
