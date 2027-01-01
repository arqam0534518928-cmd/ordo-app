export type Provider = "whoop" | "wahoo";
export type Integration = Provider | "withings";
export type WeighIn = {measuredAt:string; weightKg:number; bodyFatPercent:number|null; muscleMassKg:number|null};
export type Device = { configured:boolean; connected:boolean; sessionKeys:boolean; error?:boolean };
export const groups = ["Legs","Core","Chest","Back","Arms","Shoulders"] as const;
export type Group = typeof groups[number];
export type Performance = Partial<Record<"np"|"watts"|"maxWatts"|"cadence"|"ftp"|"intensity"|"tss"|"sets"|"reps"|"weight"|"seconds",number>>;
export type Minute = {hr:Vital;power:Vital};
export type Telemetry = {
  route?:[number,number][];
  metrics:Performance; minutes:Minute[];
  hrSeconds:Record<number,number>; powerSeconds:Record<number,number>;
};
export type Trend = {wake:string;hrv:Vital;rhr:Vital;recovery:Vital;sleep?:Vital;debt?:Vital};
export type Session = {
  id:string; start:string; name:string; sport:string; minutes:number;
  km:number|null; speed:number|null; bpm:number|null; kcal:number|null;
  source:"Wahoo"|"WHOOP"|"Manual"|"Demo"; targets:Group[];
  metrics?:Performance;
};
export type Vital = number | null;
export type Vitals = {
  wake:string|null; recovery:Vital; strain:Vital; workout:Vital; performance:Vital;
  hrv:Vital; rhr:Vital; respiration:Vital; stages:number[]|null;
  debt?:Vital; consistency?:Vital; trend?:Trend[]; asleepMinutes?:Vital;
  activities?:Session[];
};
export type Snapshot = {
  devices:Record<Integration,Device>; demo:boolean; vitals:Vitals; sessions:Session[]; nextPage?:number;
  scale?:WeighIn|null;
};
export const empty:Vitals = {wake:null,recovery:null,strain:null,workout:null,performance:null,
  hrv:null,rhr:null,respiration:null,stages:null};

export function preview(now:Date) {
  const rows:[number,string,string,number,number,number,number,Group[]][] = [
    [0,"Morning run","Running",50,9.9,143,538,["Legs","Core"]],
    [1,"Push day","Strength",42,0,122,268,["Chest","Shoulders","Arms"]],
    [2,"Tempo run","Running",48,9.1,158,625,["Legs","Core"]],
    [3,"Evening walk","Walking",26,2.2,96,104,["Legs"]],
    [4,"Endurance ride","Cycling",83,39.5,147,850,["Legs","Core"]],
    [5,"Pull day","Strength",47,0,127,330,["Back","Arms"]],
    [6,"Easy run","Running",36,5.3,133,405,["Legs","Core"]],
  ];
  const sessions:Session[]=rows.map(([ago,name,sport,minutes,km,bpm,kcal,targets])=>{
    const date=new Date(now);
    date.setDate(date.getDate()-ago);
    date.setHours(ago%2?18:7,15,0,0);
    if(+date>+now)date.setTime(+now);
    return {id:"demo-"+ago,start:date.toISOString(),name,sport,minutes,km:km||null,
      speed:km?km*60/minutes:null,bpm,kcal,targets,source:"Demo"};
  });
  const vitals:Vitals={wake:now.toISOString(),recovery:84,strain:12.8,workout:10.4,performance:92,
    hrv:78,rhr:52,respiration:14.6,stages:[24,256,114,104],debt:76,consistency:88,
    trend:[65,59,70,66,63,74,76,60,66,57,72,68,74,78].map((hrv,i)=>{
      const wake=new Date(now);
      wake.setDate(wake.getDate()+i-13);
      return {wake:wake.toISOString(),hrv,rhr:[57,54,60,55,56,53,52][i%7],
        recovery:[68,53,77,62,49,86,74,59,73,44,79,65,82,84][i],
        sleep:i===13?474:395+i*6,debt:i===13?76:108-i*3};
    })};
  return {sessions,vitals};
}

export function duration(minutes:number) {
  return minutes<60 ? minutes+"m" : Math.floor(minutes/60)+"h "+String(minutes%60).padStart(2,"0")+"m";
}
export function asleep(v:Vitals) {
  if(v.asleepMinutes!=null)return duration(v.asleepMinutes);
  return v.stages ? duration(v.stages.slice(1).reduce((a,b)=>a+b,0)) : "—";
}
export const band = (n:Vital) => n===null?"Awaiting score":n>=67?"High recovery":n>=34?"Moderate recovery":"Low recovery";
