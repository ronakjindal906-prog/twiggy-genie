import { Commerce } from './commerce.js';
const string = {type:'string'};
const num = {type:'number'};
const integer = {type:'integer'};
const strings = {type:'array',items:string};
const filters = {city:string,cuisine:string,name:string,min_rating:num,max_price:num,max_eta:num,min_spice:integer,diet:{type:'string',enum:['veg','jain','eggetarian','nonveg']},allergens:strings,open_only:{type:'boolean'}};
const definitions = [
  ['search_restaurants','Find restaurants matching delivery and food preferences.',filters,[],(c,a)=>c.search(a)],
  ['get_menu','List eligible dishes and calculated delivery times.',{restaurant_id:string,...filters},['restaurant_id'],(c,a)=>c.menu(a.restaurant_id,a)],
  ['add_to_cart','Add a dish to the current restaurant cart.',{dish_id:string,quantity:integer},['dish_id'],(c,a)=>c.add(a.dish_id,a.quantity)],
  ['view_cart','Show the current cart and total.',{},[],c=>c.view()],
  ['update_cart','Set an existing dish quantity, or zero to remove.',{dish_id:string,quantity:integer},['dish_id','quantity'],(c,a)=>c.set(a.dish_id,a.quantity)],
  ['preview_order','Calculate the final cart and issue a checkout confirmation reference.',{},[],c=>c.preview()],
  ['place_order','Place the previewed order after the user agrees.',{confirmation_id:string,budget_confirmed:{type:'boolean'}},['confirmation_id'],(c,a)=>c.place(a.confirmation_id,a.budget_confirmed)],
  ['track_order','Read the current delivery status.',{order_id:string},['order_id'],(c,a)=>c.track(a.order_id)],
  ['order_history','List recent orders in this demo workspace.',{},[],c=>[...c.orders.keys()].reverse().map(id=>c.track(id))],
  ['cancel_order','Cancel an order before preparation begins.',{order_id:string},['order_id'],(c,a)=>c.cancel(a.order_id)]
];
const obj=(properties,required=Object.keys(properties))=>({type:'object',properties,required});
const arr=items=>({type:'array',items});
const bool={type:'boolean'};
const dishSchema=obj({id:string,restaurant_id:string,name:string,veg_type:string,jain_friendly:bool,spice_level:integer,allergens:strings,price:num,prep_minutes:num,rating:num},['id','restaurant_id','name','price']);
const cartSchema=obj({items:arr(dishSchema),total:num,restaurant_id:{type:['string','null']}});
const resultSchemas={
  search_restaurants:arr(obj({id:string,name:string,city:string,cuisine:string,rating:num,is_open:bool,qualifying_dishes:integer,min_price:num,eta_minutes:num})),
  get_menu:arr(dishSchema),
  add_to_cart:cartSchema,view_cart:cartSchema,update_cart:cartSchema,
  preview_order:obj({...cartSchema.properties,confirmation_id:string,expires_in_seconds:num,needs_budget_confirmation:bool}),
  place_order:obj({...cartSchema.properties,order_id:string,created_at:num,status:string}),
  order_history:arr(obj({...cartSchema.properties,order_id:string,created_at:num,status:string})),
  track_order:obj({...cartSchema.properties,order_id:string,created_at:num,status:string}),
  cancel_order:obj({...cartSchema.properties,order_id:string,created_at:num,status:string})
};
export const toolList = definitions.map(([name,description,properties,required])=>({
  name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},
  outputSchema:obj({result:resultSchemas[name]})
}));
export function callTool(commerce,name,args={}) {
  const def = definitions.find(d=>d[0]===name);
  if (!def) throw Error('Unknown tool');
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw Error('Invalid arguments');
  const [, ,properties,required,fn] = def;
  for (const key of required) if (!Object.hasOwn(args,key) || args[key] == null) throw Error('Missing '+key);
  for (const [key,value] of Object.entries(args)) {
    if (!Object.hasOwn(properties,key)) throw Error('Unexpected field '+key);
    const s=properties[key];
    const type=Array.isArray(value)?'array':Number.isInteger(value)?'integer':typeof value;
    if (!(type===s.type || (s.type==='number' && type==='integer'))) throw Error('Invalid '+key);
    if (s.enum && !s.enum.includes(value)) throw Error('Invalid '+key);
    if (s.type==='array' && !value.every(v=>typeof v==='string')) throw Error('Invalid '+key);
  }
  return fn(commerce,args);
}
export function rpc(commerce,body) {
  const {id,method,params={}}=body;
  const response = result=>({jsonrpc:'2.0',id,result});
  const error = (code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
  if (id == null) return null;
  if (method==='initialize') return response({protocolVersion:['2025-03-26','2024-11-05','2025-06-18'].includes(params.protocolVersion)?params.protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'twiggy-genie',version:'1.0.0'}});
  if (method==='ping') return response({});
  if (method==='tools/list') return response({tools:toolList});
  if (method==='tools/call') {
    try {
      const result=callTool(commerce,params.name,params.arguments ?? {});
      return response({content:[{type:'text',text:JSON.stringify(result)}],structuredContent:{result}});
    } catch(e) {return response({isError:true,content:[{type:'text',text:e.message}]});}
  }
  return error(-32601,'Method not found');
}
export { Commerce };
