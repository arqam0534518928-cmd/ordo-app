// Normalized, provider-independent snapshot. Null means the scale did not
// report this field. Water refers to body water, not the daily drink log.
export type BodyReading = {
  profile?: Profile;
  fatSource?: "manual" | "BMI" | "Tape";
  source: "example" | "manual" | "fitdays" | "withings";
  measuredAt: string | null;
  heightCm: number;
  weightKg: number;
  bmi: number;
  bmiSource?: "manual" | "auto";
  bodyFatPercent: number | null;
  muscleMassKg: number | null;
  waterPercent: number | null;
};
export const readingsKey = "ordo:body:readings:v1";

export function measurement(heightCm: number, weightKg: number, measuredAt: string | null): BodyReading {
  return {
    measuredAt, heightCm, weightKg, source: measuredAt ? "manual" : "example",
    bmi: Math.round(weightKg / ((heightCm/100)**2) * 10) / 10,
    bodyFatPercent:null, muscleMassKg:null, waterPercent:null,
  };
}
export type Profile = {
  age?:number; sex?:"male"|"female"; waist?:number; neck?:number; hips?:number;
};
export function estimate(height:number, weight:number, profile:Profile, manualBmi?:number) {
  const {age=25,sex="male",waist,neck,hips} = profile;
  if (!sex || !height || !weight) return null;
  let result:number;
  let method:"BMI"|"Tape";
  if (waist && neck && (sex==="male" || hips)) {
    // Hodgdon & Beckett, direct percent-fat equations (inches).
    // https://www.healthylivingdoc.com/files/Navy-BF.pdf
    if (waist<=neck || neck<=0 || (sex==="female" && !(hips!>0))) return null;
    const h = Math.log10(height/2.54);
    result = sex==="male" ? 86.010*Math.log10((waist-neck)/2.54)-70.041*h+36.76
      : 163.205*Math.log10((waist+hips!-neck)/2.54)-97.684*h-78.387;
    method="Tape";
  } else {
    // Deurenberg adult equation. https://pmc.ncbi.nlm.nih.gov/articles/PMC5276707/
    if (age===undefined || age<0 || age>120 || !Number.isInteger(age)) return null;
    const bmi=manualBmi??weight/(height/100)**2, male=Number(sex==="male");
    // Deurenberg et al. (PMID 2043597), sampled ages 7–83.
    result = age<=15 ? 1.51*bmi-.70*age-3.6*male+1.4
      : 1.2*bmi+.23*age-10.8*male-5.4;
    method="BMI";
  }
  const percent=Math.round(result*10)/10;
  return percent>0 && percent<100 ? {percent,method} : null;
}
const sampleProfile:Profile={age:25,sex:"male"};
export const example: BodyReading = {...measurement(180,93,null), profile:sampleProfile,
  fatSource:"BMI",bodyFatPercent:estimate(180,93,sampleProfile)!.percent};

export function validReading(item:BodyReading): boolean {
  return item?.heightCm >= 35 && item.heightCm <= 260 && item.weightKg >= 1 && item.weightKg <= 400
    && Number.isFinite(item.heightCm) && Number.isFinite(item.weightKg) && Number.isFinite(item.bmi);
}

// Illustrative population approximations, never overwrite supplied scale data.
export function composition(weight:number, fat:number|null, {age=25,sex="male"}:Profile) {
  if(age===undefined || !sex || fat===null || !(fat>0 && fat<100))
    return {muscleMassKg:null,waterPercent:null};
  const male=sex==="male";
  // IAEA Human Health Series 12, tables 1–2. Age in completed years.
  const hydration=age===0?80.6:age>20?73.2:
    (male?[78.6,77.8,77,76.8,76.2,75.4,74.7,74.2,73.8,73.8]
         :[78.5,78.3,78,77.6,77,76.6,75.5,75,74.5,74.5])[Math.floor((age-1)/2)];
  // Interpolate skeletal muscle / body mass reference ratios (ICRP 89).
  // Age 20 is the adult anchor. This is a rough proxy, not an individual measurement.
  const anchors=[[0,.8/3.5],[1,1.9/10],[5,5.6/19],[10,11/32],
    [15,male?24/56:17/53],[20,male?29/73:17.5/60]];
  const years=Math.min(age,20);
  const i=anchors.findIndex(([a])=>a>=years);
  const [a,x]=anchors[Math.max(i-1,0)], [b,y]=anchors[i];
  const muscle=weight*(x+(y-x)*(years-a)/(b-a||1));
  return {muscleMassKg:muscle<weight*(1-fat/100)?Math.round(muscle*10)/10:null,
    waterPercent:Math.round(hydration*(1-fat/100)*10)/10};
}
