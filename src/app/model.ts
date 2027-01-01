export const areas = ["Body", "Mind", "Work", "Finance"] as const;
export type Area = typeof areas[number];
export type Task = { id?: string; title: string; time: string; durationMinutes?: number; area: Area; done: boolean; workout?: boolean; series?:string; skipped?:boolean };
export const counted=(task:Task)=>!task.skipped;
export const toggleSkip=(task:Task)=>({...task,skipped:!task.skipped,done:false});
export const defaultDuration = 30;
export type Module = "Water" | "Workout" | "Notes" | "Budget" | "Sleep" | "Nutrition";
export type Day = {
  exceptions?:Record<string,import("./recurrence").Exception>;
  tasks: Task[]; water: number[]; note: string; spent: number; personalTasks?: boolean;
  transactions?: import("./finance/ledger").Transaction[];
  financialChecks?: Record<string, boolean>;
  trainingChecks?: boolean[];
  sampleWater?: number;
  waterIds?: string[];
  sleepMinutes?: number; recovery?: number; calories?: number; protein?: number;
};
export type Preferences = {
  schedule?:Record<string,import("./recurrence").Change[]>;
  currency?: import("./finance/Currency").Currency;
  event?: {name:string;date:string;kind?:"Race"|"Weight Goal"|"Strength PR"|"Custom"};
  theme?: "volcano" | "nature";
  muted?: boolean;
  samplesCleared?: boolean;
  scaleHeight?: number;
  paused: boolean; slots: (Module | null)[]; waterGoal: number; budget: number;
  calorieGoal: number; proteinGoal: number;
};
export const defaults: Preferences = {
  paused: false, slots: ["Sleep", null, null, null, "Water"], waterGoal: 2500, budget: 100,
  calorieGoal: 2000, proteinGoal: 120,
};
const examples: Task[] = [
  { title: "Morning workout", time: "07:00", area: "Body", done: true },
  { title: "Finish project brief", time: "09:00", area: "Work", done: true },
  { title: "Read 20 pages", time: "13:30", area: "Mind", done: true },
  { title: "Evening run", time: "18:00", area: "Body", done: false },
  { title: "Review monthly budget", time: "20:30", area: "Finance", done: false },
];
export const demo: Day = { tasks: [], personalTasks:true, water: [500, 500, 250], sampleWater:3, note: "", spent: 0 };
export const preferenceKey = "ordo:preferences";
export function recordId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");
}
export function taskId(task: Task, index: number) {
  return task.id ?? ("legacy-" + index + "-" + task.title + "-" + task.time);
}
export function dateKey(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
}
// Local calendar arithmetic keeps dates stable across DST and year boundaries.
export function offsetDate(date: Date, offset: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
}
export function weekDates(date: Date) {
  const monday = (date.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => offsetDate(date, i - monday));
}
export function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); }
  catch { return null; }
}
export function storedDay(key: string): Day | null {
  const day = read<Day>("ordo:day:" + key);
  if (day && Array.isArray(day.tasks) && Array.isArray(day.water)) return day;

  // Preserve earlier checkmarks and custom titles without changing the old storage format.
  const legacy = read<{ title: string; done: boolean; icon: number }[]>("ordo-" + key);
  if (!Array.isArray(legacy) || !legacy.length) return null;
  const labels = ["Strength training", "Walk 10,000 steps", "Sleep 8 hours", "Drink 3 L of water"];
  return { water: [], spent: 0, note: "", tasks: legacy.map(t => ({
    title: labels[t.icon] ?? t.title, done: !!t.done, area: t.icon < 4 ? "Body" : "Work",
    time: ["09:00", "18:00", "22:00", "20:00"][t.icon] ?? "12:00",
  })) };
}
export function loadDay(key: string, today = true) {
  const day = storedDay(key);
  if (day) {
    const identified = day.tasks.map((task,i) => task.id ? task : {...task,id:taskId(task,i)});
    if(day.personalTasks)return {...day,tasks:identified};
    // Only retire the original seeded entries once. Keep custom or edited tasks.
    const old=[...examples];
    const tasks=identified.filter(t=>{
      const index=old.findIndex(e=>e.title===t.title && e.time===t.time && e.area===t.area);
      if(index<0)return true;
      old.splice(index,1);
      return false;
    });
    return {...day,tasks,personalTasks:true};
  }
  if (today && !read(preferenceKey)) return demo;
  return {...demo,water:[],sampleWater:0};
}
export function progress(tasks: Task[]) {
  tasks=tasks.filter(counted);
  return tasks.length ? tasks.filter(t => t.done).length / tasks.length * 100 : 0;
}
export function clock(time: string) {
  if (!time) return "Any time";
  const [h, m] = time.split(":");
  return (+h % 12 || 12) + ":" + m + (+h >= 12 ? " PM" : " AM");
}
export function parseTask(raw: string, selected: Pick<Task,"area"|"time"|"durationMinutes">) {
  let title = raw.trim();
  let {area, time} = selected;
  const tag = title.match(/#(body|work|mind|finance)\b/i);
  if (tag) {
    area = areas.find(a => a.toLowerCase() === tag[1].toLowerCase()) ?? area;
    title = title.replace(tag[0], "").trim();
  }
  const match = title.match(/(?:^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (match && (match[2] || match[3]) && +(match[2] || 0) < 60) {
    const h = Number(match[1]);
    const suffix = match[3]?.toLowerCase();
    if (suffix ? h >= 1 && h <= 12 : h < 24) {
      const hour = suffix ? h % 12 + (suffix === "pm" ? 12 : 0) : h;
      time = String(hour).padStart(2,"0") + ":" + (match[2] || "00");
      title = title.replace(match[0], "").trim();
    }
  }
  return { title: title || raw.trim(), area, time, durationMinutes:selected.durationMinutes ?? defaultDuration, done: false };
}
