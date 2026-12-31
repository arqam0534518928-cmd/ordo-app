import { useEffect, useState } from "react";

const version = process.env.ORDO_BUILD_ID;

export default function UpdateCheck() {
  const [updating, setUpdating] = useState(false);
  useEffect(() => {
    if (!version || version === "dev") return;
    let stopped = false, busy = false, pending = false;
    let timer: number | undefined;
    const url = new URL(location.href);
    const previousReload = Number(url.searchParams.get("_ordo"));
    if (url.searchParams.has("_ordo")) {
      url.searchParams.delete("_ordo");
      history.replaceState(history.state, "", url);
      try {
        const draft = sessionStorage.getItem("ordo:task-draft");
        const entry = document.querySelector<HTMLInputElement>(".entry input");
        if (draft && entry && !entry.value) entry.value = draft;
        sessionStorage.removeItem("ordo:task-draft");
      } catch {}
    }
    function editing() {
      return document.querySelector("dialog[open], input:focus, textarea:focus, [contenteditable=true]:focus, .storage-warning");
    }
    function update() {
      if (stopped || document.hidden || !navigator.onLine) return;
      if (editing()) {
        timer = window.setTimeout(update, 1500);
        return;
      }
      setUpdating(true);
      timer = window.setTimeout(() => {
        if (editing() || !navigator.onLine || document.hidden) {
          setUpdating(false);
          timer = window.setTimeout(update, 1500);
          return;
        }
        const next = new URL(location.href);
        next.searchParams.set("_ordo", String(Date.now()));
        try {
          const draft = document.querySelector<HTMLInputElement>(".entry input")?.value;
          if (draft) sessionStorage.setItem("ordo:task-draft", draft);
          sessionStorage.setItem("ordo:last-reload", String(Date.now()));
        } catch {}
        location.replace(next);
      }, 1100);
    }
    async function check() {
      if (busy || stopped || document.hidden || !navigator.onLine) return;
      if (pending) {
        clearTimeout(timer);
        update();
        return;
      }
      busy = true;
      try {
        const response = await fetch("/api/version?t=" + Date.now(), {
          cache: "no-store", signal: AbortSignal.timeout?.(10000),
        });
        if (!response.ok) return;
        const latest = (await response.json()).version;
        if (stopped || typeof latest !== "string" || !latest || latest === version) return;
        // Avoid a reload loop during a rolling deployment.
        if (Date.now() - previousReload < 120000) return;
        try { if (Date.now() - Number(sessionStorage.getItem("ordo:last-reload")) < 120000) return; } catch {}
        pending = true;
        update();
      } catch { /* Resume at the next foreground/online check. */ }
      finally { busy = false; }
    }
    void check();
    const interval = window.setInterval(check, 60000);
    window.addEventListener("pageshow", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return updating ? <div className="update-toast" role="status">New update available — Updating...</div> : null;
}
