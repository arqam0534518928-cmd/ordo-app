import { useLayoutEffect, useMemo, useState } from "react";
import { occurrences, exceptionsFor } from "./recurrence";
import { writeRecord } from "./sync/storage";
import { dateKey, defaults, loadDay, preferenceKey, read, recordId, weekDates, type Day, type Preferences } from "./model";

function loadPreferences(): Preferences {
  const saved = read<Preferences>(preferenceKey);
  if (!saved || !Array.isArray(saved.slots)) return defaults;
  const slots = defaults.slots.map((_, i) => saved.slots[i] ?? null);
  return { ...defaults, ...saved, slots };
}

export function usePlanner() {
  const [date, setDate] = useState<Date | null>(null);
  const [selected, setSelected] = useState<Date | null>(null);
  const [browsing,setBrowsing]=useState<Date|null>(null);
  const [days, setDays] = useState<Record<string, Day>>({});
  const [prefs, setPrefs] = useState(defaults);
  const [memoryOnly, setMemoryOnly] = useState(false);

  function persist(key: string, value: Day | Preferences) {
    try { writeRecord(key, value); }
    catch { setMemoryOnly(true); }
  }

  useLayoutEffect(() => {
    const saved = loadPreferences();
    setPrefs(saved);
    let current = "";
    function refresh() {
      const now = new Date();
      const key = dateKey(now);
      if (key === current) return;
      const day = loadDay(key);
      if (!current) {
        persist("ordo:day:" + key, day);
        persist(preferenceKey, saved);
      }
      const records: Record<string, Day> = { [key]: day };
      for (const d of weekDates(now)) records[dateKey(d)] ??= loadDay(dateKey(d), false);
      current = key;
      setDays(previous => ({ ...records, ...previous }));
      setDate(now);
      setSelected(now);
    }
    function sync(event: StorageEvent) {
      if (event.key === preferenceKey) setPrefs(loadPreferences());
      if (!event.key?.startsWith("ordo:day:")) return;
      const key = event.key.slice("ordo:day:".length);
      const day = loadDay(key, key === current);
      setDays(previous => key in previous ? { ...previous, [key]: day } : previous);
    }
    refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function loadWeek(next: Date, month=false) {
    const missing: Record<string, Day> = {};
    const dates=weekDates(next);
    if(month){
      const year=next.getFullYear(), m=next.getMonth();
      const length=new Date(year,m+1,0).getDate();
      for(let i=1;i<=length;i++) dates.push(new Date(year,m,i,12));
    }
    for (const d of dates) {
      const key = dateKey(d);
      if (!days[key] && !missing[key]) missing[key] = loadDay(key, false);
    }
    if (Object.keys(missing).length) setDays(previous => ({ ...missing, ...previous }));
  }
  function selectDate(next:Date, month=false){
    loadWeek(next,month);
    setSelected(next);
  }
  function browse(next:Date){
    loadWeek(next);
    setBrowsing(date && dateKey(next)===dateKey(date)?null:next);
  }

  // Today, the weekly planner and the widgets all edit the same dated record.
  function changeDay(target: Date, patch: Partial<Day>) {
    const key = dateKey(target);
    const previous = days[key] ?? loadDay(key, false);
    const next = { ...previous, ...patch };
    if (patch.tasks) {
      next.tasks = patch.tasks.filter(t=>!t.series).map(t => t.id ? t : {...t, id:recordId()});
      if(patch.tasks.some(t=>t.series))next.exceptions=exceptionsFor(target,prefs.schedule,patch.tasks);
    }
    if (patch.water) {
      const offset = patch.sampleWater === 0 ? previous.sampleWater ?? 0 : 0;
      next.waterIds = patch.water.map((ml,i) => previous.waterIds?.[i+offset] ??
        (i+offset < previous.water.length ? "legacy-" + (i+offset) + "-" + ml : recordId()));
    }
    if(patch.water && next.sampleWater)next.sampleWater=Math.min(next.sampleWater,patch.water.length);
    setDays(previous => ({ ...previous, [key]: next }));
    persist("ordo:day:" + key, next);
  }
  function configure(patch: Partial<Preferences>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    persist(preferenceKey, next);
  }
  const planned=useMemo(()=>Object.fromEntries(Object.entries(days).map(([key,day])=>{
    const [y,m,d]=key.split("-").map(Number);
    const sessions=occurrences(new Date(y,m-1,d,12),prefs.schedule,day.exceptions);
    return [key,sessions.length?{...day,tasks:[...sessions,...day.tasks]}:day];
  })),[days,prefs.schedule]);
  return { date, displayDate:browsing??date, browse, selected, selectDate, days:planned, changeDay, prefs, configure, memoryOnly };
}
