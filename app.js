const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const money=n=>'₹'+n.toLocaleString('en-IN');
function bubble(who,text) {
  const b=el('div',null,'bubble '+(who==='You'?'user':'assistant'));
  b.append(el('b',who),el('p',text));$('messages').append(b);return b;
}
function cartView(cart) {
  const count=cart.items.reduce((n,d)=>n+d.quantity,0);
  $('cartCount').textContent=count;
  $('mobileCart').textContent='Cart · '+count+' items · '+money(cart.total ?? 0);
  const box=$('cart');box.replaceChildren();
  if (!cart.items.length) {box.append(el('p','Your cart is empty.','muted'));return;}
  for (const item of cart.items) {
    const row=el('div',null,'cartRow');
    const info=el('div');info.append(el('div',item.name),el('small',money(item.quantity*item.price),'muted'));
    const controls=el('div',null,'quantity');
    for(const [label,quantity] of [['−',item.quantity-1],['+',item.quantity+1]]) {
      const b=el('button',label);b.setAttribute('aria-label',(label==='+'?'Increase ':'Decrease ')+item.name);
      b.onclick=async()=>{try{retirePreviews();cartView(await tool('update_cart',{dish_id:item.id,quantity}));}catch(e){bubble('Genie',e.message);}};
      controls.append(b);
      if(label==='−')controls.append(el('span',String(item.quantity)));
    }
    row.append(info,controls);box.append(row);
  }
  const total=el('div',null,'cartRow total');total.append(el('span','Total'),el('span',money(cart.total)));box.append(total);
  const actions=el('div',null,'cartActions');
  const review=el('button','Review checkout','send');review.onclick=()=>send('review cart');
  const clear=el('button','Clear cart','subtle');clear.onclick=()=>send('clear cart');
  actions.append(review,clear);box.append(actions);
}
async function tool(name,args) {
  const r=await fetch('/api/tools/'+name,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(args)});
  const data=await r.json();if(!r.ok)throw Error(data.error ?? 'Could not update cart');return data;
}
function retirePreviews() {
  for(const button of document.querySelectorAll('.checkoutPreview button')) {
    button.disabled=true;
    button.textContent='Previous preview';
  }
}
function plateArt(dish,cuisine) {
  const name=dish.name.toLowerCase();
  let bg='#e5d3a8',food='#bd7839',art='';
  const herbs='<g fill="#638445"><ellipse cx="108" cy="43" rx="10" ry="4" transform="rotate(-25 108 43)"/><ellipse cx="140" cy="67" rx="9" ry="4" transform="rotate(-30 140 67)"/><ellipse cx="94" cy="68" rx="9" ry="4"/></g>';
  if(cuisine==='Desserts') {
    bg='#efd1c4';food='#e9b875';
    art='<g fill="#fff0c9" stroke="#d6a36b" stroke-width="2"><ellipse cx="95" cy="53" rx="19" ry="11"/><ellipse cx="132" cy="48" rx="19" ry="11"/><ellipse cx="120" cy="72" rx="20" ry="11"/></g><g fill="#a85539"><circle cx="95" cy="51" r="3"/><circle cx="132" cy="47" r="3"/><circle cx="120" cy="70" r="3"/></g>';
  } else if(/idli|dosa|vada|upma/.test(name)) {
    bg='#d5dfbd';food='#bc7137';
    art='<g fill="#fff0ce" stroke="#d2ad70" stroke-width="2"><ellipse cx="94" cy="50" rx="19" ry="12"/><ellipse cx="129" cy="46" rx="19" ry="12"/><ellipse cx="117" cy="71" rx="20" ry="12"/></g><ellipse cx="152" cy="68" rx="12" ry="9" fill="#f4dba0"/>';
  } else if(/paneer|masala|curry/.test(name)) {
    bg='#eac8ad';food='#b76032';
    art='<g fill="#f3cc83" stroke="#d69c54" stroke-width="2"><path d="M86 47l15-5 10 10-15 7z"/><path d="M116 40l16 1 8 13-18 3z"/><path d="M101 65l16-8 12 10-17 10z"/><path d="M139 58l13-3 9 10-15 6z"/></g>'+herbs;
  } else if(/pav|bhaji|dabeli/.test(name)) {
    bg='#e6c998';food='#a96330';
    art='<g fill="#eab66e" stroke="#b87b37" stroke-width="2"><rect x="76" y="43" width="37" height="23" rx="10" transform="rotate(-15 94 54)"/><rect x="88" y="62" width="37" height="22" rx="10" transform="rotate(-15 105 73)"/></g><ellipse cx="144" cy="60" rx="17" ry="13" fill="#a64d2a"/>'+herbs;
  } else {
    const grains=Array.from({length:34},(_,i)=>{const x=79+(i*29)%83,y=38+(i*17)%43;return '<ellipse cx="'+x+'" cy="'+y+'" rx="5" ry="2" transform="rotate('+((i*37)%100-50)+' '+x+' '+y+')"/>';}).join('');
    art='<g fill="#f3d397">'+grains+'</g>'+herbs;
  }
  const wrap=el('div',null,'plateArt');
  wrap.innerHTML=`<svg viewBox="0 0 240 120" aria-hidden="true">
    <rect width="240" height="120" fill="${bg}"/>
    <g opacity=".2" stroke="#fff" stroke-width="1"><path d="M0 18H240M0 35H240M0 52H240M0 69H240M0 86H240M0 103H240"/></g>
    <ellipse cx="124" cy="67" rx="76" ry="43" fill="#614829" opacity=".17"/>
    <ellipse cx="120" cy="59" rx="73" ry="42" fill="#fff8e5" stroke="#b89b6d" stroke-width="2"/>
    <ellipse cx="120" cy="59" rx="59" ry="33" fill="${food}"/>
    ${art}
    <path d="M25 30v45m-4-45v12q4 7 8 0V30m-4 15v30M209 29q-8 14-2 24v23" stroke="#806945" stroke-width="3" fill="none" stroke-linecap="round"/>
  </svg>`;
  return wrap;
}
async function discover() {
  const box=$('cards');box.replaceChildren(el('p','Loading menu…','muted'));
  try {
    const cards=await (await fetch('/api/discover?cuisine='+encodeURIComponent($('cuisineFilter').value))).json();
    box.replaceChildren();
    if(!cards.length){box.append(el('p','No matching dishes for this cuisine and profile.','muted'));return;}
    for(const {dish,restaurant,photo} of cards){
      const card=el('article',null,'foodCard');
      if(photo){const image=el('img',null,'foodPhoto');image.src=photo;image.alt='';image.loading='lazy';card.append(image);}
      else card.append(plateArt(dish,restaurant.cuisine));
      const content=el('div',null,'cardContent');
      content.append(el('div',restaurant.cuisine,'cardCuisine'),el('h3',dish.name),el('p',restaurant.name,'muted'));
      const meta=el('div',null,'cardMeta');meta.append(el('span','★ '+dish.rating.toFixed(1)),el('span',dish.eta_minutes+' min'),el('span',money(dish.price)));content.append(meta);
      const add=el('button','+ Add to cart','addButton');
      add.onclick=async()=>{add.disabled=true;try{retirePreviews();cartView(await tool('add_to_cart',{dish_id:dish.id,quantity:1}));await send('review cart');}catch(e){bubble('Genie',e.message.includes('one restaurant')?'Your cart contains food from another restaurant. Clear it to switch restaurants.':e.message);}finally{add.disabled=false;}};
      content.append(add);card.append(content);box.append(card);
    }
  } catch {box.replaceChildren(el('p','Menu could not be loaded.','muted'));}
}
function timeline(order) {
  const steps=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'];
  const box=$('timeline');box.replaceChildren();
  if(order.status==='CANCELLED'){box.append(el('p','Cancelled'));return;}
  for(const [i,s] of steps.entries()) box.append(el('div',(i<=steps.indexOf(order.status)?'● ':'○ ')+s.replaceAll('_',' '),'step '+(i<=steps.indexOf(order.status)?'active':'')));
}
let timer;
function watch(order) {
  clearInterval(timer);timeline(order);
  timer=setInterval(async()=>{
    try {
      const r=await fetch('/api/tools/track_order',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({order_id:order.order_id})});
      if(!r.ok)return;
      const o=await r.json();timeline(o);
      if(['DELIVERED','CANCELLED'].includes(o.status))clearInterval(timer);
    } catch {}
  },3000);
}
async function send(text) {
  if (!text.trim() || send.busy)return;
  retirePreviews();
  send.busy=true;$('message').value='';bubble('You',text);
  let trace;
  try {
    const response=await fetch('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text})});
    if(!response.ok)throw Error('Request failed');
    const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
    while(true){
      const {done,value}=await reader.read();buffer+=decoder.decode(value??new Uint8Array(),{stream:!done});
      const lines=buffer.split('\n');buffer=lines.pop();
      for(const line of lines){
        if(!line)continue;
        const event=JSON.parse(line);
        if(event.type==='tool'){
          if(!trace){trace=el('details',null,'trace');trace.append(el('summary','Tool activity'));$('messages').append(trace);}
          trace.append(el('div',event.name+' '+JSON.stringify(event.args)));
        }
        if(event.type==='error')bubble('Genie',event.message);
        if(event.type==='result'){
          bubble('Genie',event.message);cartView(event.cart);
          if(event.kind==='preview'){
            const preview=el('div',null,'checkoutPreview');
            preview.append(el('div','CHECKOUT PREVIEW','previewLabel'));
            for(const item of event.preview.items){
              const row=el('div',null,'previewRow');
              row.append(el('span',item.quantity+' × '+item.name),el('span',money(item.price*item.quantity)));
              preview.append(row);
            }
            const total=el('div',null,'previewTotal');
            total.append(el('span','Total'),el('span',money(event.preview.total)));preview.append(total);
            const b=el('button',event.preview.needs_budget_confirmation?'Approve higher total':'Confirm order','send');
            b.onclick=()=>send('yes');preview.append(b);$('messages').append(preview);
            preview.scrollIntoView({block:'nearest',behavior:'auto'});
          }
          if(event.order)watch(event.order);
        }
      }
      if(done)break;
    }
  }catch(e){bubble('Genie','Could not complete the request. Please try again.');}
  finally{send.busy=false;}
}
$('chatForm').onsubmit=e=>{e.preventDefault();send($('message').value);};
for(const b of $('suggestions').querySelectorAll('button'))b.onclick=()=>send(b.textContent);
function profileView(profile) {
  $('profile').replaceChildren();
  for(const v of [profile.city,profile.diet, ...profile.allergens.map(a=>'No '+a),money(profile.budget)+' budget']) $('profile').append(el('span',v,'tag'));
  $('city').value=profile.city;$('diet').value=profile.diet;$('budget').value=profile.budget;
  $('navCity').textContent='⌖ '+profile.city;
  $('navDiet').textContent=({veg:'Vegetarian',jain:'Jain',eggetarian:'Eggetarian',nonveg:'Non-vegetarian'})[profile.diet];
  for(const o of $('allergens').options)o.selected=profile.allergens.includes(o.value);
}
for (const city of await (await fetch('/api/cities')).json()) {
  const option=el('option',city);option.value=city;$('city').append(option);
}
profileView(await (await fetch('/api/profile')).json());
$('profileForm').onsubmit=async e=>{
  e.preventDefault();
  const profile={city:$('city').value,diet:$('diet').value,budget:Number($('budget').value),
    allergens:[...$('allergens').selectedOptions].map(o=>o.value)};
  const r=await fetch('/api/profile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(profile)});
  if(!r.ok){bubble('Genie','Could not save these preferences.');return;}
  profileView(await r.json());clearInterval(timer);cartView({items:[]});
  $('timeline').replaceChildren(el('p','Place an order to see its progress.','muted'));
  $('messages').replaceChildren();bubble('Genie','Preferences updated. What would you like to eat?');
  discover();
};
cartView(await (await fetch('/api/cart')).json());
$('cuisineFilter').onchange=discover;
$('navCity').onclick=$('navDiet').onclick=()=>{$('profileEditor').open=true;$('preferences').scrollIntoView({block:'center'});};
$('navCart').onclick=$('mobileCart').onclick=()=>$('checkout').scrollIntoView({block:'center'});
for(const b of document.querySelectorAll('[data-prompt]')) b.onclick=()=>{send(b.dataset.prompt);$('genieChat').scrollIntoView({block:'start'});};
discover();
