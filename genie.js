import { dishes, restaurants } from './commerce.js';
import { callTool } from './tools.js';
const aliases = {peanuts:'peanut',groundnuts:'peanut','tree nuts':'tree_nut','tree nut':'tree_nut',nuts:'tree_nut',milk:'dairy',dairy:'dairy',gluten:'gluten',soy:'soy',eggs:'egg',egg:'egg',shellfish:'shellfish',prawns:'shellfish',prawn:'shellfish'};
const cuisineNames = [...new Set(restaurants.map(r=>r.cuisine))];
const baseNames = [...new Set(dishes.map(d=>d.name.replace(/ \((Regular|Special|Large|Combo)\)$/,'')))].sort((a,b)=>b.length-a.length);
const wordNumbers = {one:1,two:2,three:3,four:4,five:5,ten:10};
export function respond(c,text,emit=()=>{}) {
  const trace=[];
  const call=(name,args={})=>{
    const started=performance.now();
    const result=callTool(c,name,args);
    const ms=Math.round((performance.now()-started)*100)/100;
    trace.push({name,args,ms}); emit({type:'tool',name,args,ms}); return result;
  };
  const hinglish=/\b(mujhe|chahiye|haan|kar do|karo|teekha|kam|wala)\b/i.test(text);
  if (hinglish) c.hinglish=true;
  const translations={
    'Order placed. Your delivery timeline is now live.':'Order ho gaya! Delivery ka status timeline mein dikhega.',
    'Here is your cart preview. Reply yes to place the order.':'Yeh aapka cart hai. Order confirm karne ke liye haan boliye.',
    'What would you like to eat, or what cuisine do you prefer?':'Aapko kya khana hai? Koi dish ya cuisine batayein.'
  };
  const finish=(message,kind='message',extra={})=>({message:c.hinglish ? translations[message] ?? message : message,kind,trace,...extra});
  const t=text.toLowerCase().trim().replace(/\bhaan\b/g,'yes').replace(/\bteekha\b/g,'spicy')
    .replace(/\bkam spicy\b/g,'less spicy').replace(/\bdo kar do\b/g,'make it two');
  if (c.suggestion) {
    const suggestion=c.suggestion;
    c.suggestion=null;
    if (/^(yes|confirm|go ahead)[.! ]*$/.test(t) || t===suggestion.name.toLowerCase()) {
      const cart=call('view_cart');
      if (cart.items.length && cart.restaurant_id!==suggestion.restaurant_id)
        return finish('Clear the current cart before switching restaurants.','ask');
      call('add_to_cart',{dish_id:suggestion.id,quantity:suggestion.quantity});
      c.preferences=suggestion.preferences;
      return preview();
    }
  }
  if (c.clarification?.type==='quantity') {
    if (/^(no|cancel|never mind)[.! ]*$/.test(t)) {
      c.clarification=null;return finish('Quantity change cancelled. Your cart is unchanged.');
    }
    const cart=call('view_cart');
    const matches=cart.items.filter(d=>d.name.toLowerCase().split(/\W+/).some(w=>w.length>3 && t.includes(w)));
    if (matches.length!==1) return finish('Which cart item should I change? Please name one dish.','ask');
    const quantity=c.clarification.quantity;
    c.clarification=null;
    call('update_cart',{dish_id:matches[0].id,quantity});
    return preview();
  }
  const higherConfirmed=/^(confirm higher total|yes confirm higher total)[.! ]*$/.test(t);
  if (higherConfirmed || /^(yes|confirm|place (the |my )?order|go ahead)[.! ]*$/.test(t)) {
    if (!c.pending) return finish('There is no current preview. Tell me what you would like to order.','ask');
    if (c.pending.needs_budget_confirmation && !higherConfirmed)
      return finish('The total exceeds your budget or ₹2,000. Say “confirm higher total” to approve it, or change the cart.','ask');
    const order=call('place_order',{confirmation_id:c.pending.confirmation_id,budget_confirmed:higherConfirmed});
    c.pending=null;
    return finish('Order placed. Your delivery timeline is now live.','order',{order});
  }
  if (/^(no|cancel|never mind)[.! ]*$/.test(t)) {c.pending=null;return finish('Checkout paused. Your cart is still available.');}
  if (/^(review|preview)( the| my)? cart[.! ]*$/.test(t)) {
    const cart=call('view_cart');
    if (!cart.items.length) return finish('Your cart is empty. What would you like to eat?','ask');
    return preview();
  }
  if (/\b(my usual|usual order|mera usual)\b/.test(t)) {
    const cart=call('view_cart');
    if (cart.items.length) return finish('Please clear the current cart before repeating an order.','ask');
    const previous=call('order_history').find(o=>o.status!=='CANCELLED');
    if (!previous) return finish('You have no previous orders in this demo yet. What would you like?','ask');
    for (const item of previous.items) call('add_to_cart',{dish_id:item.id,quantity:item.quantity});
    c.preferences={};
    return preview();
  }
  if (/^(clear|empty)( the| my)? cart[.! ]*$/.test(t)) {
    const cart=call('view_cart');
    for (const item of cart.items) call('update_cart',{dish_id:item.id,quantity:0});
    c.pending=null;c.preferences={};
    return finish('Cart cleared. What would you like to eat?');
  }
  const quantityMatch=t.match(/(?:^|order |make it |quantity to |for )(\d+|one|two|three|four|five|ten)\b/);
  const quantity=quantityMatch ? Number(quantityMatch[1]) || wordNumbers[quantityMatch[1]] : 1;
  if (/^(make it|change (it|quantity) to)\b/.test(t) && !/\b(less spicy|cheaper)\b/.test(t)) {
    const cart=call('view_cart');
    if (cart.items.length>1 && quantityMatch) {
      c.pending=null;c.clarification={type:'quantity',quantity};
      return finish('Which cart item should I make '+quantity+'? Please name one dish.','ask');
    }
    if (cart.items.length!==1 || !quantityMatch) return finish('Which item and quantity should I change?','ask');
    call('update_cart',{dish_id:cart.items[0].id,quantity});
    return preview();
  }
  if (/^(swap\b|make (it|this) (less spicy|cheaper)|something (less spicy|cheaper))/.test(t)) {
    const cart=call('view_cart');
    const matches=cart.items.filter(d=>d.name.toLowerCase().split(/\W+/).some(w=>w.length>3 && t.includes(w)));
    const item=matches.length===1 ? matches[0] : cart.items.length===1 ? cart.items[0] : null;
    if (!item) {c.pending=null;return finish('Which cart item should I swap?','ask');}
    const {min_spice:unusedSpice,...swapPreferences}=c.preferences ?? {};
    const menu=call('get_menu',{restaurant_id:item.restaurant_id,...swapPreferences});
    const replacement=menu.filter(d=>d.id!==item.id && (/less spicy/.test(t) ? d.spice_level<item.spice_level : true)
      && (/cheaper/.test(t) ? d.price<item.price : true)
      && cart.total-item.price*item.quantity+d.price*item.quantity <= (c.preferences?.max_price ?? c.profile.budget))
      .sort((a,b)=>b.rating-a.rating || a.price-b.price)[0];
    if (!replacement) return finish('I could not find a matching replacement in this restaurant.','ask');
    call('update_cart',{dish_id:item.id,quantity:0});
    call('add_to_cart',{dish_id:replacement.id,quantity:item.quantity});
    return preview();
  }
  // Restaurant names can contain dish words, such as Dosa House.
  // Exclude the restaurant name when interpreting the requested food.
  const restaurant=restaurants.find(r=>t.includes(r.name.toLowerCase()));
  const requestedRestaurant=t.match(/^(?:order|find) from\s+([^,]+)(?:,|$)/)?.[1]?.trim();
  if (requestedRestaurant && !restaurant)
    return finish(`I couldn't find ${requestedRestaurant}. Which restaurant would you like?`,'ask');
  const foodText=restaurant ? t.replace(restaurant.name.toLowerCase(),' ') : t;
  const named=baseNames.find(n=>foodText.includes(n.toLowerCase()));
  const keywords=['biryani','paneer','dosa','rice','noodles','curry','pav','dessert','chicken','prawn','egg'];
  const keyword=named ? null : keywords.find(n=>foodText.includes(n));
  const requestedProteins=['chicken','paneer','egg','prawn','mutton'].filter(n=>foodText.includes(n));
  const cuisine=cuisineNames.find(n=>foodText.includes(n.toLowerCase()) || (n==='Desserts' && foodText.includes('dessert')));
  const diet=t.includes('jain')?'jain':/vegetarian|\bveg\b/.test(t)?'veg':undefined;
  const allergens=[];
  for (const [alias,canonical] of Object.entries(aliases)) {
    if (new RegExp('(?:no |without |allergic to |free of )'+alias+'\\b|\\b'+alias+'[- ]free').test(t)) allergens.push(canonical);
  }
  if (/no peanuts|peanut.free/.test(t)) allergens.push('peanut');
  const budgetMatch=t.match(/(?:under|below|budget(?: of)?|up to)\s*(?:₹|rs\.?\s*)?(\d+)/);
  const etaMatch=t.match(/(?:in|within|under)\s*(\d+)\s*(?:minutes?|mins?)/);
  const filters={allergens};
  if (diet) {
    if (c.profile.diet==='jain' || (c.profile.diet==='veg' && diet!=='jain')) filters.diet=c.profile.diet;
    else filters.diet=diet;
  }
  if (budgetMatch) filters.max_price=Number(budgetMatch[1]);
  if (etaMatch) filters.max_eta=Number(etaMatch[1]);
  if (/spicy|spice/.test(t)) filters.min_spice=4;
  if (cuisine) filters.cuisine=cuisine;
  if (restaurant && !named && !keyword && !cuisine && !diet && !filters.min_spice)
    return finish('What would you like from '+restaurant.name+'? Please name a dish or cuisine.','ask');
  if (!named && !keyword && !cuisine && !restaurant && !diet && !filters.min_spice)
    return finish('What would you like to eat, or what cuisine do you prefer?','ask');
  if (restaurant) filters.name=restaurant.name;
  const matches=call('search_restaurants',filters);
  let candidates=[], alternatives=[];
  for (const r of matches) {
    const {cuisine:_,name:__,...menuFilters}=filters;
    const menu=call('get_menu',{restaurant_id:r.id,...menuFilters});
    for (const d of menu) {
      if (!filters.max_price || d.price*quantity<=filters.max_price) {
        const category=keywords.find(k=>t.includes(k));
        if (category && d.name.toLowerCase().includes(category) && !d.name.toLowerCase().includes(t.replace(/^(order|get me|i want)\s+/,'').trim()))
          alternatives.push({...d,restaurant_rating:r.rating});
      }
      if (named && !d.name.toLowerCase().includes(named.toLowerCase())) continue;
      if (keyword && keyword!=='dessert' && !d.name.toLowerCase().includes(keyword)) continue;
      if (requestedProteins.some(p=>!d.name.toLowerCase().includes(p))) continue;
      if (filters.max_price && d.price*quantity>filters.max_price) continue;
      candidates.push({...d,restaurant_rating:r.rating});
    }
  }
  candidates.sort((a,b)=>b.rating-a.rating || b.restaurant_rating-a.restaurant_rating || a.eta_minutes-b.eta_minutes || a.price-b.price);
  if (!candidates.length) {
    // Search other restaurants if the named one has no eligible match.
    if (restaurant) {
      const {name:unusedName,...broadFilters}=filters;
      const others=call('search_restaurants',broadFilters).filter(r=>r.id!==restaurant.id);
      const cart=call('view_cart');
      const limit=Math.min(c.profile.budget,filters.max_price ?? Infinity);
      const category=keywords.find(k=>foodText.includes(k));
      const options=[];
      for (const r of others) {
        const {cuisine:unusedCuisine,...menuFilters}=broadFilters;
        for (const d of call('get_menu',{restaurant_id:r.id,...menuFilters})) {
          if (cart.items.length && cart.restaurant_id!==d.restaurant_id) continue;
          if (cart.total+d.price*quantity>limit) continue;
          const label=d.name.toLowerCase();
          const exact=(!named || label.includes(named.toLowerCase()))
            && (!keyword || keyword==='dessert' || label.includes(keyword))
            && requestedProteins.every(p=>label.includes(p));
          if (!exact && (!category || !label.includes(category))) continue;
          options.push({...d,restaurant_rating:r.rating,exact});
        }
      }
      options.sort((a,b)=>Number(b.exact)-Number(a.exact) || b.rating-a.rating
        || b.restaurant_rating-a.restaurant_rating || a.eta_minutes-b.eta_minutes || a.price-b.price);
      const alternative=options[0];
      if (alternative) {
        const {cuisine:unusedCuisine,name:unusedName2,...preferences}=filters;
        c.suggestion={...alternative,quantity,preferences};c.pending=null;
        const other=others.find(r=>r.id===alternative.restaurant_id);
        return finish(`${restaurant.name} has no matching dish. Would you like ${quantity} × ${alternative.name} from ${other.name} for ₹${alternative.price*quantity} instead?`,'ask');
      }
    }
    alternatives.sort((a,b)=>b.rating-a.rating || b.restaurant_rating-a.restaurant_rating || a.eta_minutes-b.eta_minutes || a.price-b.price);
    const cart=call('view_cart');
    const alternative=alternatives.find(d=>(!cart.items.length || cart.restaurant_id===d.restaurant_id)
      && cart.total+d.price*quantity<=Math.min(c.profile.budget,filters.max_price ?? Infinity));
    if (alternative) {
      const {cuisine:unusedCuisine,name:unusedName,...preferences}=filters;
      c.suggestion={...alternative,quantity,preferences};c.pending=null;
      return finish(`I couldn't find the requested dish. Would you like ${quantity} × ${alternative.name} from ${restaurants.find(r=>r.id===alternative.restaurant_id)?.name} for ₹${alternative.price*quantity} instead?`,'ask');
    }
    c.pending=null;
    return finish('I could not find a dish matching those constraints. Would you like to change the dish or budget?','ask');
  }
  const chosen=candidates[0];
  const cart=call('view_cart');
  if (cart.items.length && cart.restaurant_id!==chosen.restaurant_id)
    return finish('Your cart contains a different restaurant. Clear it before switching restaurants?','ask');
  call('add_to_cart',{dish_id:chosen.id,quantity});
  const {cuisine:unusedCuisine,name:unusedName,...preferences}=filters;
  c.preferences=preferences;
  return preview();
  function preview() {
    const p=call('preview_order');
    if (c.preferences?.max_price != null && p.total > c.preferences.max_price) p.needs_budget_confirmation=true;
    c.pending=p;
    return finish(p.needs_budget_confirmation
      ? 'This total exceeds your budget or ₹2,000. Do you explicitly approve the higher total?'
      : 'Here is your cart preview. Reply yes to place the order.','preview',{preview:p});
  }
}
