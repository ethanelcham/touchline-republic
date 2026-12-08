// ---------- data.js : fictional world tables + generation ----------
'use strict';
(function(){
const {R,clamp} = TR;

const ATTRS = ['pac','acc','sta','str','pas','vis','sho','dri','tck','mrk','hea','cmp','gk'];
const ATTR_NAMES = {pac:'Pace',acc:'Acceleration',sta:'Stamina',str:'Strength',pas:'Passing',vis:'Vision',sho:'Shooting',dri:'Dribbling',tck:'Tackling',mrk:'Marking',hea:'Heading',cmp:'Composure',gk:'Goalkeeping'};
const POSITIONS = ['GK','CB','FB','DM','CM','AM','W','ST'];
// weights per position for overall
const POS_W = {
  GK:{gk:10,cmp:2,str:1,pas:1,acc:1},
  CB:{tck:4,mrk:4,hea:3,str:3,pac:1,cmp:1.5,pas:1},
  FB:{pac:3,acc:2,tck:3,mrk:2,sta:2,pas:2,dri:1},
  DM:{tck:3,mrk:2.5,pas:3,vis:1.5,sta:2,str:1.5,cmp:1.5},
  CM:{pas:4,vis:3,sta:2,dri:2,tck:1.5,cmp:2,sho:1},
  AM:{pas:3,vis:4,dri:3.5,sho:2.5,cmp:2,acc:1.5},
  W:{pac:4,acc:3,dri:4,pas:2,sho:1.5,sta:1.5},
  ST:{sho:5,cmp:3,hea:2,pac:2,acc:2,dri:2,str:1.5}
};
function overall(p, pos){ pos = pos||p.pos; const w=POS_W[pos]; let s=0,t=0; for(const k in w){ s+=p.a[k]*w[k]; t+=w[k]; } return Math.round(s/t); }

// formations: slots {pos, x (0 own goal ->1 opp goal), y (0 top ->1 bottom)}
const FORMATIONS = {
  '4-4-2':[['GK',.03,.5],['FB',.24,.13],['CB',.2,.37],['CB',.2,.63],['FB',.24,.87],['W',.47,.13],['CM',.42,.38],['CM',.42,.62],['W',.47,.87],['ST',.66,.4],['ST',.66,.6]],
  '4-3-3':[['GK',.03,.5],['FB',.24,.13],['CB',.2,.37],['CB',.2,.63],['FB',.24,.87],['DM',.36,.5],['CM',.45,.3],['CM',.45,.7],['W',.64,.15],['ST',.7,.5],['W',.64,.85]],
  '4-2-3-1':[['GK',.03,.5],['FB',.24,.13],['CB',.2,.37],['CB',.2,.63],['FB',.24,.87],['DM',.36,.38],['DM',.36,.62],['W',.56,.15],['AM',.56,.5],['W',.56,.85],['ST',.71,.5]],
  '3-5-2':[['GK',.03,.5],['CB',.2,.28],['CB',.18,.5],['CB',.2,.72],['W',.44,.1],['DM',.36,.5],['CM',.46,.33],['CM',.46,.67],['W',.44,.9],['ST',.67,.4],['ST',.67,.6]],
  '5-3-2':[['GK',.03,.5],['FB',.28,.08],['CB',.19,.3],['CB',.18,.5],['CB',.19,.7],['FB',.28,.92],['CM',.42,.3],['DM',.38,.5],['CM',.42,.7],['ST',.65,.4],['ST',.65,.6]],
  '4-1-4-1':[['GK',.03,.5],['FB',.24,.13],['CB',.2,.37],['CB',.2,.63],['FB',.24,.87],['DM',.34,.5],['W',.5,.13],['CM',.47,.38],['CM',.47,.62],['W',.5,.87],['ST',.7,.5]],
  '4-3-1-2':[['GK',.03,.5],['FB',.24,.13],['CB',.2,.37],['CB',.2,.63],['FB',.24,.87],['CM',.42,.3],['DM',.38,.5],['CM',.42,.7],['AM',.56,.5],['ST',.68,.4],['ST',.68,.6]]
};

// ---------- invented name tables (syllable-built, fictional) ----------
const FN = ['Aren','Bastel','Corvin','Dorin','Elio','Faran','Gavro','Hollen','Iver','Jaro','Kasim','Lorcan','Mateo','Nevan','Orrin','Pavel','Quill','Rasmo','Soren','Taviel','Ulric','Vasko','Wendel','Yorin','Zeno','Anse','Brannoc','Cael','Davor','Emeric','Fenn','Galen','Hask','Ilian','Jory','Kellan','Lio','Marek','Niko','Odran','Petar','Remy','Silas','Teodor','Valen','Wilmer','Xavo','Yann','Zarek','Alvo','Benno','Ciro','Dario','Edvin','Florin','Gorin','Haldo','Ismo','Joren','Kristo','Luka','Milos','Noam','Oskel','Rafe','Stellan','Tomo','Vito','Arvid','Bodin','Casper','Dusan','Eskil','Faust'];
const LN_A = ['Var','Kel','Dra','Mor','Sten','Bra','Hal','Ost','Vel','Tor','Lun','Gar','Fen','Ris','Cal','Dor','Mar','Pel','Sar','Tav','Ul','Zan','Bel','Cor','Har','Jas','Kor','Lev','Nor','Orl','Rav','Sev','Tre','Vos','Wen','Yar'];
const LN_B = ['ic','enko','ström','ari','evic','ano','dsen','berg','ov','ez','ani','ello','ard','mann','ski','oux','ens','ford','well','ado','ich','ius','ova','rin','ten','ley','son','ek','ova','ira','lund','eau','oni','vik','mir','ast'];
const TOWN_A = ['Kestr','Marr','Dun','Halv','Ors','Calder','Voss','Ost','Brenn','Thal','Lyr','Grav','Wex','Ambr','Corr','Fald','Hesk','Ivr','Jorv','Kald','Lom','Myr','Narv','Pell','Quar','Rost','Selm','Tarn','Ulm','Varn','Wyn','Zel','Bry','Cael','Drav','Elm'];
const TOWN_B = ['ow Bay','gate','mere','ik','mouth','ra','bridge','wyn','haven','ford','ston','holm','dale','port','field','by','wick','am','ton','ridge','moor','vale','sund','burg','ness','ley','shore','hollow'];
const SUFFIX = ['Athletic','United','Rovers','City','Wanderers','FC','Town','Sporting','Albion','Rangers','Dynamo','Olympic','Harriers','Spartans','Mariners','Union','Borough','Corinth','SC','Real'];
const STADIUM = ['Park','Ground','Arena','Field','Stadium','Lane','Road','Meadow','Bowl','Common'];
const NATIONS = [['Valdora','VAL'],['Ostmark','OST'],['Calvany','CAL'],['Serenne','SER'],['Drovia','DRO'],['Kaltheim','KAL'],['Lusara','LUS'],['Ambrisia','AMB'],['Norvik','NOR'],['Tessaly','TES']];
const KIT_COLS = ['#d23b3b','#2b5fd9','#f2f2f2','#1b1b1b','#ffcc29','#1d9a5b','#7a2bd9','#ff7a1a','#5fc6ff','#8b1e3f','#0e2a5c','#3fbf9f','#b3b3b3','#e85aa8','#6b4f2a','#c9e265'];

function personName(){ const ln = R.pick(LN_A)+R.pick(LN_B); return {first:R.pick(FN), last: ln.charAt(0).toUpperCase()+ln.slice(1)}; }
function townName(used){ for(let k=0;k<200;k++){ const t=R.pick(TOWN_A)+R.pick(TOWN_B); if(!used.has(t)){used.add(t);return t;} } return 'Newtown'+used.size; }

// position archetypes: base attribute biases
const POS_BIAS = {
  GK:{gk:13,cmp:4,str:2,pac:-12,sho:-25,dri:-20,tck:-20,hea:-6},
  CB:{tck:14,mrk:14,hea:12,str:12,pac:-4,dri:-12,sho:-14,vis:-6,gk:-60},
  FB:{pac:8,acc:8,sta:8,tck:8,mrk:5,pas:2,sho:-10,hea:-4,gk:-60},
  DM:{tck:10,mrk:8,pas:6,sta:8,str:5,sho:-6,dri:-2,gk:-60},
  CM:{pas:10,vis:8,sta:6,dri:3,tck:0,cmp:4,gk:-60},
  AM:{pas:8,vis:12,dri:10,sho:6,cmp:4,tck:-12,mrk:-12,hea:-6,gk:-60},
  W:{pac:12,acc:12,dri:12,pas:4,sho:2,tck:-12,mrk:-12,hea:-8,gk:-60},
  ST:{sho:14,cmp:8,hea:6,pac:4,acc:4,dri:4,str:4,tck:-16,mrk:-16,vis:-2,gk:-60}
};

function makePlayer(pos, quality, age, nat){
  const n = personName();
  age = age || R.i(17,34);
  nat = nat || (R.chance(0.78) ? NATIONS[0] : R.pick(NATIONS));
  // age curve: young players below peak
  const ageMod = age<=21 ? -(22-age)*2.2 : age>=31 ? -(age-30)*1.4 : 0;
  const q = quality + ageMod;
  const a = {};
  for(const k of ATTRS){ a[k] = Math.round(clamp(q + (POS_BIAS[pos][k]||0) + R.gauss(0,7), 8, 97)); }
  if(age>=30){ a.pac = clamp(a.pac - (age-29)*2,8,97); a.acc=clamp(a.acc-(age-29)*2,8,97); }
  const p = { id: TR.uid(), first:n.first, last:n.last, nat:nat[1], age, pos, a,
    pot: 0, fit: 100, mor: 70 + R.i(-10,10), form: [], inj: 0, injName:'', susp: 0, yc:0,
    wage: 0, yrs: R.i(1,4), clubId: null, num: 0, listed:false, loanList:false, onLoanFrom:null,
    stats:{apps:0,goals:0,assists:0,rat:0,clean:0,yel:0,red:0, motm:0}, career:{apps:0,goals:0},
    prone: R.r(0.5,1.5), sharp: 80, foot: R.chance(0.75)?'R':'L', hist:[] };
  const ov = overall(p);
  const headroom = age<=19? R.i(8,28) : age<=22? R.i(4,20) : age<=25? R.i(0,10) : age<=28? R.i(0,4) : 0;
  p.pot = clamp(ov + headroom, ov, 96);
  p.wage = wageFor(p);
  return p;
}
function valueOf(p){ const ov = overall(p); let v = Math.pow(1.13, ov-40) * 9000; const ageF = p.age<=21? 1.6 : p.age<=24 ? 1.35 : p.age<=28 ? 1.1 : p.age<=31 ? .7 : .35; v*=ageF; v *= 1 + Math.max(0,p.pot-ov)/40; v *= p.yrs<=0? .3 : p.yrs===1 ? .7 : 1; return Math.round(v/1000)*1000; }
function wageFor(p){ const ov = overall(p); return Math.round(Math.pow(1.12, ov-40)*180/10)*10; }

function makeSquad(quality){
  const plan = ['GK','GK','GK','CB','CB','CB','CB','FB','FB','FB','FB','DM','DM','CM','CM','CM','AM','AM','W','W','W','W','ST','ST','ST'];
  return plan.map(pos=>makePlayer(pos, quality + R.gauss(0,4)));
}

TR.Data = {ATTRS,ATTR_NAMES,POSITIONS,POS_W,FORMATIONS,NATIONS,KIT_COLS,SUFFIX,STADIUM,overall,makePlayer,makeSquad,valueOf,wageFor,personName,townName};
})();
