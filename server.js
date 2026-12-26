import http from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Commerce, callTool, rpc } from './tools.js';
import { restaurants } from './commerce.js';
import { respond } from './genie.js';

let demo = new Commerce({city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500});
const send = (res,status,data) => {
  res.writeHead(status,{'content-type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
};
async function body(req) {
  let raw='';
  for await (const chunk of req) { raw+=chunk; if (raw.length>100000) throw Error('Request too large'); }
  return raw ? JSON.parse(raw) : {};
}
const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const photoNames=['idli-sambar','masala-dosa','dal-makhani','misal-pav','paneer-butter-masala','pav-bhaji'];
function photoFor(name) {
  const n=name.toLowerCase();
  const match=photoNames.find(p=>n.includes(p.replaceAll('-',' ')));
  return match ? '/photos/'+match+'.jpg' : null;
}
export function createServer() {
  return http.createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    try {
      const photo=photoNames.find(n=>path==='/photos/'+n+'.jpg');
      if (req.method==='GET' && photo) {
        res.writeHead(200,{'content-type':'image/jpeg'});
        return res.end(readFileSync(new URL('photos/'+photo+'.jpg',import.meta.url)));
      }
      if (req.method==='GET' && files[path]) {
        const file=files[path];
        res.writeHead(200,{'content-type':mime[file.slice(file.lastIndexOf('.'))]+'; charset=utf-8'});
        return res.end(readFileSync(new URL(file,import.meta.url)));
      }
      if (path==='/api/profile' && req.method==='GET') return send(res,200,demo.profile);
      if (path==='/api/profile' && req.method==='POST') {
        const p=await body(req);
        const cities=[...new Set(restaurants.map(r=>r.city))];
        if (!cities.includes(p.city) || !['veg','jain','eggetarian','nonveg'].includes(p.diet)
          || !Array.isArray(p.allergens) || !p.allergens.every(a=>typeof a==='string')
          || !Number.isFinite(p.budget) || p.budget<=0) return send(res,400,{error:'Invalid preferences'});
        const address=p.address;
        if (address && (!Number.isFinite(address.lat) || !Number.isFinite(address.lng)
          || Math.abs(address.lat)>90 || Math.abs(address.lng)>180)) return send(res,400,{error:'Invalid coordinates'});
        demo=new Commerce({city:p.city,diet:p.diet,allergens:p.allergens,budget:p.budget,...(address?{address}: {})});
        return send(res,200,demo.profile);
      }
      if (path==='/api/cities' && req.method==='GET') return send(res,200,[...new Set(restaurants.map(r=>r.city))]);
      if (path==='/api/cart' && req.method==='GET') return send(res,200,demo.view());
      if (path==='/api/discover' && req.method==='GET') {
        const cuisine=new URL(req.url,'http://localhost').searchParams.get('cuisine') || undefined;
        const restaurants=callTool(demo,'search_restaurants',{max_price:demo.profile.budget,...(cuisine?{cuisine}:{})});
        const cards=[];
        const cuisines=new Set();
        const picks=[];
        for (const r of restaurants) {
          const menu=callTool(demo,'get_menu',{restaurant_id:r.id,max_price:demo.profile.budget})
            .sort((a,b)=>Number(!!photoFor(b.name))-Number(!!photoFor(a.name)) || b.rating-a.rating || a.eta_minutes-b.eta_minutes || a.price-b.price);
          if (!menu.length) continue;
          picks.push({dish:menu[0],restaurant:r,photo:photoFor(menu[0].name)});
        }
        picks.sort((a,b)=>Number(!!b.photo)-Number(!!a.photo) || b.restaurant.rating-a.restaurant.rating);
        for (const pick of picks) {
          if (cuisines.has(pick.restaurant.cuisine)) continue;
          cards.push(pick);cuisines.add(pick.restaurant.cuisine);
          if (cards.length===4) break;
        }
        return send(res,200,cards);
      }
      if (path.startsWith('/api/tools/') && req.method==='POST')
        return send(res,200,callTool(demo,path.slice('/api/tools/'.length),await body(req)));
      if (path==='/mcp' && req.method==='POST') {
        const result=rpc(demo,await body(req));
        if (!result) {res.writeHead(202);return res.end();}
        return send(res,200,result);
      }
      if (path==='/api/chat' && req.method==='POST') {
        const {text}=await body(req);
        if (typeof text!=='string' || text.length>2000) return send(res,400,{error:'Invalid message'});
        res.writeHead(200,{'content-type':'application/x-ndjson; charset=utf-8','cache-control':'no-cache'});
        const emit=e=>res.write(JSON.stringify(e)+'\n');
        try { const result=respond(demo,text,emit); emit({type:'result',...result,cart:demo.view()}); }
        catch(e) {emit({type:'error',message:e.message});}
        return res.end();
      }
      return send(res,404,{error:'Not found'});
    } catch(e) { return send(res,400,{error:e.message}); }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createServer().listen(Number(process.env.PORT ?? 3000),process.env.HOST ?? '127.0.0.1',()=>console.log('Twiggy Genie listening on '+(process.env.PORT ?? 3000)));
}
