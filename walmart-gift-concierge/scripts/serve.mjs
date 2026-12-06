// Local preview of the built Sites worker. Bind only to loopback.
import http from "node:http";
import worker from "../dist/server/index.js";

const port=Number(process.env.PORT||8770);
const previewTags=new Map(Object.entries({
 "Music":"music","Gaming":"gaming","Sports & fitness":"sports","Beauty & self-care":"wellness",
 "Movies & entertainment":"gaming","Food & drinks/Coffee":"coffee","Food & drinks":"food",
 "Food & drinks/Chocolates":"food","Food & drinks/Snacks":"food","Other / Not sure":"flexible"
}));
async function respond(request){
  const url=new URL(request.url);
  if(url.pathname==="/api/concierge/gifts" && process.env.WALCART_TEAM_LIVE==="1" &&
     !process.env.SERPAPI_API_KEY && !process.env.WALMART_CONSUMER_ID){
    // The team's published preview accepts only its original interest vocabulary.
    // Only forward structured categories and budget, never raw custom text or recipient fields.
    const tags=url.searchParams.get("interests")?.split(",").map(v=>v.replace(/^q:/,""))||[];
    const translated=tags.map(v=>previewTags.get(v)||previewTags.get(v.split("/")[0]));
    if(!translated.length||translated.some(v=>!v)||Number(url.searchParams.get("budget"))>200)
      return Response.json({code:"LOCAL_PROVIDER_NOT_CONFIGURED"},{status:503});
    const upstream=new URL("https://walmart-gift-concierge-2026.taotjd.chatgpt.site/api/concierge/gifts");
    upstream.searchParams.set("interests",[...new Set(translated)].join(","));
    upstream.searchParams.set("budget",url.searchParams.get("budget"));
    if(url.searchParams.get("fresh")==="1")upstream.searchParams.set("fresh","1");
    const response = await fetch(upstream, {signal: AbortSignal.timeout(14000), redirect: "error"});
    if (!response.ok) return response;
    const catalog = await response.json();
    for (const product of catalog.products || []) {
      product.tags = tags.filter((tag, i) => product.tags?.includes(translated[i])).map(tag => "q:" + tag);
    }
    return Response.json(catalog);
  }
  return worker.fetch(request,process.env);
}
http.createServer(async(req,res)=>{
  try{
    const response=await respond(new Request(new URL(req.url,"http://127.0.0.1:"+port),{method:req.method}));
    res.writeHead(response.status,{"content-type":response.headers.get("content-type")||"text/plain","cache-control":"no-store"});
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch{
    res.writeHead(503,{"content-type":"application/json"});res.end(JSON.stringify({code:"PROVIDER_UNAVAILABLE"}));
  }
}).listen(port,"127.0.0.1",()=>console.log("WalCART preview: http://127.0.0.1:"+port));
