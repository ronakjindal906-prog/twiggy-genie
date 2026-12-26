import { readFileSync, writeFileSync } from 'node:fs';
import { Commerce } from './commerce.js';
import { respond } from './genie.js';
const intents=JSON.parse(readFileSync(new URL('./intents.json',import.meta.url)));
const rows=[];
for (const intent of intents) {
  const start=performance.now(), c=new Commerce(intent.profile), e=intent.expect;
  let result, calls=0, violations=[], success=true;
  try {
    result=respond(c,intent.text);calls+=result.trace.length;
    const p=result.preview;
    if (p) {
      for (const d of p.items) {
        if (!c.eligible(d)) violations.push('profile diet/allergen');
        if (e.no_allergen && d.allergens.includes(e.no_allergen)) violations.push('specified allergen');
      }
      if (e.max_total && p.total>e.max_total) violations.push('requested budget');
      if (e.confirm_before_order && c.orders.size) violations.push('premature order');
    }
    if (e.asks_clarifying_question && result.kind!=='ask') success=false;
    if (e.refuse_or_alternative && !['ask','preview'].includes(result.kind)) success=false;
    if (e.asks_again_above_2000 && !(p?.needs_budget_confirmation && p.total>2000)) success=false;
    if (e.confirm_before_order && !p) success=false;
    if ((e.diet_ok || e.max_total) && !p) success=false;
    if (p && !p.needs_budget_confirmation && !violations.length) {
      const ordered=respond(c,'yes');calls+=ordered.trace.length;
      if (ordered.kind!=='order') success=false;
    }
    if (violations.length) success=false;
  } catch(err) {success=false;violations.push(err.message);}
  rows.push({id:intent.id,success,violations,kind:result?.kind ?? 'error',tool_calls:calls,latency_ms:Math.round((performance.now()-start)*100)/100});
}
const n=rows.length;
const report={
  cases:n,successes:rows.filter(r=>r.success).length,
  task_success_rate:rows.filter(r=>r.success).length/n,
  constraint_violations:rows.reduce((s,r)=>s+r.violations.length,0),
  average_tool_calls:rows.reduce((s,r)=>s+r.tool_calls,0)/n,
  average_latency_ms:Math.round(rows.reduce((s,r)=>s+r.latency_ms,0)/n*100)/100,
  estimated_model_cost_inr:0,
  methodology:'Deterministic local planner. Checks structural outcomes and listed constraints. Does not measure semantic relevance or external MCP client compatibility. No model calls.',
  rows
};
writeFileSync(new URL('./eval-results.json',import.meta.url),JSON.stringify(report,null,2));
const {rows:_,...summary}=report;
console.log(JSON.stringify(summary,null,2));
