// Only a fixed public quote request leaves the server. No account data is sent.
export async function GET() {
  try {
    const response=await fetch("https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD,ILS&providers=ECB",{
      next:{revalidate:3600},signal:AbortSignal.timeout(5500)
    });
    if(!response.ok) throw Error();
    const rows:{date:string;base:string;quote:string;rate:number}[]=await response.json();
    const quote=(code:string)=>rows.find(row=>row.base==="EUR"&&row.quote===code&&Number.isFinite(row.rate)&&row.rate>0);
    const usd=quote("USD"),ils=quote("ILS");
    if(!usd||!ils||usd.date!==ils.date||!/^\d{4}-\d\d-\d\d$/.test(usd.date))throw Error();
    return Response.json({date:usd.date,USD:1,EUR:1/usd.rate,ILS:ils.rate/usd.rate},{
      headers:{"Cache-Control":"public, max-age=900, s-maxage=3600"}
    });
  } catch {
    return new Response(null,{status:503});
  }
}
