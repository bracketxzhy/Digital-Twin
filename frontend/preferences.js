export function load(key, fallback) {
  try {
    const saved=localStorage.getItem(`digital-twin:${key}`);
    return saved===null ? fallback : JSON.parse(saved);
  } catch { return fallback; }
}
export function save(key,value) {
  try {localStorage.setItem(`digital-twin:${key}`,JSON.stringify(value));} catch {}
}
