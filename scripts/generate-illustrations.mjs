import { mkdirSync, writeFileSync } from 'node:fs';

const output = new URL('../web/public/photos/', import.meta.url);
mkdirSync(output, { recursive: true });
let seed = 1;
function random() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function ellipse(x,y,rx,ry,fill,extra='') { return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`; }
function grains(cx,cy,rx,ry,colors,count,wide=4,high=1.6) {
  let s='';
  for(let i=0;i<count;i++) {
    const a=random()*Math.PI*2, r=Math.sqrt(random()), x=cx+Math.cos(a)*rx*r, y=cy+Math.sin(a)*ry*r;
    s+=ellipse(x,y,wide,high,colors[Math.floor(random()*colors.length)],`transform="rotate(${(random()*160-80).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"`);
  }
  return s;
}
function leaves(x,y) {
  return `<g transform="translate(${x} ${y}) rotate(-18)"><path d="M0 12 Q2 -1 11 -11 M3 4 Q-13 3 -10 -8 Q1 -9 3 4 M7 -3 Q6 -17 17 -18 Q20 -8 7 -3 M1 10 Q-12 12 -13 2 Q-4 -1 1 10" fill="#577844" stroke="#405e36" stroke-width="1.5"/></g>`;
}
function bowl(x,y,rx,ry,fill) {
  return ellipse(x+3,y+7,rx,ry,'#493625','opacity=".18"')+ellipse(x,y,rx,ry,'#b99c73')+ellipse(x,y-2,rx-4,ry-4,'#fff7e5')+ellipse(x,y-2,rx-10,ry-10,fill);
}
const themes={
  'South Indian':['#d9e0c4','#bc763b'], 'North Indian':['#e6cbb4','#a94f2c'],
  'Chinese':['#d9d6bd','#a76a38'], 'Street Food':['#e8d4a7','#ba6633'],
  'Biryani':['#e3d1a6','#d3a24e'], 'Healthy':['#cdddc8','#819756'],
  'Desserts':['#ead9bb','#e4b66d'], 'Seafood':['#cddedb','#c77c47']
};
function food(kind,fill) {
  if(kind==='South Indian') return bowl(320,234,177,134,'#f7edcf')+
    `<g transform="rotate(-18 310 228)"><path d="M178 214 Q302 156 448 193 L429 247 Q310 273 192 257Z" fill="#c68436" stroke="#9e5e25" stroke-width="4"/><path d="M188 216 Q312 168 438 198" fill="none" stroke="#f1be62" stroke-width="8"/></g>`+
    bowl(421,300,45,33,'#f0e1b2')+grains(421,298,28,18,['#657641','#967548'],18,2,1)+leaves(245,277);
  if(kind==='Biryani') return bowl(320,235,178,133,fill)+grains(320,231,161,111,['#f5db87','#f8e8ba','#c78638','#e5b44b'],430,6,1.8)+leaves(287,208)+leaves(362,258);
  if(kind==='Chinese') return bowl(320,235,178,133,'#a66332')+
    Array.from({length:22},(_,i)=>`<path d="M${198+i*3} ${188+i*4} Q${275+i*3} ${148+i*5} ${346+i*3} ${203+i*4} T${430-i} ${249+i*2}" fill="none" stroke="${i%2?'#e7b763':'#f0ce83'}" stroke-width="4" stroke-linecap="round"/>`).join('')+grains(319,233,125,85,['#68804a','#b3432a'],36,4,2);
  if(kind==='Desserts') return bowl(320,235,178,133,fill)+
    [[252,206],[337,186],[383,249],[283,269]].map(([x,y])=>ellipse(x+2,y+5,42,29,'#ae7538')+ellipse(x,y,40,27,'#f5dd9c')+grains(x,y,32,19,['#b68c42','#78904a','#e9ca74'],18,3,1.2)).join('');
  if(kind==='Street Food') return bowl(320,235,178,133,fill)+grains(320,235,158,108,['#a44e27','#d58b48','#e3a85c'],180,4,2)+
    `<g transform="rotate(-12 357 211)"><rect x="310" y="168" width="105" height="61" rx="24" fill="#b77b38"/><rect x="310" y="162" width="105" height="57" rx="24" fill="#e5ad5c"/></g>`+leaves(245,231);
  if(kind==='Healthy') return bowl(320,235,178,133,fill)+grains(320,235,158,108,['#6c854e','#afbf72','#e4b25b','#c26043','#e7dd9e'],230,6,3)+leaves(296,217);
  return bowl(320,235,178,133,fill)+grains(320,235,158,108,['#a4522d','#c6793c','#df9755'],115,3,1.5)+
    Array.from({length:12},(_,i)=>{const a=i*Math.PI/6,x=320+Math.cos(a)*105,y=235+Math.sin(a)*68;return `<rect x="${x-12}" y="${y-9}" width="24" height="18" rx="5" fill="#e4b67d" stroke="#b47d48" stroke-width="2"/>`;}).join('')+leaves(316,219)+leaves(349,249);
}
for(const [kind,[bg,fill]] of Object.entries(themes)) {
  seed=kind.length*197+kind.charCodeAt(0);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" role="img" aria-label="${kind} cuisine illustration">
  <defs><pattern id="linen" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 1H7 M1 0V7" stroke="#fff" stroke-opacity=".17" stroke-width=".7"/></pattern></defs>
  <path fill="${bg}" d="M0 0H640V480H0z"/><path fill="url(#linen)" d="M0 0H640V480H0z"/>
  <path d="M0 372 Q94 315 152 480 H0Z" fill="#586d50" opacity=".45"/>
  ${ellipse(324,247,184,138,'#54402d','opacity=".17"')}${food(kind,fill)}
  <g fill="none" stroke="#79694e" stroke-width="4" stroke-linecap="round" opacity=".65"><path d="M86 184v42m-7-51v19q7 9 14 0v-19m-7 51v69"/><path d="M555 174q-14 18-8 46v72"/></g></svg>`;
  writeFileSync(new URL(`illustration-${kind.toLowerCase().replaceAll(' ','-')}.svg`,output),svg);
}
