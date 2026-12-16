// data.js — load each data/*.json file once and share the parsed object between charts.
// Charts only read these objects (checked in step 10: no chart sorts or edits them in place).

const cache = new Map();

/** loadJSON("events") -> promise of the parsed data/events.json (one request per file). */
export function loadJSON(name) {
  if (!cache.has(name)) {
    cache.set(name, fetch(`data/${name}.json`).then((r) => {
      if (!r.ok) throw new Error(`data/${name}.json: HTTP ${r.status}`);
      return r.json();
    }));
  }
  return cache.get(name);
}
