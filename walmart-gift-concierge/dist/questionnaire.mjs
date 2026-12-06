const byId=id=>document.getElementById(id);
const escape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const control=id=>byId("q-"+id);
let questions;
export const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
export async function initQuestions(){
  const res=await fetch("/questionnaire.json");if(!res.ok)throw Error("Questionnaire unavailable");
  questions=(await res.json()).questions;
}
function interestPicker(q,selected){
  const checkbox=(value,text)=>'<label><input type="checkbox" name="interest-path" value="'+escape(value)+'" '+(selected.includes(value)?"checked":"")+"> "+escape(text)+"</label>";
  const groups = Object.entries(q.options).map(([group, children]) =>
    '<details class="interest-group"><summary>' + escape(group) + '</summary><div>' +
    checkbox(group, "Any in this category") + children.map(child => checkbox(group + "/" + child, child)).join("") +
    '</div></details>'
  ).join("");
  return '<details class="interest-menu"><summary id="q-interests" aria-labelledby="interests-label interest-action">' +
    '<span id="interest-action">Choose interests</span></summary><div class="interest-panel">' +
    '<label class="custom-interest">Other interests<input id="q-custom" maxlength="150"></label>' +
    groups + '</div></details><span id="interest-summary" class="field-help"></span>';
}
export function renderQuestions(a={},today=localDay()){
  const groups=[[],[]];
  for(const [i,q] of questions.entries()){
    const id="q-"+q.id,v=a[q.id]??"",required=q.required?" required":"";
    const attr=' id="'+id+'"'+required;
    const caption=escape(q.question)+(q.required?"":' <span class="field-optional">(optional)</span>');
    let field;
    if(q.type==="single_select"){
      const opts=q.options.map(x=>'<option value="'+escape(x)+'" '+(String(v)===String(x)?"selected":"")+'>'+escape(x)+'</option>').join("");
      field='<select'+attr+'><option value="">Select…</option>'+opts+'</select>';
    }else if(q.type==="hierarchical_multi_select"){
      field=interestPicker(q,a.interests||[]);
    }else if(q.type==="date_or_flexible"){
      field='<input type="date" min="'+today+'" value="'+escape(v==="Flexible"?"":v)+'"'+attr+'><label class="inline-check"><input type="checkbox" id="q-flex" '+(v==="Flexible"?"checked":"")+'> Flexible date</label>';
    }else{
      const num=["number","integer"].includes(q.type);
      const limits=q.currency?' min="0.01" step="0.01"':num?' min="0" step="1"':q.pattern?' pattern="[0-9]{5}" maxlength="5" inputmode="numeric"':' maxlength="300"';
      field='<input type="'+(num?"number":"text")+'"'+attr+limits+' value="'+escape(v)+'">';
    }
    const label = q.id === "interests" ? '<span class="field-label" id="interests-label">' + caption + '</span>' :
      '<label class="field-label" for="' + id + '">' + caption + '</label>';
    groups[i<8?0:1].push('<div class="q-field" id="row-' + q.id + '">' + label + '<div class="field-control">' + field + '</div></div>');
  }
  groups.forEach((g,i)=>byId("q-group-"+i).innerHTML=g.join(""));
  control("custom").value=a.custom||"";
  syncQuestions();
}
export function syncQuestions(){
  const rule=questions.find(q=>q.id==="bundle_size").show_if;
  const bundle=control("gift_type").value===rule.gift_type;
  byId("row-bundle_size").hidden=!bundle;control("bundle_size").disabled=!bundle;
  control("delivery_deadline").disabled=control("flex").checked;
  byId("interest-summary").textContent=paths().join(" · ");
}
function paths(){return [...document.querySelectorAll('input[name="interest-path"]:checked')].map(el=>el.value)}
export function readAnswers(){
  const a={};
  for(const q of questions){
    a[q.id]=q.id==="interests"?paths():q.id==="delivery_deadline"&&control("flex").checked?"Flexible":control(q.id).value;
  }
  if(a.gift_type!=="Curated bundle")delete a.bundle_size;
  a.custom=control("custom").value.trim();
  return a;
}
export function validStep(step){
  for(const input of byId("q-group-"+(step-1)).querySelectorAll("input,select")){
    if(!input.disabled && !input.reportValidity())return false;
  }
  return true;
}
