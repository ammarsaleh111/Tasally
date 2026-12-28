import lists from 'wordlist-english';
import {createRequire} from 'node:module';
const dictionary=new Set(createRequire(import.meta.url)('../../src/data/dictionary/common-english-words.json').map(w=>w.toUpperCase()));
const familiar=[...new Set([...lists['english/10'],...lists['english/20'],...lists['english/35']].map(w=>w.toUpperCase()))]
  .filter(w=>/^[A-Z]{4,}$/.test(w) && dictionary.has(w));
const clues={
  EAGLE:"Bird at the centre of Egypt’s flag", BREAD:"Baladi loaves, collectively",
  GRAIN:"Wheat stored in an ancient Egyptian granary", BRICK:"Sun-dried building block made from Nile mud",
  BASIN:"Depression holding water in the Faiyum", LOTUS:"Water flower seen on ancient Egyptian capitals",
  DELTA:"Fan of fertile land north of Cairo", CORAL:"Reef builder off Hurghada",
  LINEN:"Fabric woven from flax by ancient Egyptian weavers", LEMON:"Citrus wedge squeezed over ful",
  WATER:"What a nilometer measures the level of", OASIS:"Siwa is one in Egypt’s Western Desert",
  FLOOD:"Annual event that once spread silt across the Nile Valley", CAMEL:"One-humped traveller of the Western Desert",
  DATES:"Sweet fruit grown on Siwa’s palms", PAPER:"Modern writing material named for papyrus",
  PORTS:"Alexandria and Port Said, to a sailor", CANAL:"The Suez waterway is one",
  TRAIN:"Way to travel on rails from Cairo to Luxor", TOWER:"Cairo’s Gezira Island landmark is one",
  MUSIC:"What an oud player makes", TEMPO:"Pace set by a darbuka player", ONION:"Crisp topping for koshari",
  OLIVE:"Fruit pressed for oil in Siwa",
};
const spellings=[
  ["GRANITE","A","Think of the stone from Aswan’s ancient quarries."],
  ["MARKETS","A","Imagine the trading lanes of Khan el-Khalili."],
  ["HARVEST","A","Think of gathering a season’s crop in the Delta."],
  ["PIGMENT","I","An ancient tomb painter needed colour for the walls."],
  ["CARVING","A","Think of an artisan shaping a stone relief."],
  ["SEAPORT","A","Picture Alexandria’s harbour."],
  ["FARMING","A","Think of tending crops beside the Nile."],
  ["MUSICAL","A","Think of a performance with an oud and a qanun."],
];
// Vertical bars mark playable splits. Pick three distinct pairs for each board.
const workshops = [
  ["At a dig in Saqqara", "sand|stone lime|stone brush|work field|work pot|tery carv|ing tab|let tem|ple trow|el chis|el scar|ab his|tory"],
  ["Sailing a felucca at Aswan", "sail|boat row|boat boat|man sun|light mast|head river|bank life|belt har|bour an|chor rud|der deck|hand wind|ward"],
  ["A stall at a Cairo market", "pep|per gin|ger cum|in cinn|amon nut|meg gar|lic lem|ons on|ion lent|ils bas|ket wal|nut al|mond"],
  ["Along the coast at Alexandria", "sea|shore sea|side sand|bank sun|rise light|house sea|bird har|bour sea|weed tide|pool salt|water sea|shell break|water"],
  ["At a textile workshop in the Delta", "cot|ton lin|en weav|ing spin|ning pat|tern fab|ric thim|ble need|le shut|tle rib|bon stitch|ing emb|roidery"],
  ["Watching birds near Lake Qarun", "her|on eag|le king|fisher fla|mingo pel|ican fea|ther star|ling swal|low wagt|ail sand|piper osp|rey kest|rel"],
  ["In an Egyptian bakery", "flat|bread dough|nut tea|cake ses|ame sug|ar but|ter cin|namon wal|nut al|mond ov|en bak|ing pas|try"],
  ["A walk through a Siwa grove", "ol|ive gro|ve or|chard har|vest seed|ling palm|ate branch|es leaf|let sun|shine rain|fall roo|ted gar|den"],
];
function workshopBoard(index) {
  const [story,entries]=workshops[index%workshops.length];
  const pairs=entries.split(" ").map(entry=>entry.split("|")).filter(pair=>dictionary.has(pair.join("").toUpperCase()));
  const options=[];
  for(let a=0;a<pairs.length;a++)for(let b=a+1;b<pairs.length;b++)for(let c=b+1;c<pairs.length;c++){
    const words=[pairs[a],pairs[b],pairs[c]];
    if(new Set(words.flat()).size===6)options.push(words);
  }
  const week=Math.floor(index/workshops.length);
  if(week>=options.length)throw Error("Add more vocabulary for "+story);
  const words=options[(week+Math.floor(options.length/2))%options.length];
  return {story,fragments:[words[1][1],words[0][0],words[2][1],words[1][0],words[0][1],words[2][0]],
    targetScore:150,bonusWords:words.map(pair=>pair.join(""))};
}
const answers="CAMEL DELTA LOTUS REEDS WHEAT LINEN SANDS DUNES GRAIN CORAL CANAL BARGE SPICE CUMIN BREAD FLOOD BASIN PALMS DATES SHIPS OASIS ONION TRADE PAPER STONE OLIVE LEMON".split(" ");

export function applyEgyptWords({crossword,waffle,spelling,wordle,combinations}){
  const dates=Object.keys(wordle).sort();
  dates.forEach((date,i)=>{
    const cross=crossword[date];
    for(const axis of ['across','down']) for(const [n,word] of Object.entries(cross.solution[axis])){
      if(clues[word])cross[axis][n]=clues[word];
    }
    const grid=waffle[date].solution;
    const words=[0,2,4].flatMap(k=>[grid[k].join(''),grid.map(row=>row[k]).join('')]);
    const noun=words.find(w=>clues[w]);
    if(noun)waffle[date].egyptClue=clues[noun];
    combinations[date]=workshopBoard(i);
    if(i%8===3){
      const [anchor,center,story]=spellings[Math.floor(i/8)%spellings.length];
      const rack=new Set(anchor);
      const validWords=familiar.filter(w=>w.includes(center)&&[...w].every(ch=>rack.has(ch))).sort();
      const pangrams=validWords.filter(w=>new Set(w).size===7);
      if(!pangrams.includes(anchor))throw Error(anchor);
      spelling[date]={center,story,letters:[...rack].filter(c=>c!==center).sort(),validWords,pangrams};
    }
  });
  answers.forEach((answer,i)=>{
    const date=dates[i*13];
    if(!date || !dictionary.has(answer))return;
    const existing=dates.find(d=>wordle[d].answer===answer);
    if(existing)wordle[existing]={...wordle[date]};
    wordle[date]={answer};
  });
}
