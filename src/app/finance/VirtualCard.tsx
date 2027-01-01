import { useState } from "react";
import { Wifi, Rotate3d, Wallet, Pencil } from "lucide-react";
import { useCurrency } from "./Currency";
import { Counter } from "./motion";

type CardData = { balance:number; budget:number; spent:number; saved:number; income:number; month:string };

function Contours() {
  return <svg className="virtual-art" viewBox="0 0 500 300" preserveAspectRatio="none" fill="none" aria-hidden>
    {Array.from({length:58},(_,i)=><path key={i} stroke="currentColor" strokeWidth=".9"
      d={`M ${-75+i*5} 330 C 280 ${175+i*4}, ${245+i*3} ${375-i*6}, ${335+i*2} 113 S ${520+i*1.5} 12, 590 ${-105+i*6}`}/>)}
  </svg>;
}

export function VirtualCard({data,paused}:{data:CardData;paused:boolean}) {
  const [flipped,flip]=useState(false);
  const {money}=useCurrency();
  const {balance,budget,month,saved,spent}=data;
  return <section className="f-tile virtual-stage">
    <button type="button" className="virtual-card" aria-pressed={flipped}
      onClick={()=>flip(!flipped)} title="Flip card">
      <span className="virtual-turn">
        <span className="virtual-face" aria-hidden={flipped}>
          <Contours/>
          <span className="f-row">
            <span className="virtual-brand">
              <svg width="31" height="31" viewBox="0 0 44 42" aria-hidden fill="currentColor">
                <path d="M20.5 1 0 36h9L25 8.7zM28 14 15 36h9l4-7 4 7h9z"/>
              </svg>ORDO
            </span>
            <Wifi size={29} strokeWidth={1.6} style={{transform:"rotate(90deg)"}}/>
          </span>
          <span className="virtual-amount">Total balance
            <strong style={{fontSize:"min(12cqw, "+(142/Math.max(10,money(balance).length))+"cqw, 60px)"}}>
              <Counter value={balance} paused={paused}/>
            </strong>
          </span>
          <span className="f-row">
            <span>Monthly spending limit<b>{money(budget)}</b></span>
            <span className="virtual-flip"><Rotate3d size={16}/>Details</span>
          </span>
        </span>
        <span className="virtual-face virtual-back" aria-hidden={!flipped}>
          <span className="f-row"><span className="virtual-brand">ORDO</span>{month}</span>
          <span className="f-row">Spent<b>{money(spent)}</b></span>
          <span className="f-row">Moved to savings<b>{money(saved)}</b></span>
          <span className="f-row">Budget remaining<b>{money(budget-spent)}</b></span>
          <span className="virtual-flip"><Rotate3d size={16}/>Show balance</span>
        </span>
      </span>
    </button>
  </section>;
}

export function CardSummary({data,edit}:{data:CardData;edit:()=>void}) {
  const {month,budget,spent,income,saved}=data;
  const {money}=useCurrency();
  return <section className="f-tile"><div className="card wallet-summary">
    <div className="f-row"><h2><Wallet/>{month} activity</h2>
      <button className="f-link" onClick={edit}><Pencil/>Edit limit</button>
    </div>
    <div>
      <div className="f-row"><b>{money(spent)} spent</b><span>of {money(budget)}</span></div>
      <div className="f-track"><div className="f-shine" style={{width:(budget?Math.min(100,spent/budget*100):spent?100:0)+"%"}}/></div>
      <small>{money(Math.abs(budget-spent))} {spent>budget?"over limit":"remaining"}</small>
    </div>
    <div className="wallet-breakdown">
      <span>Income<b>{money(income)}</b></span>
      <span>Savings<b>{money(saved)}</b></span>
      <span>Net change<b>{money(income-spent-saved)}</b></span>
    </div>
  </div></section>;
}
