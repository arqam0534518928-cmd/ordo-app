import { createContext, useContext } from "react";
import { X } from "lucide-react";

export const Samples=createContext<null|(()=>void)>(null);

export function SampleBadge(){
  const clear=useContext(Samples);
  if(!clear)return null;
  return <button type="button" className="sample-badge" onClick={clear}
    title="Remove examples across Ordo. Your entries will stay.">
    Sample data <X size={13}/>
  </button>;
}
