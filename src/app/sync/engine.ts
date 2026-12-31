import { checkpoint } from "./checkpoint";
import { changesSince, reconcile } from "./merge";
import { applyRecords, dataKey, snapshot, type Records } from "./storage";
import type { Config } from "./config";

export type Status = "Synced" | "Local Mode" | "Syncing" | "Reconnecting";

export async function connect(config: Config, signal: AbortSignal, report: (status: Status, detail?: string) => void) {
  const { createClient } = await import("@supabase/supabase-js");
  if (signal.aborted) return;
  const client = createClient(config.url, config.key, {
    auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false },
    global: { fetch: (url, options) => fetch(url, { ...options, cache:"no-store" }) },
  });
  const id = config.url + "/" + config.code;
  let subscribed = false, connected = false, running = false, again = false;
  let timer: number | undefined;
  let retry = 1000;
  let revision = -1;

  function schedule(delay = 0) {
    if (signal.aborted) return;
    clearTimeout(timer);
    timer = window.setTimeout(run, delay);
  }
  function subscribe(channel: string) {
    if (subscribed) return;
    subscribed = true;
    client.channel("ordo-" + channel, {config:{postgres_changes_options:{wait:true}}})
      .on("postgres_changes", {
        event:"UPDATE", schema:"public", table:"ordo_changes", filter:"channel_id=eq." + channel,
      }, event => {
        if (event.new.revision > revision) wake();
      })
      .subscribe(status => {
        if (signal.aborted) return;
        connected = status === "SUBSCRIBED";
        if (connected) wake(); // Catch writes between the read and the subscription.
        else {
          report("Reconnecting", "Live updates interrupted. Retrying in the background.");
          schedule(3000);
        }
      });
  }

  async function exchange() {
    if (signal.aborted) return;
    let base = await checkpoint(id) ?? {revision:-1, records:{}};
    for (let attempt = 0; attempt < 5; attempt++) {
      if (signal.aborted) return;
      const local = snapshot();
      const delta = changesSince(base.records, local);
      // Restore missing local keys even if IndexedDB survived a storage reset.
      const pull = base.revision === -1 || Object.keys(base.records).some(key => !(key in local));
      const writing = !pull && Object.keys(delta).length > 0;
      if (writing) report("Syncing");
      const {data, error} = await client.rpc("ordo_sync", {
        pairing_code:config.code, expected_revision:pull ? -1 : base.revision,
        allow_create:config.create, changes:writing ? delta : {},
      }).abortSignal(AbortSignal.any?.([signal, AbortSignal.timeout(15000)]) ?? signal);
      if (signal.aborted) return;
      if (error) throw error;
      if (!data?.channel || !Number.isSafeInteger(data.revision)) throw Error("Invalid sync response");
      revision = data.revision;
      subscribe(data.channel);
      if (data.records !== null) {
        // Re-read after the await to include edits made while the request was in flight.
        const now = snapshot();
        const remote: Records = data.records;
        const merged = reconcile(base.records, now, remote);
        applyRecords(changesSince(now, merged));
        base = {revision, records:remote};
        await checkpoint(id, base);
        if (Object.keys(changesSince(remote, merged)).length) continue;
      } else if (writing) {
        base = {revision, records:{...base.records, ...delta}};
        await checkpoint(id, base);
      }
      return;
    }
    throw Error("Concurrent writes");
  }

  async function run() {
    if (signal.aborted) return;
    if (running) { again = true; return; }
    if (!navigator.onLine) { report("Local Mode", "Offline. Changes will sync when you reconnect."); return; }
    running = true;
    try {
      if (navigator.locks) await navigator.locks.request("ordo-sync", { signal }, exchange);
      else await exchange();
      if (signal.aborted) return;
      retry = 1000;
      if (!navigator.onLine) return offline();
      if (!again) report(connected ? "Synced" : "Reconnecting",
        connected ? "" : "Checking the live connection. Periodic sync is active.");
      schedule(connected ? 90000 : 12000);
    } catch (error) {
      if (signal.aborted) return;
      report("Local Mode", (error as Error)?.message === "Unknown pairing code"
        ? "Pairing code not found. Check the project and the code on your other device."
        : "Sync failed. Check the project, SQL setup, browser storage and connection. Retrying automatically.");
      schedule(retry);
      retry = Math.min(retry * 2, 60000);
    } finally {
      running = false;
      if (again) { again = false; schedule(); }
    }
  }

  function wake(delay = 0) {
    if (running) again = true;
    else schedule(delay);
  }
  function edited() {
    if (navigator.onLine) report("Syncing");
    wake(160);
  }
  function foreground() { if (!document.hidden) wake(); }
  function offline() { report("Local Mode", "Offline. Changes are saved on this device."); }
  window.addEventListener("ordo:write", edited, {signal});
  window.addEventListener("storage", event => {
    if (event.isTrusted && event.key && dataKey.test(event.key)) wake(200);
  }, {signal});
  window.addEventListener("offline", offline, {signal});
  window.addEventListener("online", foreground, {signal});
  window.addEventListener("pageshow", foreground, {signal});
  document.addEventListener("visibilitychange", foreground, {signal});
  signal.addEventListener("abort", () => {
    clearTimeout(timer);
    void client.removeAllChannels();
  }, {once:true});
  schedule();
}
