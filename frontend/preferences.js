const id=new URLSearchParams(location.search).get('agent') || 'home';
const storageKey=key=>`digital-twin:${id==='home'||['motion','clock'].includes(key)?'':id+':'}${key}`;
export function load(key, fallback) {
  try {
    const saved=localStorage.getItem(storageKey(key));
    return saved===null ? fallback : JSON.parse(saved);
  } catch { return fallback; }
}
export function save(key,value) {
  try {localStorage.setItem(storageKey(key),JSON.stringify(value));} catch {}
}
