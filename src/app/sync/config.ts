import { read } from "../model";

export const configKey = "ordo:cloud-config";
const codeKey = "ordo:pairing";
export type Config = { url: string; key: string; code: string; create: boolean; paused: boolean };

export function getConfig(): Config {
  const saved = read<Config>(configKey);
  const pairing = read<{code: string; create: boolean}>(codeKey);
  return {
    url: saved?.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "",
    key: saved?.key ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "",
    code: pairing?.code ?? "",
    create: pairing?.create ?? true,
    paused: saved?.paused ?? false,
  };
}

export function validate({url, key, code}: Config) {
  const project = new URL(url);
  if (project.username || project.password || project.search || project.hash || project.pathname !== "/" ||
      (project.protocol !== "https:" && !(project.protocol === "http:" && ["localhost","127.0.0.1"].includes(project.hostname)))) {
    throw Error("Use the HTTPS project URL.");
  }
  if (!key.startsWith("sb_publishable_")) {
    let role;
    try { role = JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch {}
    if (role !== "anon") throw Error("Only an anon or publishable key is allowed.");
  }
  if (code && !/^[0-9a-f]{64}$/.test(code)) throw Error("Use the full 64-character pairing code.");
}

export function ensureCode() {
  if (getConfig().code) return;
  const code = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(codeKey, JSON.stringify({code, create:true}));
}

export function saveConfig(config: Config) {
  if (!config.paused) validate(config);
  const previous = getConfig();
  if (config.code && config.code !== previous.code) {
    localStorage.setItem(codeKey, JSON.stringify({code: config.code, create:false}));
  }
  localStorage.setItem(configKey, JSON.stringify({url:config.url, key:config.key, paused:config.paused}));
  window.dispatchEvent(new Event("ordo:configure"));
}

export function isConfigKey(key: string | null) {
  return key === configKey || key === codeKey;
}
