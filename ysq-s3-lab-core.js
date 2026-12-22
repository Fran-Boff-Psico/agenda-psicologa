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

function parentBridge(){
 try {
  if(window.parent!==window&&typeof window.parent.requisitarAgendaYSQ==="function")
   return window.parent.requisitarAgendaYSQ;
 }catch(_){}
 return null;
}
// Apenas para recuperar links antigos que ainda estejam pendentes, nunca para autenticar.
function legacyKey(){
 try {
  const access=window.parent!==window?window.parent.ysqWorkspaceAccess:null;
  if(/^[a-f0-9]{64}$/.test(access||""))return access;
  const saved=localStorage.getItem(KEY);
  if(/^[a-f0-9]{64}$/.test(saved||""))return saved;
 }catch(_){}
 return null;
}
function say(id,s){$(id).textContent=s;}
async function api(action,data={},manager=false){
 if(manager){
  const request=parentBridge();
  if(!request)throw Error("Entre na Agenda para acessar as avaliações.");
  const legacy=action==="list"?legacyKey():null;
  return await request(action,{...data,...(legacy?{legacy_admin_key:legacy}:{})});
 }
 const r=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...data})});
 const v=await r.json().catch(()=>null);
 if(!r.ok){const e=Error(v?.error||"Erro ao conectar ao serviço");e.status=r.status;throw e;}
 if(!v||typeof v!=="object")throw Error("Resposta inválida do serviço de avaliações.");
 return v;
}
// Nomes do cadastro são consultados apenas quando a profissional usa o campo administrativo.
function initPatientPicker(){
 const input=$("nomeDemo"),picker=$("ysqPatientPicker"),list=$("ysqPatientOptions"),toggle=$("ysqPatientToggle"),edit=$("ysqEditPatientName");
 const status=$("ysqPatientStatus");
 if(!input||!picker||!list||!toggle||!edit||!status)return;
 let patients=[],fetchedAt=0,lastAttempt=0,pending=null,opened=false,active=-1,shown=[],selected="",filter="",error="";
 const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
 function choose(p){
  input.value=p.nome;selected=p.nome;edit.hidden=false;close();input.blur();
 }
 function close(){
  opened=false;list.hidden=true;input.setAttribute("aria-expanded","false");toggle.setAttribute("aria-expanded","false");
  input.removeAttribute("aria-activedescendant");active=-1;
 }
 function highlight(index){
  active=index;const options=list.querySelectorAll('[role="option"]');
  options.forEach((el,i)=>el.setAttribute("aria-selected",String(i===active)));
  const el=options[active];
  if(el){input.setAttribute("aria-activedescendant",el.id);el.scrollIntoView({block:"nearest"});}
  else input.removeAttribute("aria-activedescendant");
 }
 function render(){
  if(!opened)return;
  list.replaceChildren();active=-1;input.removeAttribute("aria-activedescendant");
  const query=normalize(filter);
  shown=patients.filter(p=>!query||normalize(p.nome).includes(query));
  if(!shown.length){
   const msg=document.createElement("p");msg.className="ysq-patient-empty";msg.setAttribute("role","status");
   msg.textContent=pending?"Carregando pacientes cadastrados...":error?error:filter?"Nenhum nome encontrado. Você pode digitar um nome diferente.":"Nenhum paciente cadastrado. Digite o nome.";
   list.append(msg);return;
  }
  shown.forEach((p,i)=>{
   const option=document.createElement("button");option.type="button";option.className="ysq-patient-option";option.id="ysqPatientOption"+i;
   option.setAttribute("role","option");option.setAttribute("aria-selected","false");option.tabIndex=-1;
   const name=document.createElement("span");name.textContent=p.nome;option.append(name);
   if(p.inativo){const tag=document.createElement("small");tag.textContent="Inativo";option.append(tag);}
   option.addEventListener("mousedown",e=>e.preventDefault());
   option.addEventListener("click",()=>choose(p));
   list.append(option);
  });
 }
 async function refresh(force=false){
  if(pending||(!force&&(Date.now()-fetchedAt<30000||Date.now()-lastAttempt<10000)))return;
  lastAttempt=Date.now();error="";status.hidden=true;status.textContent="";
  pending=(async()=>{
   // Dentro da agenda, utiliza diretamente o mesmo cadastro dos módulos existentes.
   if(window.parent!==window&&typeof window.parent?.obterPacientesAgendaYSQ==="function"){
    return await window.parent.obterPacientesAgendaYSQ();
   }
   return await api("patients",{},true);
  })();
  if(!patients.length)render();
  try{
   const r=await pending;
   patients=(Array.isArray(r.pacientes)?r.pacientes:[]).filter(p=>typeof p.nome==="string"&&p.nome.trim()).map(p=>({nome:p.nome.trim(),inativo:!!p.inativo}));
   patients.sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR",{sensitivity:"base"}));
   fetchedAt=Date.now();
  }catch(e){
   error="Não foi possível consultar o cadastro. Toque na seta para tentar novamente.";
   status.textContent=error;status.hidden=false;
  }
  finally{pending=null;render();}
 }
 function openPicker(query=""){
  filter=query;opened=true;list.hidden=false;input.setAttribute("aria-expanded","true");toggle.setAttribute("aria-expanded","true");
  render();void refresh();
 }
 input.addEventListener("focus",()=>{if(!opened)openPicker(input.value===selected?"":input.value);});
 input.addEventListener("click",()=>{if(!opened)openPicker(input.value===selected?"":input.value);});
 input.addEventListener("input",()=>{edit.hidden=!input.value.trim();openPicker(input.value);});
 toggle.onclick=()=>{if(opened&&!filter&&!error)close();else{openPicker("");if(error)void refresh(true);}};
 edit.onclick=()=>{close();input.focus();input.select();};
 input.addEventListener("keydown",e=>{
  if(e.key==="Escape"){close();return;}
  if(e.key==="Tab"){close();return;}
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){
   e.preventDefault();
   if(!opened)openPicker(input.value===selected?"":input.value);
   if(shown.length)highlight(e.key==="ArrowDown"?Math.min(active+1,shown.length-1):active<0?shown.length-1:Math.max(active-1,0));
  }else if(e.key==="Enter"&&opened&&active>=0){e.preventDefault();choose(shown[active]);}
 });
 document.addEventListener("pointerdown",e=>{
  if(!opened||picker.contains(e.target))return;
  const action=e.target.closest?.("#testarYSQ,#atualizarLab");
  if(action||window.matchMedia?.("(pointer:fine)").matches)close();
 });
 // Pré-carrega o cadastro na área administrativa. O questionário do paciente não chama esta rotina.
 void refresh();
}
const expandedIds=new Set();
let syncing=false,loading=false,driveError="";
function button(title,fn,cls="secondary"){
 const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=title;b.onclick=fn;return b;
}
function dateBR(date){
 if(!date)return "Sem data";
 const d=new Date(date);
 return Number.isNaN(d.getTime())?"Data indisponível":d.toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});
}
function statusDrive(){
 const status=$("driveStatusYSQ"),btn=$("conectarDriveYSQ")||{hidden:true};
 if(!status||!btn)return;
 const connected=window.YSQLabDrive?.authorized();
 btn.hidden=!!connected;
 const pending=records.filter(a=>a.status==="concluido"&&!a.drive_arquivado_em).length;
 if(syncing)status.textContent="Sincronização automática em andamento. "+pending+" avaliação(ões) pendente(s).";
 else if(driveError)status.textContent="Google Drive: "+driveError+" As avaliações permanecem salvas no sistema.";
 else status.textContent="";
 status.hidden=!status.textContent;
}

