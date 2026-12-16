(()=>{
const $=id=>document.getElementById(id),Q=window.YSQ_S3_QUESTOES;
const API="https://sasbkclofsnropssrafn.supabase.co/functions/v1/ysq-s3-lab";
const KEY="ysq_lab_manager_key_v1",DOM="https://fran-boff-psico.github.io/agenda-psicologa/";
const scale=["Completamente falso","Falso na maioria das vezes","Ligeiramente mais verdadeiro do que falso","Moderadamente verdadeiro","Verdadeiro a maioria das vezes","Descreve-me perfeitamente"];
let responses=Array(90).fill(null),step=0,token="",records=[];
let identificacaoYSQ=null;
function dataLocalISO(){const d=new Date(),pad=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function lerIdentificacao(){
 return {
  nome:$("ysqNome").value.trim(), idade:$("ysqIdade").value.trim(), data:$("ysqData").value,
  estado_civil:$("ysqEstadoCivil").value.trim(),grau_instrucao:$("ysqInstrucao").value.trim(),profissao:$("ysqProfissao").value.trim()
 };
}
function validarIdentificacao(info){
 if(info.nome.length<2)return "Informe o nome na identificação.";
 if(info.idade && (!Number.isInteger(Number(info.idade))||Number(info.idade)<1||Number(info.idade)>120))return "Informe uma idade válida.";
 return "";
}
function iniciarPerguntas(){
 const info=lerIdentificacao(),erro=validarIdentificacao(info);
 if(erro){say("ysqErroCapa",erro);return;}
 identificacaoYSQ=info;
 say("ysqErroCapa","");
 $("introducao").classList.add("hidden");$("perguntaArea").classList.remove("hidden");
 step=0;question();window.scrollTo({top:0,behavior:"smooth"});
}

function key(){let k=localStorage.getItem(KEY);if(!k||!/^[a-f0-9]{64}$/.test(k)){k=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");localStorage.setItem(KEY,k);}return k;}
function say(id,s){$(id).textContent=s;}
async function api(action,data={},manager=false){const r=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...data,...(manager?{admin_key:key()}:{})})});const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||"Erro ao conectar ao serviço");return v;}
function card(item){const x=document.createElement("div");x.className="assessment";const h=document.createElement("strong");h.textContent=item.paciente_nome;x.append(h);const p=document.createElement("p");p.className="muted";p.textContent=(item.status==="concluido"?"Concluída":"Pendente")+" · "+new Date(item.criado_em).toLocaleString("pt-BR");x.append(p);return x;}
function button(text,fn,cls="secondary"){const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=text;b.onclick=fn;return b;}
async function load(){
 const area=$("listaDemo");area.replaceChildren();
 try{records=(await api("list",{},true)).aplicacoes||[];
 if(!records.length){area.textContent="Nenhuma avaliação cadastrada.";return;}
 for(const a of records){const el=card(a);if(a.status==="concluido"){
  const row=document.createElement("div");row.className="row";
  row.append(button("Ver correção",()=>show(a)),button("Baixar relatórios",()=>download(a)));
  row.append(button("Arquivar no Google Drive",async()=>{try{say("adminAviso","Enviando documentos...");await window.YSQLabDrive.save(a,files(a));say("adminAviso","Arquivos enviados ao Drive.");await load();}catch(e){say("adminAviso",e.message);}},"outline"));
  el.append(row);
 }area.append(el);}
 }catch(e){say("adminAviso",e.message);}
}
async function syncAll(){
 const btn=$("sincronizarLab");btn.disabled=true;
 try{
  if(!records.length)await load();
  const pending=records.filter(a=>a.status==="concluido"&&!a.drive_arquivado_em);
  if(!pending.length){say("adminAviso","Não há avaliações concluídas pendentes de arquivamento.");return;}
  let saved=0,failed=0;
  for(const a of pending){
   say("adminAviso","Arquivando "+(saved+failed+1)+" de "+pending.length+" avaliações...");
   try{await window.YSQLabDrive.save(a,files(a));saved++;}
   catch(e){console.warn("Falha no arquivamento YSQ",e);failed++;}
  }
  await load();
  say("adminAviso",saved+" avaliações arquivadas. "+(failed?failed+" pendentes: confirme a conta Google e tente novamente.":""));
 }catch(e){say("adminAviso","Não foi possível arquivar: "+e.message);}
 finally{btn.disabled=false;}
}
async function create(){
 const name=$("nomeDemo").value.trim();if(name.length<2){say("adminAviso","Informe o nome do paciente.");return;}
 const btn=$("testarYSQ");btn.disabled=true;
 try{const result=await api("create",{paciente_nome:name},true);
 const link=new URL("ysq-s3.html",location.href);link.searchParams.set("token",result.token);
 const holder=$("novoLink");holder.replaceChildren();
 const p=document.createElement("p");p.textContent="Link individual criado para "+name+":";holder.append(p);
 const a=document.createElement("a");a.href=link.href;a.textContent=link.href;a.target="_blank";a.rel="noopener noreferrer";holder.append(a);
 holder.append(button("Copiar link",()=>navigator.clipboard.writeText(link.href).then(()=>say("adminAviso","Link copiado")).catch(()=>prompt("Copie o link:",link.href))));
 await load();
 }catch(e){say("adminAviso",e.message);}finally{btn.disabled=false;}
}
function question(){
 say("contador","Pergunta "+(step+1)+" de 90");say("porcentagem",Math.round((step+1)/90*100)+"%");
 $("barra").style.width=((step+1)/90*100)+"%";say("enunciado",Q[step]);say("erroResposta","");
 const area=$("alternativas");area.replaceChildren();
 scale.forEach((name,i)=>{const value=i+1,label=document.createElement("label"),inp=document.createElement("input"),span=document.createElement("span");
 label.className="answer";inp.type="radio";inp.name="answer";inp.value=value;inp.checked=responses[step]===value;inp.onchange=()=>{responses[step]=value;say("erroResposta","");};span.textContent=value+" — "+name;label.append(inp,span);area.append(label);});
 $("anterior").disabled=step===0;say("avancar",step===89?"Concluir e enviar":"Próxima pergunta");
}
async function next(){
 if(!Number.isInteger(responses[step])){say("erroResposta","Selecione uma resposta obrigatória.");return;}
 if(step<89){step++;question();window.scrollTo(0,0);return;}
 if(responses.some(n=>!Number.isInteger(n))){say("erroResposta","Preencha as 90 perguntas.");return;}
 if(!confirm("Enviar as 90 respostas e concluir?"))return;
 $("avancar").disabled=true;
 try{await api("submit",{token,answers:responses,identificacao:identificacaoYSQ});$("perguntaArea").classList.add("hidden");$("conclusao").classList.remove("hidden");say("erroResposta","");responses=Array(90).fill(null);}
 catch(e){say("erroResposta",e.message);}
 finally{$("avancar").disabled=false;}
}
async function open(){
 token=new URL(location.href).searchParams.get("token")||"";
 if(!/^[a-f0-9]{64}$/.test(token))throw Error("Link inválido");
 const d=await api("open",{token});if(d.status!=="pendente")throw Error("Esta avaliação já foi concluída");
 $("admin").classList.add("hidden");$("paciente").classList.remove("hidden");
 $("ysqNome").value=d.paciente;$("ysqData").value=dataLocalISO();
}
function show(a){
 $("resultadosYSQ")?.remove();
 const panel=document.createElement("div");panel.className="card";panel.id="resultadosYSQ";
 const title=document.createElement("h2");title.textContent="Correção: "+a.paciente_nome;panel.append(title);
 for(const x of a.resultados||[]){const p=document.createElement("p");p.textContent=x.nome+" — Média: "+Number(x.media).toLocaleString("pt-BR",{minimumFractionDigits:1});panel.append(p);}
 $("listaDemo").before(panel);panel.scrollIntoView({behavior:"smooth",block:"start"});
}
function files(a){
 if(!Array.isArray(a.respostas)||!Array.isArray(a.resultados))throw Error("Sem respostas");
 const js=window.jspdf?.jsPDF;if(!js)throw Error("Gerador de PDF não carregado");
 function pdf(title){const p=new js({unit:"mm",format:"a4"});let y=20;
 const add=s=>{p.setFont("helvetica","normal");p.setFontSize(10);for(const line of p.splitTextToSize(String(s),175)){if(y>274){p.addPage();y=20;}p.text(line,18,y);y+=6;}};
 add("Franciele Boff de Lima | Psicóloga CRP 07/42161");add(title);
 const inf=a.identificacao||{};
 add("Nome: "+(inf.nome||a.paciente_nome));
 add("Idade: "+(inf.idade||"Não informada")+" | Data: "+(inf.data||new Date(a.concluido_em).toLocaleDateString("pt-BR")));
 add("Estado Civil: "+(inf.estado_civil||"Não informado"));
 add("Grau de Instrução: "+(inf.grau_instrucao||"Não informado"));
 add("Profissão: "+(inf.profissao||"Não informada"));y+=7;return {p,add};}
 const answer=pdf("YSQ-S3 - Respostas completas");a.respostas.forEach((v,i)=>answer.add((i+1)+". "+Q[i]+"\nResposta "+v+" — "+scale[v-1]));
 const result=pdf("YSQ-S3 - Correção dos 18 esquemas");a.resultados.forEach(x=>result.add(x.nome+": Soma "+x.soma+" | Média "+x.media+" | Itens "+x.itens.join(",")));
 result.add("Resultados descritivos, não equivalem a diagnóstico.");
 const inf=a.identificacao||{};
 const identificacaoCSV=[["Campo","Informação"],["Nome",inf.nome||a.paciente_nome],["Idade",inf.idade||""],["Data",inf.data||""],["Estado Civil",inf.estado_civil||""],["Grau de Instrução",inf.grau_instrucao||""],["Profissão",inf.profissao||""],[]];
 const csv=[...identificacaoCSV,["Questão","Afirmação","Resposta"],...a.respostas.map((v,i)=>[i+1,Q[i],v]),[],["Esquema","Itens","Soma","Média"],...a.resultados.map(x=>[x.nome,x.itens.join("-"),x.soma,x.media])].map(row=>row.map(v=>{const t=String(v??"");const safe=/^[=+@\t\r]/.test(t)?("'"+t):t;return '"'+safe.replace(/"/g,'""')+'"';}).join(";")).join("\r\n");
 const stem="YSQ-S3_"+a.id.slice(0,8);
 return [{name:stem+"_Respostas.pdf",blob:answer.p.output("blob"),mime:"application/pdf"},
 {name:stem+"_Correcao.pdf",blob:result.p.output("blob"),mime:"application/pdf"},
 {name:stem+"_Respostas.csv",blob:new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}),mime:"text/csv"}];
}
function download(a){try{for(const file of files(a)){const u=URL.createObjectURL(file.blob),link=document.createElement("a");link.href=u;link.download=file.name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}}catch(e){say("adminAviso",e.message);}}
window.YSQLabCore={api,load};
async function init(){
 if(!Array.isArray(Q)||Q.length!==90)throw Error("As 90 perguntas não carregaram");
 $("anterior").onclick=()=>{if(step>0){step--;question();}};
 $("avancar").onclick=next;$("iniciar").onclick=iniciarPerguntas;
 if(new URL(location.href).searchParams.has("token")){await open();return;}
 $("admin").classList.remove("hidden");$("testarYSQ").onclick=create;$("atualizarLab").onclick=load;$("sincronizarLab").onclick=syncAll;await load();
}
document.addEventListener("DOMContentLoaded",()=>init().catch(e=>{const el=$("erroGlobal");el.textContent=e.message;el.classList.remove("hidden");}));
})();