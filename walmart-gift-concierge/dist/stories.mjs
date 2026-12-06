// Shopping dates and lead times are demo assumptions; IDs, prices and links come from SQLite.
export const stories = {
  maya: {name:"Maya", day:"2026-12-05", label:"Birthday for her partner", answers:{
    relationship:"Partner", age:22, gender:"Male", occasion:"Birthday", interests:["Gaming/Accessories","Fashion & accessories/Streetwear","Fashion & accessories/Watches","Beauty & self-care/Fragrances"],
    preferences:"Loves gaming and streetwear.", budget:50, gift_type:"Either", delivery_zip:"94704",delivery_deadline:"2026-12-10"}},
  michael: {name:"Michael", day:"2026-12-15", label:"Christmas for his niece", answers:{
    relationship:"Niece/nephew", age:8, gender:"Female", occasion:"Christmas", interests:["Arts & crafts","Toys & imaginative play"],
    preferences:"Loves unicorn art, rainbows and imaginative play.",budget:200,gift_type:"Curated bundle",bundle_size:5,delivery_zip:"94704",delivery_deadline:"2026-12-24"}},
  david: {name:"David", day:"2027-05-02",label:"Mother’s Day for Mom", answers:{
    relationship:"Parent",recipient_name:"Mom",gender:"Female",occasion:"Mother's Day", interests:["Beauty & self-care/Skincare"],
    preferences:"Loves at-home spa days and bath gift sets.",budget:150,gift_type:"Individual gift",delivery_zip:"94704",delivery_deadline:"2027-05-08"}}
};
const catalogCategories={
  Gaming:["Gaming"],Technology:["Tech"],"Arts & crafts":["Art","Crafts"],
  "Cooking & baking":["Kitchen","Baking"],"Food & drinks":["Coffee","Food Gifts","Drinkware"],
  "Sports & fitness":["Fitness"],"Outdoors & adventure":["Outdoors"],
  "Home & decor":["Home"],"Movies & entertainment":["Movie Night"],"Books & stationery":["Books","Stationery"],
  "Games & puzzles":["Games"],"Beauty & self-care/Skincare":["Self Care"],"Beauty & self-care":["Self Care"],
  Travel:["Travel"],Gardening:["Gardening"],"Pets & animals":["Pets"],"Toys & imaginative play":["Kids"],
  "Food & drinks/Coffee":["Coffee"],"Books & stationery/Reading":["Books"]
};
const crafts = {
  "17395359616":["easel",4],"44491833":["terrarium",3],"14590550":["washable paints",1],
  "14403703502":["drawing pencils",2],"20687850717":["crochet kit",3],"15087559091":["crochet kit",1],
  "17728823939":["workbook",2],"20243965592":["water coloring books",3]
};
export function tokens(text){
  return new Set(String(text||"").toLowerCase().match(/[a-z0-9]+/g)||[]);
}
export function excluded(product, exclusions){
  const text=tokens(product.name+" "+(product.family||"")+" "+product.tags.join(" "));
  const skip=new Set(["no","avoid","please","the","and","any","items","gifts","not","already","has","owns","to","do","want","none","specified"]);
  return [...tokens(exclusions)].some(word=>!skip.has(word)&&(text.has(word)||text.has(word.replace(/s$/,""))));
}
export function snapshotProducts(rows,prefs,story){
  const byPath = new Map(prefs.paths.map(path => [path, catalogCategories[path] ||
    (path === "Beauty & self-care/Fragrances" ? [] : catalogCategories[path.split("/")[0]] || [])]));
  const categories = new Set([...byPath.values()].flat());
  const wanted=tokens(prefs.paths.join(" ")+" "+prefs.notes);
  const custom=tokens(prefs.custom);
  const result=[];
  for(const r of rows){
    const matchesCustom=[...custom].some(t=>tokens(r.name).has(t));
    if((prefs.paths.length||custom.size)&&!categories.has(r.category)&&!matchesCustom)continue;
    const craft=crafts[r.id];
    if(story===stories.michael && ["Kids","Art","Crafts"].includes(r.category)&&!craft)continue;
    if(r.id==="20243965592" && prefs.years!==null && (prefs.years<3||prefs.years>8))continue;
    const gaming=r.category==="Gaming";
    const family=craft?.[0]||(gaming?"gaming headset":r.category==="Self Care"?"spa set":r.category);
    const days=craft?.[1]||(gaming&&r.price_cents<2500?1:gaming?4:3);
    const arrival=new Date(prefs.shoppingDay+"T12:00:00Z");
    arrival.setUTCDate(arrival.getUTCDate()+days);
    const eta=arrival.toISOString().slice(0,10);
    if(story && (prefs.zip!=="94704" || (prefs.neededBy && eta>prefs.neededBy)))continue;
    const words=tokens(r.name+" "+(craft?"crafts art":r.category));
    const hits=[...wanted].filter(t=>words.has(t)).length;
    result.push({...r,id:String(r.id),shortName:r.name,price:r.price_cents/100,wasPrice:r.was_price_cents?r.was_price_cents/100:null,
      family:craft ? family : r.id, tags:prefs.interests.filter(tag => {
        const path = tag.slice(2);
        return byPath.get(path)?.includes(r.category) || (matchesCustom && path === prefs.custom);
      }),art:gaming?"speaker":craft?"blocks":"spa",color:"sky",delivery:story?"Modeled arrival "+eta+" · verify at Walmart":"Check delivery at Walmart",
      trendScore:null,deliveryScore:null,reason:"Catalog category: "+r.category+". Price recorded "+r.observedAt+".",
      catalogScore:8*hits+Math.log1p(r.reviews||0)+(r.rating||0),sourceUrl:r.sourceUrl});
  }
  return result;
}