function urlAvaliacao(token){
 const link=new URL("ysq-s3.html",location.href);
 link.searchParams.set("token",token);
 return link.href;
}
async function copiarLinkYSQ(url){
 try{await navigator.clipboard.writeText(url);say("adminAviso","Link copiado.");}
 catch(e){prompt("Copie o link:",url);}
}
async function reemitirLinkYSQ(a){
 if(!confirm("Criar outro link para esta avaliação? O link anterior será invalidado, mas a avaliação e seu ID serão mantidos."))return;
 try{await api("renew",{id:a.id},true);expandedIds.add(a.id);await load();say("adminAviso","Novo link disponível para copiar.");}
 catch(e){say("adminAviso","Falha ao reemitir o link: "+e.message);}
}
async function compartilharPDFYSQ(a){
 let novaAba=null;
 try{
  const shareSupported=typeof navigator.share==="function"&&typeof navigator.canShare==="function";
  if(!shareSupported)novaAba=window.open("about:blank","_blank");
  const documentos=await files(a);
  const pdf=documentos.find(f=>f.mime==="application/pdf");
  if(!pdf)throw Error("PDF não disponível.");
  const arquivo=new File([pdf.blob],pdf.name,{type:"application/pdf"});
  if(shareSupported&&navigator.canShare({files:[arquivo]})){
   try{await navigator.share({title:"Correção — Questionário de Esquema YSQ-S3",files:[arquivo]});return;}
   catch(e){if(e.name==="AbortError")return;}
  }
  const url=URL.createObjectURL(pdf.blob);
  if(novaAba&&!novaAba.closed){novaAba.location.href=url;novaAba.focus();}
  else{
   const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener";
   document.body.append(a);a.click();a.remove();
  }
  setTimeout(()=>URL.revokeObjectURL(url),120000);
 }catch(e){if(novaAba&&!novaAba.closed)novaAba.close();say("adminAviso","Não foi possível compartilhar o PDF: "+e.message);}
}
const questoesResultado=r=>Array.isArray(r.itens)&&r.itens.length?r.itens.join("-"):"—";
const mediaResultado=r=>Number(r.media).toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1});
function tabelaResultados(a){
 const wrapper=document.createElement("div");wrapper.className="ysq-results-scroll";
 const table=document.createElement("table");table.className="ysq-results-table";table.setAttribute("aria-label","Correção dos 18 esquemas");
 const head=table.createTHead().insertRow();
 for(const title of ["Esquema","Soma","Média","Questão"]){const cell=document.createElement("th");cell.scope="col";cell.textContent=title;head.append(cell);}
 const body=table.createTBody();
 for(const r of a.resultados||[]){const row=body.insertRow();for(const value of [r.nome,r.soma,mediaResultado(r),questoesResultado(r)])row.insertCell().textContent=value;}
 wrapper.append(table);return wrapper;
}
function card(a){
 const el=document.createElement("article");el.className="assessment";el.dataset.assessmentId=a.id;
 const head=button("",()=>{const open=!expandedIds.has(a.id);if(open)expandedIds.add(a.id);else expandedIds.delete(a.id);head.setAttribute("aria-expanded",String(open));details.hidden=!open;},"ysq-record-head");
 head.setAttribute("aria-label","Expandir avaliação de "+(a.identificacao?.nome||a.paciente_nome));
 head.setAttribute("aria-expanded",String(expandedIds.has(a.id)));
 const title=document.createElement("span");title.className="ysq-record-title";
 const name=document.createElement("strong");name.textContent=a.identificacao?.nome||a.paciente_nome;
 const date=document.createElement("small");date.textContent=a.concluido_em?"Realizada: "+dateBR(a.concluido_em):"Criada: "+dateBR(a.criado_em);
 title.append(name,date);
 const arrow=document.createElement("span");arrow.className="ysq-record-chevron";arrow.textContent="⌄";arrow.setAttribute("aria-hidden","true");
 head.append(title,arrow);el.append(head);
 const details=document.createElement("div");details.className="ysq-record-detail";details.hidden=!expandedIds.has(a.id);
 const id=document.createElement("p");id.className="ysq-record-id";id.textContent="ID da avaliação: "+a.id;details.append(id);
 const status=document.createElement("p");status.className="muted";
 status.textContent=a.drive_delete_requested_at?"Exclusão solicitada · Aguardando o servidor":a.status==="concluido"?(a.drive_arquivado_em?"Concluída · Arquivada no Drive":"Concluída · Aguardando arquivamento automático"):"Avaliação pendente de resposta";details.append(status);
 if(a.status==="pendente"&&!a.drive_delete_requested_at){
  const pane=document.createElement("div");pane.className="ysq-pending-access";
  if(a.link_token){
   const link=urlAvaliacao(a.link_token);
   const anchor=document.createElement("a");anchor.href=link;anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.textContent=link;
   pane.append(anchor);
   pane.append(button("Copiar link",()=>copiarLinkYSQ(link),"secondary"));
   const exp=document.createElement("small");exp.className="muted";exp.textContent="Válido até "+dateBR(a.expira_em);pane.append(exp);
  }else{
   const msg=document.createElement("p");msg.className="muted";msg.textContent="Link anterior não recuperável ou expirado. Reemita sem perder esta avaliação.";
   pane.append(msg);
   pane.append(button("Reemitir link",()=>reemitirLinkYSQ(a),"secondary"));
  }
  details.append(pane);
 }
 if(a.status==="concluido"){
  details.append(tabelaResultados(a));
 }
 const actions=document.createElement("div");actions.className="ysq-record-actions";
 if(a.status==="concluido"){
  actions.append(button("Baixar correção PDF e respostas CSV",()=>download(a)));
  const compartilhar=button("Compartilhar PDF",()=>compartilharPDFYSQ(a),"secondary");
  compartilhar.title="Compartilhar ou abrir o PDF";
  compartilhar.textContent="↗ Compartilhar PDF";
  actions.append(compartilhar);
 }
 actions.append(button("Excluir avaliação",()=>deleteAssessment(a),"ysq-danger"));
 details.append(actions);el.append(details);
 return el;
}
function renderRecords(){
 const area=$("listaDemo");area.replaceChildren();
 if(!records.length){area.textContent="Nenhuma avaliação cadastrada.";return;}
 for(const a of records)area.append(card(a));
}
async function load(){
 if(loading)return;
 loading=true;
 try{
  const response=await api("list",{},true);
  if(!Array.isArray(response.aplicacoes))throw Error("O serviço não retornou a lista de avaliações.");
  records=response.aplicacoes;
  const aviso=$("adminAviso");
  if(aviso.textContent.startsWith("Não foi possível consultar as avaliações:"))aviso.textContent="";
  const lastLink=$("novoLink");
  const lastId=lastLink?.dataset.assessmentId;
  if(lastId&&!records.some(a=>a.id===lastId&&a.status==="pendente"&&!a.drive_delete_requested_at)){
   lastLink.replaceChildren();
   delete lastLink.dataset.assessmentId;
  }
  renderRecords();statusDrive();
 }catch(e){say("adminAviso","Não foi possível consultar as avaliações: "+e.message);}
 finally{loading=false;}
 if(window.YSQLabDrive?.authorized()&&!syncing)void syncPending();
}
async function syncPending(){
 if(syncing||!window.YSQLabDrive?.authorized())return;
 const pending=records.filter(a=>a.status==="concluido"&&!a.drive_arquivado_em);
 if(!pending.length){statusDrive();return;}
 syncing=true;driveError="";statusDrive();
 let done=0;const errors=[];
 try{
  for(const a of pending){
   try{
    await window.YSQLabDrive.save(a,await files(a));
    done++;
   }catch(e){errors.push((a.identificacao?.nome||a.paciente_nome)+": "+e.message);}
  }
  driveError=errors.length?errors.slice(0,2).join(" | "):"";
  const result=await api("list",{},true);records=result.aplicacoes||[];
  renderRecords();
  if(done)say("adminAviso",done+" avaliação(ões) enviada(s) automaticamente para a pasta do Google Drive.");
 }catch(e){driveError=e.message;}
 finally{syncing=false;statusDrive();}
}
async function connectDrive(){
 const btn=$("conectarDriveYSQ");btn.disabled=true;driveError="";
 try{
  await window.YSQLabDrive.authorize();
  say("adminAviso","Google Drive conectado. A sincronização das avaliações concluídas será automática nesta sessão.");
  await load();
 }catch(e){driveError=e.message;say("adminAviso","Erro de autorização: "+e.message);}
 finally{btn.disabled=false;statusDrive();}
}
async function deleteAssessment(a){
 if(syncing){alert("Aguarde o término da sincronização antes de excluir.");return;}
 const name=a.identificacao?.nome||a.paciente_nome;
 const msg="Tem certeza que deseja EXCLUIR DEFINITIVAMENTE a avaliação de "+name+"?\n\nID: "+a.id+
 "\n\nEsta ação removerá apenas esta avaliação, seu registro no sistema e a sua pasta individual no Google Drive, se existir. Outras avaliações do mesmo paciente serão mantidas.";
 if(!confirm(msg))return;
 let btn=$("listaDemo").querySelector('[data-assessment-id="'+a.id+'"] .ysq-danger');
 if(btn)btn.disabled=true;
 try{
  if(false){
   // A exclusão do registro só ocorre após conferir e excluir a pasta exclusiva no Drive.
   if(!window.YSQLabDrive.authorized())await window.YSQLabDrive.authorize();
   await window.YSQLabDrive.remove(a);
  }
  await api("delete",{id:a.id},true);
  expandedIds.delete(a.id);
  say("adminAviso","Exclusão solicitada. A avaliação será removida após o serviço confirmar a exclusão da pasta correspondente.");
  await load();
 }catch(e){say("adminAviso","Exclusão não concluída: "+e.message+". Nenhuma outra avaliação foi alterada.");if(btn)btn.disabled=false;}
}
async function create(){
 const name=$("nomeDemo").value.trim();if(name.length<2){say("adminAviso","Informe o nome do paciente.");return;}
 const btn=$("testarYSQ");btn.disabled=true;
 try{const result=await api("create",{paciente_nome:name},true);
 const link=new URL("ysq-s3.html",location.href);link.searchParams.set("token",result.token);
 const holder=$("novoLink");holder.replaceChildren();holder.dataset.assessmentId=result.id;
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
async function obterLogoPDFYSQ(){
 const result=await fetch(new URL("assets/logo Prontuário.png",location.href));
 if(!result.ok)throw Error("Logotipo padrão indisponível");
 const blob=await result.blob();
 return await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result));
  reader.onerror=()=>reject(new Error("Não foi possível ler o logotipo"));
  reader.readAsDataURL(blob);
 });
}
async function files(a){
 if(!Array.isArray(a.respostas)||!Array.isArray(a.resultados))throw Error("Sem respostas");
 const js=window.jspdf?.jsPDF;if(!js)throw Error("Gerador de PDF não carregado");
 const logo=await obterLogoPDFYSQ();
 const p=new js({unit:"mm",format:"a4",compress:true});
 const margin=18,right=192,usable=right-margin;
 const image=p.getImageProperties(logo),logoWidth=54,logoHeight=logoWidth*image.height/image.width;
 const headerBottom=Math.max(12+logoHeight,34);
 p.addImage(logo,"PNG",margin,12,logoWidth,logoHeight);
 p.setFont("helvetica","bold");p.setFontSize(23);p.setTextColor(55,106,101);p.text("Franciele Boff",right,25,{align:"right"});
 p.setFont("helvetica","normal");p.setFontSize(11);p.text("Psicóloga | CRP 07/42161",right,33,{align:"right"});
 p.setDrawColor(55,106,101);p.line(margin,headerBottom+3,right,headerBottom+3);
 let y=headerBottom+11;
 p.setFont("helvetica","bold");p.setFontSize(16);p.setTextColor(25,62,60);
 const titleLines=p.splitTextToSize("Questionário de Esquema YSQ-S3",usable);
 for(const line of titleLines){p.text(line,105,y,{align:"center"});y+=6.5;}
 p.setFontSize(13);p.setTextColor(55,106,101);p.text("CORREÇÃO DOS 18 ESQUEMAS",105,y,{align:"center"});y+=10;
 function ensureSpace(height){if(y+height>278){p.addPage();y=19;return true;}return false;}
 const add=s=>{p.setFont("helvetica","normal");p.setFontSize(10);p.setTextColor(23,32,51);for(const line of p.splitTextToSize(String(s),usable)){ensureSpace(5);p.text(line,margin,y);y+=5;}};
 const info=a.identificacao||{};
 add("ID da avaliação: "+a.id);
 add("Nome: "+(info.nome||a.paciente_nome));
 add("Idade: "+(info.idade||"Não informada")+" | Data: "+(info.data||new Date(a.concluido_em).toLocaleDateString("pt-BR")));
 add("Estado Civil: "+(info.estado_civil||"Não informado"));
 add("Grau de Instrução: "+(info.grau_instrucao||"Não informado"));
 add("Profissão: "+(info.profissao||"Não informada"));y+=3;
 const widths=[79,21,21,53];
 function tableRow(values,heading=false,index=0){
  p.setFont("helvetica",heading?"bold":"normal");p.setFontSize(heading?10:9);
  const lines=values.map((v,i)=>p.splitTextToSize(String(v),widths[i]-4));
  const height=Math.max(6.8,...lines.map(l=>l.length*3.7+3));
  if(ensureSpace(height)&&!heading){tableRow(["Esquema","Soma","Média","Questão"],true);p.setFont("helvetica","normal");p.setFontSize(9);}
  p.setFillColor(...(heading?[232,242,239]:index%2?[247,250,249]:[255,255,255]));
  p.setDrawColor(213,225,221);p.setLineWidth(.2);p.setTextColor(...(heading?[55,106,101]:[23,32,51]));
  let x=margin;
  widths.forEach((w,i)=>{p.rect(x,y,w,height,"FD");lines[i].forEach((line,j)=>p.text(line,i===0?x+2:x+w/2,y+3.8+j*3.7,{align:i===0?"left":"center"}));x+=w;});
  y+=height;
 }
 tableRow(["Esquema","Soma","Média","Questão"],true);
 a.resultados.forEach((r,i)=>tableRow([r.nome,r.soma,mediaResultado(r),questoesResultado(r)],false,i));
 y+=6;add("Resultados descritivos, não equivalem a diagnóstico.");
 const inf=a.identificacao||{};
 const identificacaoCSV=[["Campo","Informação"],["ID da avaliação",a.id],["Nome",inf.nome||a.paciente_nome],["Idade",inf.idade||""],["Data",inf.data||""],["Estado Civil",inf.estado_civil||""],["Grau de Instrução",inf.grau_instrucao||""],["Profissão",inf.profissao||""],[]];
 const csv=[...identificacaoCSV,["Questão","Afirmação","Resposta","Descrição da resposta"],...a.respostas.map((v,i)=>[i+1,Q[i],v,scale[v-1]]),[],["Esquema","Soma","Média","Questão"],...a.resultados.map(x=>[x.nome,x.soma,x.media,questoesResultado(x)])].map(row=>row.map(v=>{const t=String(v??"");const safe=/^[=+@\t\r]/.test(t)?("'"+t):t;return '"'+safe.replace(/"/g,'""')+'"';}).join(";")).join("\r\n");
 const stem="YSQ-S3_"+a.id;
 return [
  {name:stem+"_Correcao.pdf",blob:p.output("blob"),mime:"application/pdf"},
  {name:stem+"_Perguntas_Respostas_Correcao.csv",blob:new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}),mime:"text/csv"}
 ];
}
async function download(a){try{for(const file of await files(a)){const u=URL.createObjectURL(file.blob),link=document.createElement("a");link.href=u;link.download=file.name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}}catch(e){say("adminAviso",e.message);}}
window.YSQLabCore={api,load};
async function init(){
 if(!Array.isArray(Q)||Q.length!==90)throw Error("As 90 perguntas não carregaram");
 $("anterior").onclick=()=>{if(step>0){step--;question();}};
 $("avancar").onclick=next;$("iniciar").onclick=iniciarPerguntas;
 if(new URL(location.href).searchParams.has("token")){await open();return;}
 if(!parentBridge()){
  $("admin").classList.add("hidden");
  const erro=$("erroGlobal");erro.classList.remove("hidden");
  erro.textContent="Acesse a Agenda com seu login e senha para gerenciar as avaliações. ";
  const link=document.createElement("a");link.href=DOM;link.textContent="Entrar na Agenda";erro.append(link);return;
 }
 $("admin").classList.remove("hidden");initPatientPicker();$("testarYSQ").onclick=create;$("atualizarLab").onclick=load;await load();
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)void load();});
 setInterval(()=>{if(!document.hidden&&!loading)void load();},30000);
}
document.addEventListener("DOMContentLoaded",()=>init().catch(e=>{const el=$("erroGlobal");el.textContent=e.message;el.classList.remove("hidden");}));
})();