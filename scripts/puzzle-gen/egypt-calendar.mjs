// Editorial coordinates are approximate city centres in decimal degrees.
// Used for broad compass directions only. Near-diagonal comparisons are omitted.
const places = [
  ["Alexandria",31.20,29.92],["Marsa Matruh",31.35,27.24],["Siwa",29.20,25.52],
  ["Rosetta",31.40,30.42],["Damietta",31.42,31.81],["Port Said",31.26,32.30],
  ["Ismailia",30.60,32.27],["Suez",29.97,32.55],["Arish",31.13,33.80],
  ["Tanta",30.79,31.00],["Mansoura",31.04,31.38],["Zagazig",30.59,31.50],
  ["Cairo",30.04,31.24],["Faiyum",29.31,30.84],["Beni Suef",29.07,31.10],
  ["Minya",28.09,30.75],["Asyut",27.18,31.18],["Sohag",26.56,31.69],
  ["Qena",26.16,32.72],["Luxor",25.69,32.64],["Esna",25.29,32.55],
  ["Edfu",24.98,32.88],["Aswan",24.09,32.90],["Abu Simbel",22.34,31.62],
  ["Kharga",25.44,30.56],["Hurghada",27.26,33.81],["Quseir",26.10,34.28],
  ["Marsa Alam",25.07,34.89],["Dahab",28.50,34.51],["Nuweiba",29.05,34.66],
];
const facts = [
  ["Which grain commonly joins lentils and pasta in koshari?","Rice","Rye","Millet","Barley"],
  ["At Abu Simbel, why were the temples moved in the 1960s?","To escape rising reservoir water","To follow a caravan road","To protect a coral reef","To make room for a lighthouse"],
  ["Which canal links Egypt’s Mediterranean coast with the Red Sea?","Suez Canal","Panama Canal","Corinth Canal","Grand Canal"],
  ["Which instrument did the Egyptian musician Mohamed El Qasabgi famously play?","Oud","Oboe","Tuba","Cello"],
  ["Which sea washes the Corniche in Alexandria?","Mediterranean Sea","Red Sea","Arabian Sea","Black Sea"],
  ["Which plant supplied strips for ancient Egyptian writing sheets?","Papyrus","Cotton","Flax","Wheat"],
  ["Which food is the main ingredient of ful medames?","Fava beans","Lentils","Chickpeas","Rice"],
  ["Which Egyptian city was the ancient city of Thebes?","Luxor","Suez","Tanta","Rosetta"],
  ["A felucca on the Nile traditionally relies on what for propulsion?","Wind","Steam","Diesel","A waterwheel"],
  ["Which Egyptian writer created the Cairo Trilogy?","Naguib Mahfouz","Taha Hussein","Yusuf Idris","Ahmed Shawqi"],
  ["Which reservoir lies upstream of the Aswan High Dam?","Lake Nasser","Lake Qarun","Lake Manzala","Lake Edku"],
  ["Which script appeared beside hieroglyphic and Greek writing on the Rosetta Stone?","Demotic","Cuneiform","Linear B","Cyrillic"],
  ["Which traditional Egyptian dish wraps rice in grape leaves?","Warak enab","Basbousa","Kahk","Ful medames"],
  ["Where would you find the Step Pyramid of Djoser?","Saqqara","Philae","Karnak","Kom Ombo"],
  ["What gives chilled Egyptian karkadeh its deep red colour?","Hibiscus","Saffron","Mint","Anise"],
  ["Which Egyptian peninsula lies in Asia?","Sinai","Balkan","Iberian","Yucatan"],
  ["Which Cairo market is known for its narrow lanes and metalwork shops?","Khan el-Khalili","Wadi El Rayan","Ras Mohammed","Deir el-Bahari"],
  ["What was a nilometer built to measure?","River level","Wind speed","Grain weight","Sundial time"],
  ["Which ancient Egyptian board game used a track of thirty squares?","Senet","Go","Chess","Pachisi"],
  ["Which material gives Egypt’s White Desert its pale rock sculptures?","Chalk","Basalt","Granite","Obsidian"],
  ["Which oasis is known for its Shali fortress?","Siwa","Kharga","Farafra","Dakhla"],
  ["What does the Arabic word bahr mean in the name Bahr el-Ahmar?","Sea","Mountain","Road","Island"],
  ["Which place in Egypt preserves fossils of ancient whales?","Wadi El Hitan","Abu Simbel","Abydos","Dendera"],
  ["Which cut of pasta is often layered with béchamel in an Egyptian casserole?","Penne","Orzo","Vermicelli","Lasagne sheets"],
  ["Which crop is picked from bolls in the Nile Delta?","Cotton","Dates","Rice","Sugar cane"],
  ["Which city stands at the northern entrance of the Suez Canal?","Port Said","Aswan","Hurghada","Ismailia"],
  ["Which ancient city was the site of the Pharos lighthouse?","Alexandria","Memphis","Thebes","Amarna"],
  ["What is an Egyptian tanoura performer best known for doing?","Spinning in a colourful skirt","Playing a reed flute","Balancing on a wire","Carving a shadow puppet"],
];
const compass = ["North","East","South","West"];
function quiz(question,answer,options,index,category,source) {
  const shift=index%4;
  const arranged=options.slice(shift).concat(options.slice(0,shift));
  return {question,answer,options:arranged,correctIndex:arranged.indexOf(answer),category,type:"multiple",difficulty:"medium",source};
}
function egyptQuestions() {
  const routes=[];
  // Interleave distances so consecutive questions visit different parts of the country.
  for(let gap=1;gap<places.length;gap++) for(let i=0;i<places.length;i++) {
    const [a,lat,lon]=places[i], [b,y,x]=places[(i+gap)%places.length];
    const dy=y-lat, dx=(x-lon)*Math.cos((lat+y)*Math.PI/360);
    if(Math.max(Math.abs(dx),Math.abs(dy))<1 || Math.max(Math.abs(dx),Math.abs(dy))<2*Math.min(Math.abs(dx),Math.abs(dy))) continue;
    const answer=Math.abs(dx)>Math.abs(dy)?(dx>0?"East":"West"):(dy>0?"North":"South");
    routes.push(quiz(`On a map of Egypt, which compass direction best describes the journey from ${a} to ${b}?`,answer,compass,routes.length,"Egyptian geography","Approximate city-centre coordinates"));
  }
  return routes;
}

