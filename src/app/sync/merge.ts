import { defaults, taskId, type Day, type Preferences } from "../model";
import type { Records } from "./storage";
import type { Plan, Transaction } from "../finance/ledger";
import type { BodyReading } from "../measurements";
import type { Session } from "../health/data";

// jsonb can change the order of object properties.
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k =>
    Object.hasOwn(b, k) && equal((a as Records)[k], (b as Records)[k]));
}

// Keep independent edits. For a conflict on one field, prefer the cloud on
// first pairing and the pending edit on subsequent synchronisations.
function fields<T extends object>(base: T | undefined, local: T, remote: T, initial = false): T {
  const result = { ...remote };
  const keys = new Set([...Object.keys(base ?? {}), ...Object.keys(local)] as (keyof T)[]);
  for (const key of keys) {
    if (equal(local[key], base?.[key])) continue;
    if (initial && remote[key] !== undefined && !equal(remote[key], base?.[key])) continue;
    if (local[key] === undefined) delete result[key];
    else result[key] = local[key];
  }
  return result;
}

function items<T extends object>(base: T[] = [], local: T[] = [], remote: T[] = [],
    id: (row: T, index: number) => string, initial: boolean) {
  const index = (list: T[]) => new Map(list.map((row, i) => [id(row, i), row]));
  const before = index(base), here = index(local), there = index(remote);
  const merged: T[] = [];
  for (const key of new Set([...there.keys(), ...here.keys()])) {
    const a = here.get(key), b = there.get(key), old = before.get(key);
    if (a && b) merged.push(fields(old, a, b, initial));
    else if (!old) merged.push((a ?? b)!);
    // A deletion on either device removes the old item.
  }
  return merged;
}

const byId = (row: {id: string}) => row.id;
const expenses = (rows: Transaction[] = []) =>
  rows.reduce((sum, row) => sum + (row.kind === "Expense" ? row.amount : 0), 0);

function mergeDay(base: Day | undefined, local: Day, remote: Day) {
  const initial = !base;
  const day = fields(base ?? { tasks: [], water: [], note: "", spent: 0 }, local, remote, initial);
  day.tasks = items(base?.tasks, local.tasks, remote.tasks, taskId, initial);
  if(local.exceptions || remote.exceptions){
    day.exceptions=fields(base?.exceptions,local.exceptions??{},remote.exceptions??{},initial);
  }
  if (local.transactions || remote.transactions) {
    day.transactions = items(base?.transactions, local.transactions, remote.transactions, byId, initial);
    const adjustment = (d: Day) => Math.round((d.spent * 100 - expenses(d.transactions))*1e6)/1e6;
    const manual = adjustment(local) === (base ? adjustment(base) : 0) || (initial && adjustment(remote))
      ? adjustment(remote) : adjustment(local);
    day.spent = (manual + expenses(day.transactions)) / 100;
  }
  if (local.financialChecks || remote.financialChecks) {
    day.financialChecks = fields(base?.financialChecks, local.financialChecks ?? {}, remote.financialChecks ?? {}, initial);
  }
  const drinks = (d: Day) => d.water.map((ml, i) => ({
    ml, id: d.waterIds?.[i] ?? ("legacy-" + i + "-" + ml), sample: i < (d.sampleWater ?? 0),
  }));
  const water = items(base && drinks(base), drinks(local), drinks(remote), byId, initial)
    .filter(w => !w.sample || !initial || (!!remote.sampleWater && !!local.sampleWater))
    .sort((a,b) => Number(b.sample) - Number(a.sample));
  day.water = water.map(w => w.ml);
  day.waterIds = water.map(w => w.id);
  day.sampleWater = water.filter(w => w.sample).length;
  return day;
}

function mergeRecord(key: string, base: unknown, local: unknown, remote: unknown) {
  if (local === undefined || equal(local, base) || equal(local, remote)) return remote;
  if (remote === undefined || equal(remote, base)) return local;
  if (key.startsWith("ordo:day:")) return mergeDay(base as Day | undefined, local as Day, remote as Day);
  if (key === "ordo:finance:v1") {
    const old = base as Plan | undefined, a = local as Plan, b = remote as Plan;
    const plan = fields(old, a, b, !old);
    plan.budgets = fields(old?.budgets, a.budgets, b.budgets, !old);
    plan.goals = items(old?.goals, a.goals, b.goals, byId, !old);
    if (!a.sampleDay || !b.sampleDay) {
      delete plan.sampleDay;
      delete plan.removedSamples;
      plan.goals = plan.goals.filter(g => !g.sample);
    } else if(a.sampleDay===b.sampleDay && (a.removedSamples || b.removedSamples)){
      plan.removedSamples = [...new Set([...(a.removedSamples??[]), ...(b.removedSamples??[])])].sort();
    }
    return plan;
  }
  if (key === "ordo:body:readings:v1") {
    return items(base as BodyReading[], local as BodyReading[], remote as BodyReading[],
      r => r.measuredAt ?? "example", !base)
      .sort((a,b) => Date.parse(b.measuredAt ?? "") - Date.parse(a.measuredAt ?? ""));
  }
  if (key === "ordo:training:v1") {
    return items(base as Session[], local as Session[], remote as Session[], byId, !base);
  }
  if (key.startsWith("ordo:targets:")) return base ? local : remote;
  if(key==="ordo:preferences"){
    const old=base as Preferences|undefined,a=local as Preferences,b=remote as Preferences;
    const prefs=fields(old??defaults,a,b,!old);
    if(a.schedule||b.schedule)prefs.schedule=fields(old?.schedule,a.schedule??{},b.schedule??{},!old);
    return prefs;
  }
  return fields(base as object, local as object, remote as object, !base);
}

export function reconcile(base: Records, local: Records, remote: Records) {
  const merged = { ...local };
  for (const [key, value] of Object.entries(remote)) {
    merged[key] = mergeRecord(key, base[key], local[key], value);
  }
  return merged;
}

export function changesSince(base: Records, local: Records) {
  return Object.fromEntries(Object.entries(local).filter(([key, value]) => !equal(value, base[key])));
}
