import http from 'node:http';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Commerce, callTool, rpc } from './tools.js';
import { restaurants, dishes, eta } from './commerce.js';
import { respond } from './genie.js';
import { createAuthStore } from './auth.js';
import { handleMcp } from './mcp-server.js';
import { CommerceStore, createCommercePool } from './storage/commerce-store.js';

const databasePool = process.env.DATABASE_URL ? createCommercePool() : null;
const commerceStore = databasePool ? new CommerceStore(databasePool) : null;
const auth = createAuthStore(databasePool);
const publicDemo = new Commerce({city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500});
const workspaces = new Map();

function workspaceFor(email) {
  if (!workspaces.has(email)) {
    workspaces.set(email, new Commerce({
      city:'Bengaluru', diet:'veg', allergens:['peanut'], budget:500
    }));
  }
  return workspaces.get(email);
}

function bearer(req) {
  const value = req.headers.authorization ?? '';
  const match = /^Bearer ([A-Za-z0-9_-]+)$/.exec(value);
  return match?.[1] ?? null;
}
const securityHeaders = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()'
};
const authRateBuckets = new Map();
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
function checkRateLimit(req) {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  const key = forwarded || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = (authRateBuckets.get(key) ?? []).filter(ts => now - ts < RATE_WINDOW_MS);
  if (bucket.length >= RATE_LIMIT_MAX) return false;
  bucket.push(now);
  authRateBuckets.set(key, bucket);
  if (authRateBuckets.size > 5000) {
    for (const [k, v] of authRateBuckets) {
      if (!v.some(ts => now - ts < RATE_WINDOW_MS)) authRateBuckets.delete(k);
    }
  }
  return true;
}
function isInternalError(err) {
  if (!err) return false;
  const code = typeof err.code === 'string' ? err.code : '';
  return /^[0-9A-Z]{5}$/.test(code) || /ECONN|ETIMEDOUT|ENOTFOUND|relation .* does not exist/i.test(String(err.message ?? ''));
}
const send = (res,status,data,extraHeaders={}) => {
  res.writeHead(status,{
    ...securityHeaders,
    'content-type':'application/json; charset=utf-8',
    'cache-control':'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
};
async function body(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  let raw='';
  for await (const chunk of req) { raw+=chunk; if (raw.length>100000) throw Error('Request too large'); }
  return raw ? JSON.parse(raw) : {};
}
const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg'};
const dist=new URL('./web/dist/',import.meta.url);
const builtFiles=new Map();
if (existsSync(new URL('index.html',dist))) {
  builtFiles.set('/',new URL('index.html',dist));
  for (const name of readdirSync(new URL('assets/',dist))) builtFiles.set('/assets/'+name,new URL('assets/'+name,dist));
  if (existsSync(new URL('photos/',dist))) {
    for (const name of readdirSync(new URL('photos/',dist))) {
      if (name.startsWith('illustration-') && name.endsWith('.svg')) builtFiles.set('/photos/'+name,new URL('photos/'+name,dist));
    }
  }
  if (existsSync(new URL('photos/food/',dist))) {
    for (const name of readdirSync(new URL('photos/food/',dist))) builtFiles.set('/photos/food/'+name,new URL('photos/food/'+name,dist));
  }
  if (existsSync(new URL('photo-credits.html',dist))) builtFiles.set('/photo-credits.html',new URL('photo-credits.html',dist));
  if (existsSync(new URL('favicon.svg',dist))) builtFiles.set('/favicon.svg',new URL('favicon.svg',dist));
}
const photoNames=['idli-sambar','masala-dosa','dal-makhani','misal-pav','paneer-butter-masala','pav-bhaji'];
const foodPhotos=JSON.parse(readFileSync(new URL('food-photos.json',import.meta.url),'utf8'));
const photoKeys=Object.keys(foodPhotos).sort((a,b)=>b.length-a.length);
const representativePhotos={
  'Mysore Masala Dosa':'Masala Dosa', 'Paneer Biryani':'Jeera Rice', 'Veg Dum Biryani':'Jeera Rice',
  'Fish Fry':'Crab Masala', 'Prawn Curry':'Crab Masala', 'Fruit Custard':'Rasmalai',
  'Quinoa Salad':'Bhel Puri', 'Sprouts Chaat':'Bhel Puri', 'Millet Khichdi':'Jeera Rice',
  'Lemon Rice':'Jeera Rice', 'Paneer Tikka Salad':'Kadai Paneer', 'Grilled Chicken Bowl':'Butter Chicken',
  'Veg Manchurian':'Chilli Paneer', 'Veg Thali (Coastal)':'Aloo Paratha'
};
function photoFor(name) {
  const base=name.replace(/\s*\((Regular|Special|Large|Combo)\)$/i,'');
  const n=base.toLowerCase();
  const original=photoNames.find(p=>n===p.replaceAll('-',' '));
  if (original) return {image:'/photos/'+original+'.jpg',representative:false};
  const key=photoKeys.find(k=>k.toLowerCase()===n);
  if (key) return {image:foodPhotos[key].image,representative:false};
  const related=representativePhotos[base];
  if (related && foodPhotos[related]) return {image:foodPhotos[related].image,representative:true};
  if (related==='Masala Dosa') return {image:'/photos/masala-dosa.jpg',representative:true};
  return {image:null,representative:false};
}
export function createServer() {
  return http.createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    try {
      if (req.method==='GET' && builtFiles.has(path)) {
        const ext=path==='/'?'.html':path.slice(path.lastIndexOf('.'));
        const contentType=mime[ext] ?? 'application/octet-stream';
        res.writeHead(200,{...securityHeaders,'content-type':contentType+(['.jpg','.svg'].includes(ext)?'':'; charset=utf-8')});
        return res.end(readFileSync(builtFiles.get(path)));
      }
      const photo=photoNames.find(n=>path==='/photos/'+n+'.jpg');
      if (req.method==='GET' && path==='/photos/meal.svg') {
        res.writeHead(200,{...securityHeaders,'content-type':'image/svg+xml'});
        return res.end(readFileSync(new URL('web/public/photos/meal.svg',import.meta.url)));
      }
      if (req.method==='GET' && photo) {
        res.writeHead(200,{...securityHeaders,'content-type':'image/jpeg'});
        return res.end(readFileSync(new URL('photos/'+photo+'.jpg',import.meta.url)));
      }
      if (req.method==='GET' && files[path]) {
        const file=files[path];
        res.writeHead(200,{...securityHeaders,'content-type':mime[file.slice(file.lastIndexOf('.'))]+'; charset=utf-8'});
        return res.end(readFileSync(new URL(file,import.meta.url)));
      }
      if (path==='/api/eval/token' && req.method==='POST') {
        if (!checkRateLimit(req)) return send(res,429,{error:'Too many requests'},{'retry-after':'60'});
        const p = await body(req);
        const cities = [...new Set(restaurants.map(r => r.city))];
        if (!p || !cities.includes(p.city)
          || !['veg','jain','eggetarian','nonveg'].includes(p.diet)
          || !Array.isArray(p.allergens)
          || p.allergens.length > 30
          || !p.allergens.every(a => typeof a === 'string' && a.length > 0 && a.length <= 60)
          || !Number.isFinite(p.budget) || p.budget <= 0 || p.budget > 100000) {
          return send(res,400,{error:'Invalid profile'});
        }
        const session = await auth.createTestUser();
        const demo = new Commerce({
          city:p.city, diet:p.diet, allergens:p.allergens, budget:p.budget
        });
        workspaces.set(session.email,demo);
        if (commerceStore) await commerceStore.save(session.email,demo);
        return send(res,201,{token:session.token});
      }

      if (path==='/api/auth/register' && req.method==='POST') {
        if (!checkRateLimit(req)) return send(res,429,{error:'Too many requests'},{'retry-after':'60'});
        const credentials = await body(req);
        const session = await auth.register(credentials.email, credentials.password);
        workspaceFor(session.email);
        return send(res,201,session);
      }
      if (path==='/api/auth/login' && req.method==='POST') {
        if (!checkRateLimit(req)) return send(res,429,{error:'Too many requests'},{'retry-after':'60'});
        const credentials = await body(req);
        const session = await auth.login(credentials.email, credentials.password);
        workspaceFor(session.email);
        return send(res,200,session);
      }
      if (path==='/api/auth/logout' && req.method==='POST') {
        const token = bearer(req);
        if (!token || !await auth.authenticate(token))
          return send(res,401,{error:'Authentication required'});
        await auth.logout(token);
        return send(res,200,{ok:true});
      }

      const protectedRoute =
        (path==='/api/profile' && ['GET','POST'].includes(req.method)) ||
        (path==='/api/catalog' && req.method==='GET') ||
        (path==='/api/cart' && req.method==='GET') ||
        (path==='/api/order-events' && req.method==='GET') ||
        (path.startsWith('/api/tools/') && req.method==='POST') ||
        (path==='/mcp' && ['GET','POST','DELETE'].includes(req.method)) ||
        (path==='/api/chat' && req.method==='POST');

      const session = protectedRoute ? await auth.authenticate(bearer(req)) : null;
      if (protectedRoute && !session)
        return send(res,401,{error:'Authentication required'});

      let demo = session ? workspaceFor(session.email) : publicDemo;
      let storageVersion = null;
      if (commerceStore && session) {
        let stored = await commerceStore.load(session.email);
        if (!stored) {
          try {
            storageVersion = await commerceStore.save(session.email, demo);
          } catch (error) {
            stored = await commerceStore.load(session.email);
            if (!stored) throw error;
          }
        }
        if (stored) {
          demo = stored.commerce;
          storageVersion = stored.version;
        }
      }
      const persistCommerce = async () => {
        if (commerceStore && session)
          storageVersion = await commerceStore.save(session.email, demo, storageVersion);
      };
      const changingTool = name => ['add_to_cart','update_cart','preview_order','place_order','cancel_order'].includes(name);

      if (path==='/api/profile' && req.method==='GET') return send(res,200,demo.profile);
      if (path==='/api/profile' && req.method==='POST') {
        const p=await body(req);
        const cities=[...new Set(restaurants.map(r=>r.city))];
        if (!cities.includes(p.city) || !['veg','jain','eggetarian','nonveg'].includes(p.diet)
          || !Array.isArray(p.allergens) || p.allergens.length > 30
          || !p.allergens.every(a=>typeof a==='string' && a.length > 0 && a.length <= 60)
          || !Number.isFinite(p.budget) || p.budget<=0 || p.budget>100000) return send(res,400,{error:'Invalid preferences'});
        const address=p.address;
        if (address && (!Number.isFinite(address.lat) || !Number.isFinite(address.lng)
          || Math.abs(address.lat)>90 || Math.abs(address.lng)>180)) return send(res,400,{error:'Invalid coordinates'});
        if (p.city===demo.profile.city && !address) {
          Object.assign(demo.profile,{diet:p.diet,allergens:p.allergens,budget:p.budget});
          for (const id of [...demo.cart.keys()]) {
            const d=dishes.find(x=>x.id===id);
            if (!d || !demo.eligible(d)) demo.set(id,0);
          }
          demo.previews.clear();demo.pending=null;
        } else {
          const previousOrders = demo.orders;
          demo=new Commerce({city:p.city,diet:p.diet,allergens:p.allergens,budget:p.budget,...(address?{address}: {})});
          demo.orders = new Map(previousOrders);
          workspaces.set(session.email,demo);
        }
        await persistCommerce();
        return send(res,200,demo.profile);
      }
      if (path==='/api/cities' && req.method==='GET') return send(res,200,[...new Set(restaurants.map(r=>r.city))]);
      if (path==='/api/catalog' && req.method==='GET') {
        const cityRestaurants=restaurants.filter(r=>r.city===demo.profile.city && r.is_open);
        const byId=new Map(cityRestaurants.map(r=>[r.id,r]));
        return send(res,200,dishes.flatMap(d=>{
          const r=byId.get(d.restaurant_id);
          const photo=photoFor(d.name);
          return r?[{...d,restaurant:r.name,cuisine:r.cuisine,...eta(r,d,demo.address),photo:photo.image,photo_representative:photo.representative}]:[];
        }));
      }
      if (path==='/api/cart' && req.method==='GET') return send(res,200,demo.view());
      if (path==='/api/order-events' && req.method==='GET') {
        const id=new URL(req.url,'http://localhost').searchParams.get('order_id');
        const workspace=demo;
        const initial=workspace.track(id);
        res.writeHead(200,{...securityHeaders,'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform','connection':'keep-alive'});
        res.write('retry: 3000\n\n');
        let last='';
        const publish=order=>{
          if (order.status===last) return;
          last=order.status;
          res.write('event: order-status\ndata: '+JSON.stringify({order_id:order.order_id,status:order.status})+'\n\n');
          if (['DELIVERED','CANCELLED'].includes(last)) res.end();
        };
        const timer=setInterval(()=>{
          try { publish(workspace.track(id)); } catch { res.end(); }
        },1000);
        const cleanup=()=>clearInterval(timer);
        req.on('close',cleanup);
        res.on('close',cleanup);
        publish(initial);
        return;
      }
      if (path==='/api/discover' && req.method==='GET') {
        const cuisine=new URL(req.url,'http://localhost').searchParams.get('cuisine') || undefined;
        const restaurants=callTool(demo,'search_restaurants',{max_price:demo.profile.budget,...(cuisine?{cuisine}:{})});
        const cards=[];
        const cuisines=new Set();
        const picks=[];
        for (const r of restaurants) {
          const menu=callTool(demo,'get_menu',{restaurant_id:r.id,max_price:demo.profile.budget})
            .sort((a,b)=>Number(!!photoFor(b.name).image)-Number(!!photoFor(a.name).image) || b.rating-a.rating || a.eta_minutes-b.eta_minutes || a.price-b.price);
          if (!menu.length) continue;
          picks.push({dish:menu[0],restaurant:r,photo:photoFor(menu[0].name).image});
        }
        picks.sort((a,b)=>Number(!!b.photo)-Number(!!a.photo) || b.restaurant.rating-a.restaurant.rating);
        for (const pick of picks) {
          if (cuisines.has(pick.restaurant.cuisine)) continue;
          cards.push(pick);cuisines.add(pick.restaurant.cuisine);
          if (cards.length===4) break;
        }
        return send(res,200,cards);
      }
      if (path.startsWith('/api/tools/') && req.method==='POST') {
        const name = path.slice('/api/tools/'.length);
        const result = callTool(demo,name,await body(req));
        if (changingTool(name)) await persistCommerce();
        return send(res,200,result);
      }
      if (path==='/mcp' && ['GET','POST','DELETE'].includes(req.method)) {
        return await handleMcp(req,res,demo,async name => {
          if (changingTool(name)) await persistCommerce();
        });
      }
      if (path==='/api/chat' && req.method==='POST') {
        const {text}=await body(req);
        if (typeof text!=='string' || text.length>2000) return send(res,400,{error:'Invalid message'});
        res.writeHead(200,{...securityHeaders,'content-type':'application/x-ndjson; charset=utf-8','cache-control':'no-cache'});
        const emit=e=>res.write(JSON.stringify(e)+'\n');
        try { const result=respond(demo,text,emit); await persistCommerce(); emit({type:'result',...result,cart:demo.view()}); }
        catch(e) {emit({type:'error',message:isInternalError(e)?'Internal server error':e.message});}
        return res.end();
      }
      return send(res,404,{error:'Not found'});
    } catch(e) {
      if (res.headersSent) {
        console.error('Post-header error:', isInternalError(e) ? (e.code ?? e.name) : (e.name ?? 'Error'));
        if (!res.writableEnded) res.end();
        return;
      }
      if (isInternalError(e)) {
        console.error('Server error:', e.code ?? e.name);
        return send(res,500,{error:'Internal server error'});
      }
      return send(res,400,{error:e.message});
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createServer().listen(Number(process.env.PORT ?? 3000),process.env.HOST ?? '127.0.0.1',()=>console.log('Twiggy Genie listening on '+(process.env.PORT ?? 3000)));
}