const connections = [
  ["Cities on Egypt’s Mediterranean coast",["ALEXANDRIA","ROSETTA","DAMIETTA","PORT SAID"]],
  ["Ingredients in a bowl of koshari",["LENTILS","RICE","PASTA","CHICKPEAS"]],
  ["Oases of Egypt’s Western Desert",["SIWA","BAHARIYA","FARAFRA","KHARGA"]],
  ["Sites on Luxor’s west bank",["RAMESSEUM","MEDINET HABU","VALLEY OF THE KINGS","DEIR EL-BAHARI"]],
  ["Egyptian drinks",["KARKADEH","SAHLAB","TAMR HINDI","QAMAR EL DIN"]],
  ["Nile towns between Luxor and Aswan",["ESNA","EDFU","KOM OMBO","DARAW"]],
  ["At an Egyptian bakery",["BALADI BREAD","KAISER ROLLS","FETEER","BATAW"]],
  ["In a Cairo music shop",["OUD","QANUN","NEY","DARBUKA"]],
];
const themes = [
  ["Last orders at the ahwa","COFFEEHOUSE",["COFFEE","SUGAR","SPOON","TABLE","GLASS","CHAIR","STEAM","TRAY","KETTLE","MINT","CUPS"]],
  ["A felucca leaves Aswan","NILESAIL",["RUDDER","SAIL","WIND","ROPE","MAST","BANK","RIVER","ISLAND","DECK","BREEZE","SAND","CREW"]],
  ["Shopping for koshari","EGYPTIAN",["LENTILS","ONION","RICE","PASTA","GARLIC","TOMATO","VINEGAR","CHICKPEA","SAUCE","PEPPER"]],
  ["At a dig in Saqqara","EXCAVATE",["BRUSH","STONE","SHAFT","SHERD","TOMB","POTTERY","SAND","TROWEL","TOOLS","DUST","ROPE"]],
  ["Beneath the Red Sea","CORALREEF",["TURTLE","SHOAL","POLYP","FINS","MASK","DIVER","EELS","CLAMS","SHARK","RAYS","GILLS"]],
];
function strandBoard(index) {
  const [theme,spangram,bank]=themes[index%themes.length];
  const offset=Math.floor(index/themes.length)%bank.length;
  const pool=bank.slice(offset).concat(bank.slice(0,offset));
  function choose(i,left){
    if(!left)return [];
    if(left<0||i===pool.length)return null;
    const rest=choose(i+1,left-pool[i].length);
    return rest?[pool[i],...rest]:choose(i+1,left);
  }
  const words=choose(0,48-spangram.length);
  if(!words)throw Error("Incomplete board for "+theme);
  const path=Array.from({length:48},(_,n)=>{
    const row=Math.floor(n/8), col=n%8;
    return [index%2?5-row:row,(row+index)%2?7-col:col];
  });
  const grid=Array.from({length:6},()=>Array(8).fill(""));
  [...spangram,...words.join("")].forEach((ch,n)=>{const [r,c]=path[n];grid[r][c]=ch;});
  return {theme,spangram,words,grid,spangramPath:path.slice(0,spangram.length)};
}
const targets=[
  "Load the felucca in Aswan with exactly TARGET kilograms of cargo.",
  "Balance a fictional Cairo bookshop order worth TARGET EGP.",
  "Pack TARGET dates for a stall in Siwa.",
  "Plan a TARGET-minute rail itinerary through the Nile Valley.",
  "Sort TARGET pottery fragments at a dig in Upper Egypt.",
  "Allocate TARGET metres of cloth to an Alexandrian workshop.",
];
export function applyEgyptCalendar({trivia,numbers,connections:boards,strands}) {
  const routes=egyptQuestions();
  let route=0,fact=0;
  Object.keys(trivia).sort().forEach((date,i)=>{
    if(i%13===0 && fact<facts.length){
      const [question,answer,...others]=facts[fact++];
      trivia[date][0]=quiz(question,answer,[answer,...others],i,"Egyptian culture","Tasally Egypt editorial");
    } else {
      if(!routes[route])throw Error("Egypt geography bank exhausted");
      trivia[date][0]=routes[route++];
    }
    numbers[date].story=targets[i%targets.length].replace("TARGET",String(numbers[date].target));
    if(i%4===0){
      const groups=boards[date].groups;
      const avoided=new Set(groups.slice(1).flatMap(g=>g.words.map(w=>w.toUpperCase())));
      const start=Math.floor(i/4);
      for(let offset=0;offset<connections.length;offset++){
        const [category,words]=connections[(start+offset)%connections.length];
        if(words.every(w=>!avoided.has(w))){
          groups[0]={...groups[0],category,words};break;
        }
      }
    }
    if(i%5===0)strands[date]=strandBoard(Math.floor(i/5));
  });
}
