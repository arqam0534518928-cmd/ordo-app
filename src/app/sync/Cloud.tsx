import { useEffect, useState, useSyncExternalStore } from "react";
import { Cloud, Copy } from "lucide-react";
import { ensureCode, getConfig, isConfigKey, saveConfig, validate } from "./config";
import { connect, type Status } from "./engine";

const local = {status:"Local Mode" as Status, detail:""};
let state = local;
const listeners = new Set<() => void>();
function report(status: Status, detail = "") {
  state = {status, detail};
  listeners.forEach(listener => listener());
}
function useStatus() {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => state, () => local);
}

export function SyncIndicator() {
  const {status, detail} = useStatus();
  useEffect(() => {
    let connection: AbortController | undefined;
    let retry: number | undefined;
    function start() {
      clearTimeout(retry);
      connection?.abort();
      const config = getConfig();
      if (config.paused || (!config.url && !config.key)) return report("Local Mode");
      try {
        validate(config);
        ensureCode();
        connection = new AbortController();
        const {signal} = connection;
        report("Syncing");
        void connect(getConfig(), signal, report).catch(() => {
          if (signal.aborted) return;
          report("Local Mode", "Could not start sync. Retrying automatically.");
          retry = window.setTimeout(start, 15000);
        });
      } catch {
        report("Local Mode", "Check your project URL, public key and browser storage.");
      }
    }
    const changed = (event: StorageEvent) => { if (isConfigKey(event.key)) start(); };
    const failed = () => {
      clearTimeout(retry);
      connection?.abort();
      report("Local Mode", "Storage unavailable. Free up space and reload before editing.");
    };
    start();
    window.addEventListener("storage", changed);
    window.addEventListener("ordo:configure", start);
    window.addEventListener("ordo:storage-error", failed);
    return () => {
      clearTimeout(retry);
      connection?.abort();
      window.removeEventListener("storage", changed);
      window.removeEventListener("ordo:configure", start);
      window.removeEventListener("ordo:storage-error", failed);
    };
  }, []);
  return <span className="sync-dot" data-live={status === "Synced"} role="status"
    title={detail || status} aria-label={status}><span>{status}</span></span>;
}

export function CloudSettings() {
  const {status,detail} = useStatus();
  const [config,setConfig] = useState(getConfig);
  const [message,setMessage] = useState("");
  const [show,setShow] = useState(false);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (isConfigKey(event.key)) { setConfig(getConfig()); setShow(false); setMessage(""); }
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  function save(next: typeof config) {
    try {
      saveConfig(next);
      setConfig(getConfig());
      setMessage("");
      setShow(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save cloud settings.");
    }
  }
  return <div className="settings-tile"><section className="card cloud-settings">
    <div className="setting-head">
      <span className="setting-icon"><Cloud/></span>
      <h2>Cloud sync</h2>
      <span className="connection-state" data-live={status==="Synced"}>{status}</span>
    </div>
    <p>Run supabase/schema.sql once. Leave the code blank on your first device. On your other device, enter the same project and paste the private code to merge your data. Anyone with this code can access your records.</p>
    <form key={config.url + config.code + config.paused} onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const field = (name: string) => String(form.get(name) ?? "").trim();
      save({...config, url:field("url").replace(/\/+$/, ""), key:field("key"), code:field("code") || config.code, paused:false});
    }}>
      <label>Supabase URL<input name="url" type="url" required placeholder="https://project.supabase.co" defaultValue={config.url}/></label>
      <label>Anon or publishable key<input name="key" autoComplete="off" required defaultValue={config.key} placeholder="Public key only"/></label>
      <label>Private pairing code<input name="code" type={show?"text":"password"} autoComplete="off" spellCheck={false}
        defaultValue={config.code} placeholder="Generated on first sync" minLength={64} maxLength={64}/></label>
      <div className="key-actions">
        <button className="save-key">{config.paused?"Resume sync":"Save & sync"}</button>
        {config.code && <>
          <button type="button" onClick={()=>setShow(!show)}>{show?"Hide":"Show"} code</button>
          <button type="button" onClick={async()=>{
            try { await navigator.clipboard.writeText(config.code); setMessage("Saved code copied."); }
            catch { setShow(true);setMessage("Select and copy your code manually."); }
          }}><Copy size={14}/>Copy code</button>
          {!config.paused && <button type="button" onClick={()=>save({...config,paused:true})}>Pause</button>}
        </>}
      </div>
    </form>
    {(detail || message) && <p role="status">{message} {detail}</p>}
  </section></div>;
}
