import { useGlass, GlassSwitch, HeroNumber } from "../DialogGlass";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRightLeft, X } from "lucide-react";
import { read } from "../model";
import { precise } from "./ledger";
import "./currency.css";

export const symbols={USD:"$",EUR:"€",ILS:"₪"};
export type Currency=keyof typeof symbols;
const currencies=Object.keys(symbols) as Currency[];
type Rates=Record<Currency,number>&{date:string};
const fallback:Rates={date:"2026-12-31",USD:1,EUR:1/1.0585,ILS:3.5756/1.0585};
const cacheKey="ordo:exchange:ecb";
const formats=Object.fromEntries(currencies.map(currency=>[currency,new Intl.NumberFormat("en-US",{
  style:"currency",currency,currencyDisplay:"narrowSymbol"
})]));
export const formatMoney=(amount:number,code:Currency)=>formats[code].format(Math.round(amount)/100).replace(/\.00$/,"");
function valid(r:Rates|null):r is Rates {
  return !!r && r.USD===1 && currencies.every(c=>Number.isFinite(r[c])&&r[c]>0) && /^\d{4}-\d\d-\d\d$/.test(r.date);
}
function exchange(code:Currency,rates:Rates) {
  const compactFormat=new Intl.NumberFormat("en-US",{style:"currency",currency:code,notation:"compact",maximumFractionDigits:1});
  const display=(usd:number)=>Math.round(usd*rates[code])/100;
  const store=(value:number,source=code)=>precise(Math.round(value*100)/rates[source]);
  const money=(usd:number)=>formatMoney(usd*rates[code],code);
  const compact=(usd:number)=>compactFormat.format(display(usd));
  function quote(from:Currency,to:Currency) {
    return "1 "+from+" ≈ "+Number((rates[to]/rates[from]).toFixed(4))+" "+to;
  }
  return {code,rates,display,store,money,compact,quote};
}
const Fx=createContext<ReturnType<typeof exchange>&{select:(code:Currency)=>void;offline:boolean}|null>(null);
export function useCurrency(){return useContext(Fx)!}

export function CurrencyProvider({currency,select,children}:{currency?:Currency;select:(code:Currency)=>void;children:ReactNode}) {
  const [rates,setRates]=useState(()=>{
    const saved=read<Rates>(cacheKey);
    return valid(saved)?saved:fallback;
  });
  const [offline,setOffline]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    async function refresh(){
      try {
        const response=await fetch("/api/rates",{signal:controller.signal});
        if(!response.ok)throw Error();
        const data:Rates=await response.json();
        if(!valid(data))throw Error();
        setRates(old=>old.date===data.date?old:data);
        setOffline(false);
        try{localStorage.setItem(cacheKey,JSON.stringify(data))}catch{}
      }catch{if(!controller.signal.aborted)setOffline(true)}
    }
    void refresh();
    const timer=setInterval(refresh,3600000);
    window.addEventListener("online",refresh);
    return ()=>{controller.abort();clearInterval(timer);window.removeEventListener("online",refresh)};
  },[]);
  const fx=useMemo(()=>exchange(currency&&currencies.includes(currency)?currency:"USD",rates),[currency,rates]);
  return <Fx.Provider value={{...fx,select,offline}}>{children}</Fx.Provider>;
}

export function CurrencyButtons({value,change,label}:{value:Currency;change:(code:Currency)=>void;label:string}){
  return <GlassSwitch index={currencies.indexOf(value)} label={label} className="fx-switch">{currencies.map(c=>
    <button type="button" key={c} aria-pressed={value===c} onClick={()=>change(c)}><b>{symbols[c]}</b>{c}</button>)}</GlassSwitch>;
}

export function CurrencyPicker(){
  const {code,select,quote,rates,offline}=useCurrency();
  const dialog=useRef<HTMLDialogElement>(null);
  const glass=useGlass(dialog);
  const [source,setSource]=useState(code);
  const [amount,setAmount]=useState("100");
  return <div className="fx-picker">
    <div className="fx-title">Base currency</div>
    <CurrencyButtons value={code} change={select} label="Base currency"/>
    <button type="button" className="fx-convert" onClick={()=>{setSource(code);glass.show()}}>
      <ArrowRightLeft size={15}/>Convert</button>
    <small>{currencies.filter(c=>c!==code).map(c=>quote(code,c)).join("  ·  ")}<span>ECB · {rates.date}{offline?" · Offline rates":""}</span></small>
    <dialog ref={dialog} onCancel={glass.cancel} className="ordo-panel fx-dialog" aria-label="Currency converter" onClick={e=>{
      if(e.target===dialog.current)glass.close();
    }}>
      <div>
        <div className="fx-heading"><h2>Currency converter</h2>
          <button aria-label="Close converter" onClick={()=>glass.close()}><X size={18}/></button></div>
        <CurrencyButtons value={source} change={setSource} label="Convert from"/>
        <HeroNumber label="Amount" unit={symbols[source]}><input type="number" min="0" step=".01" inputMode="decimal"
          value={amount} onChange={e=>setAmount(e.target.value)}/></HeroNumber>
        <output>{currencies.filter(c=>c!==source).map(c=><span key={c}>{c}
          <b>{amount!==""&&Number(amount)>=0?formatMoney(Number(amount)*100*rates[c]/rates[source],c):"—"}</b></span>)}</output>
        <small>Approximate · ECB · {rates.date}{offline?" · Offline rates":""}</small>
      </div>
    </dialog>
  </div>;
}
