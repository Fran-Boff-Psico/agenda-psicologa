(()=>{
'use strict';
const BASE="https://sasbkclofsnropssrafn.supabase.co/functions/v1/ysq-s3";
const GOOGLE_CLIENT_ID="849028585438-5ormphqm573bo36bijq1er8inoaurvkf.apps.googleusercontent.com";
const PASTA_RAIZ="1tJjv33gpdhHoZ-ML4WK1Wa4HPW8AMoGu";

const ESCALA=[
"Completamente falso","Falso na maioria das vezes","Ligeiramente mais verdadeiro do que falso",
"Moderadamente verdadeiro","Verdadeiro a maioria das vezes","Descreve-me perfeitamente"];
const $=id=>document.getElementById(id);
const text=(id,value)=>{$(id).textContent=value;};
let tokenGoogle="",tokenExpira=0, tokenPaciente="", respostas=Array(90).fill(null), atual=0, modoTesteYSQ=false;
let avaliacoes=[],pacientes=[];
const questoes=window.YSQ_S3_QUESTOES;
const escaparCSV=v=>'"'+String(v??"").replace(/"/g,'""')+'"';
const nomeSeguro=s=>String(s||"Paciente").normalize("NFC").replace(/[\\/:*?"<>|]/g,"-").trim().slice(0,100);
const dataBR=s=>s?new Date(s).toLocaleString("pt-BR"):"";
const alerta=(s)=>{$("erroGlobal").classList.remove("hidden");text("erroGlobal",s)};
async function api(action,body={},staff=false){
 const headers={"Content-Type":"application/json"};
 if(staff){if(!tokenGoogle)throw Error("Conecte uma conta Google autorizada.");headers.Authorization="Bearer "+tokenGoogle;}
 const resp=await fetch(BASE,{method:"POST",headers,body:JSON.stringify({action,...body}),cache:"no-store"});
 const data=await resp.json().catch(()=>({}));
 if(!resp.ok)throw Error(data.error||"Não foi possível completar a solicitação");
 return data;
}
async function autorizarGoogle(){
 if(!window.google?.accounts?.oauth2)throw Error("Google ainda está carregando. Atualize a página.");
 return new Promise((resolve,reject)=>{
  const client=google.accounts.oauth2.initTokenClient({
   client_id:GOOGLE_CLIENT_ID,
   scope:"https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.email",
   callback:async r=>{
    if(r.error||!r.access_token)return reject(Error("A conexão Google não foi concluída."));
    try{
     const u=await fetch("https://www.googleapis.com/oauth2/v3/userinfo",{headers:{Authorization:"Bearer "+r.access_token}}).then(x=>x.json());
     if(!u.email_verified)throw Error("A conta Google precisa ter email verificado.");
     tokenGoogle=r.access_token;tokenExpira=Date.now()+Math.max(60,Number(r.expires_in||3600)-60)*1000;
     resolve(tokenGoogle);
    }catch(e){reject(e);}
   }
  });
  client.requestAccessToken({prompt:"consent"});
 });
}
function montarOpcao(nome,valor){const opt=document.createElement("option");opt.textContent=nome;opt.value=valor;return opt;}
async function conectar(){
 const btn=$("loginGoogle");btn.disabled=true;text("loginStatus","Conectando à conta Google...");
 try{
  await autorizarGoogle();
  const lista=await api("patients",{},true);
  pacientes=lista.pacientes||[];
  const select=$("pacienteSelect");select.replaceChildren(montarOpcao("Selecione um paciente",""));
  for(const p of pacientes)select.append(montarOpcao(p.nome,p.id));
  $("adminPainel").classList.remove("hidden");
  text("loginStatus","Conta conectada. O acesso requer permissão de edição na pasta privada do questionário.");
  await carregar();
  await sincronizarPendentes();
 }catch(e){text("loginStatus",e.message);}finally{btn.disabled=false;}
}
async function carregar(){
 try{
  const data=await api("list",{},true);avaliacoes=data.aplicacoes||[];
  const lista=$("listaAplicacoes");lista.replaceChildren();
  if(!avaliacoes.length){lista.textContent="Ainda não existem aplicações.";return;}
  for(const a of avaliacoes){
   const item=document.createElement("div");item.className="assessment";
   const title=document.createElement("strong");title.textContent=a.paciente_nome;item.append(title);
   const info=document.createElement("p");info.className="muted";
   info.textContent=(a.status==="concluido"?"Concluído":"Pendente")+" · "+dataBR(a.criado_em)+(a.drive_arquivado_em?" · Arquivado no Drive":"");item.append(info);
   if(a.status==="concluido"){
    const row=document.createElement("div");row.className="row";
    const btnVer=document.createElement("button");btnVer.type="button";btnVer.className="secondary";btnVer.textContent="Ver pontuações";
    btnVer.addEventListener("click",()=>mostrarResultado(a));row.append(btnVer);
    const btnArquivar=document.createElement("button");btnArquivar.type="button";
    btnArquivar.textContent=a.drive_arquivado_em?"Atualizar arquivos do Drive":"Arquivar no Google Drive";
    btnArquivar.addEventListener("click",async()=>{
     btnArquivar.disabled=true;text("adminAviso","Preparando documentos de "+a.paciente_nome+"...");
     try{await arquivar(a);text("adminAviso","Documentos arquivados na pasta de "+a.paciente_nome+".");await carregar();}
     catch(e){text("adminAviso","Erro no arquivamento: "+e.message);}
     finally{btnArquivar.disabled=false;}
    });row.append(btnArquivar);item.append(row);
   }
   lista.append(item);
  }
 }catch(e){text("adminAviso",e.message);}
}
async function sincronizarPendentes(){
 const pendentes=avaliacoes.filter(a=>a.status==="concluido"&&!a.drive_arquivado_em).slice(0,10);
 if(!pendentes.length)return;
 text("adminAviso","Arquivando "+pendentes.length+" avaliação(ões) concluída(s) no Google Drive...");
 let ok=0,erros=0;
 for(const a of pendentes){
  try{await arquivar(a);ok++;}
  catch(e){console.warn("YSQ Drive",e);erros++;}
 }
 text("adminAviso",ok+" avaliação(ões) arquivada(s). "+(erros?erros+" pendente(s) para tentar novamente.":""));
 if(ok)await carregar();
}
function mostrarResultado(a){
 const box=$("listaDemo")||$("listaAplicacoes");let atualBox=$("resultadosYSQ");
 if(atualBox)atualBox.remove();
 atualBox=document.createElement("div");atualBox.id="resultadosYSQ";atualBox.className="card";
 const h=document.createElement("h2");h.textContent="Médias — "+a.paciente_nome;atualBox.append(h);
 const p=document.createElement("p");p.className="muted";p.textContent="As médias são descritivas, não diagnósticas. Avaliação profissional necessária.";atualBox.append(p);
 const lista=document.createElement("ul");lista.className="result-list";
 for(const r of a.resultados||[]){const item=document.createElement("li");const nome=document.createElement("span");nome.textContent=r.nome;const valor=document.createElement("strong");valor.textContent=Number(r.media).toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1});item.append(nome,valor);lista.append(item);}
 atualBox.append(lista);box.before(atualBox);atualBox.scrollIntoView({behavior:"smooth",block:"start"});
}
async function gerarLink(){
 const paciente=$("pacienteSelect").value;if(!paciente){text("novoLink","Selecione um paciente.");return;}
 $("criarLink").disabled=true;
 try{
  const result=await api("create",{paciente_id:Number(paciente)},true);
  const link=new URL("ysq-s3.html",location.href);link.searchParams.set("token",result.token);
  const p=$("novoLink");p.replaceChildren();
  const a=document.createElement("a");a.href=link.href;a.textContent=link.href;a.target="_blank";a.rel="noreferrer";p.append(a);
  const copiar=document.createElement("button");copiar.className="secondary";copiar.style.marginLeft="8px";copiar.textContent="Copiar link";
  copiar.addEventListener("click",()=>navigator.clipboard.writeText(link.href).then(()=>{copiar.textContent="Copiado!"}).catch(()=>prompt("Copie o link:",link.href)));
  p.append(copiar);
  await carregar();
 }catch(e){text("novoLink",e.message);}finally{$("criarLink").disabled=false;}
}
async function abrirPaciente(){
 const u=new URL(location.href);tokenPaciente=u.searchParams.get("token")||"";
 if(!/^[a-f0-9]{64}$/.test(tokenPaciente)){alerta("Link inválido. Solicite um novo acesso à psicóloga.");return;}
 try{
  const d=await api("open",{token:tokenPaciente});
  if(d.status!=="pendente"){alerta("Esta avaliação já foi concluída.");return;}
  text("nomePaciente","Paciente: "+d.paciente);$("paciente").classList.remove("hidden");
 }catch(e){alerta(e.message);}
}
function pergunta(){
 const num=atual+1;
 text("contador","Questão "+num+" de 90");text("porcentagem",Math.round(num/90*100)+"%");
 $("barra").style.width=(num/90*100)+"%";
 text("enunciado",questoes[atual]);text("erroResposta","");
 const div=$("alternativas");div.replaceChildren();
 ESCALA.forEach((desc,index)=>{
  const val=index+1;const label=document.createElement("label");label.className="answer";
  const input=document.createElement("input");input.type="radio";input.name="respostaYSQ";input.value=String(val);input.checked=respostas[atual]===val;
  input.addEventListener("change",()=>{respostas[atual]=val;text("erroResposta","");});
  const span=document.createElement("span");span.textContent=val+" — "+desc;label.append(input,span);div.append(label);
 });
 $("anterior").disabled=atual===0;
 text("avancar",atual===89?"Concluir avaliação":"Próxima pergunta");
}
async function avancar(){
 if(!Number.isInteger(respostas[atual])){text("erroResposta","Selecione uma resposta para avançar.");return;}
 if(atual<89){atual++;pergunta();window.scrollTo({top:0,behavior:"smooth"});return;}
 if(respostas.some(n=>!Number.isInteger(n))){text("erroResposta","Existem respostas pendentes.");return;}
 if(modoTesteYSQ){try{concluirDemo();text("erroResposta","");}catch(e){text("erroResposta",e.message);}return;}
 if(!confirm("Deseja concluir e enviar suas 90 respostas à psicóloga?"))return;
 $("avancar").disabled=true;text("erroResposta","Enviando respostas...");
 try{
  await api("submit",{token:tokenPaciente,answers:respostas});
  respostas=Array(90).fill(null);tokenPaciente="";
  $("perguntaArea").classList.add("hidden");$("conclusao").classList.remove("hidden");text("erroResposta","");
 }catch(e){text("erroResposta",e.message);}finally{$("avancar").disabled=false;}
}
function pdfBase(nome,titulo,data){
 const jsPDF=window.jspdf?.jsPDF;if(!jsPDF)throw Error("Biblioteca de PDF não carregada");
 const pdf=new jsPDF({format:"a4",unit:"mm",compress:true});
 const margin=18,max=174;let y=18,page=1;
 const write=(s,{bold=false,size=10,gap=5}={})=>{
  pdf.setFont("helvetica",bold?"bold":"normal");pdf.setFontSize(size);
  const lines=pdf.splitTextToSize(String(s),max);
  for(const line of lines){if(y>272){pdf.addPage();y=20;page++;}pdf.text(line,margin,y);y+=gap;}
 };
 write("Franciele Boff de Lima | Psicóloga - CRP 07/42161",{size:10,bold:true,gap:6});
 write(titulo,{bold:true,size:15,gap:8});write("Paciente: "+nome,{bold:true});write("Aplicação: "+data);
 write("Questionário de Esquema YSQ-S3. Resultados descritivos para interpretação profissional.",{gap:6});
 y+=5;
 return {pdf,write};
}
function gerarArquivos(a){
 if(!Array.isArray(a.respostas)||a.respostas.length!==90||!Array.isArray(a.resultados))throw Error("Respostas incompletas.");
 const stamp=(a.concluido_em||a.criado_em||"").slice(0,10),id=a.id.slice(0,8);
 const filePrefix="YSQ-S3_"+stamp+"_"+id;
 const base=pdfBase(a.paciente_nome,"Respostas completas — Questionário de Esquema YSQ-S3",dataBR(a.concluido_em));
 a.respostas.forEach((v,i)=>base.write((i+1)+". "+questoes[i]+"\nResposta: "+v+" — "+ESCALA[v-1],{gap:5}));
 const result=pdfBase(a.paciente_nome,"Correção e resultados — Questionário de Esquema YSQ-S3",dataBR(a.concluido_em));
 for(const r of a.resultados)result.write(r.nome+": média "+Number(r.media).toFixed(1).replace(".",",")+" | soma "+r.soma+" | itens "+r.itens.join(", "),{gap:6});
 result.write("A pontuação isolada não constitui diagnóstico. Avaliação reservada à psicóloga.");
 const rows=[["Questão","Afirmação","Resposta","Descrição"]];
 a.respostas.forEach((v,i)=>rows.push([i+1,questoes[i],v,ESCALA[v-1]]));
 rows.push([]);rows.push(["Esquema","Itens","Soma","Média"]);
 for(const r of a.resultados)rows.push([r.nome,r.itens.join(" / "),r.soma,r.media]);
 const csv="\uFEFF"+rows.map(row=>row.map(escaparCSV).join(";")).join("\r\n");
 return [
  {name:filePrefix+"_Respostas.pdf",blob:base.pdf.output("blob"),mime:"application/pdf"},
  {name:filePrefix+"_Correcao.pdf",blob:result.pdf.output("blob"),mime:"application/pdf"},
  {name:filePrefix+"_Dados.csv",blob:new Blob([csv],{type:"text/csv;charset=utf-8"}),mime:"text/csv"}
 ];
}
async function drive(path,opt={}){
 if(!tokenGoogle||Date.now()>tokenExpira)throw Error("A sessão Google expirou. Conecte novamente.");
 const headers=new Headers(opt.headers||{});headers.set("Authorization","Bearer "+tokenGoogle);
 const r=await fetch("https://www.googleapis.com"+path,{...opt,headers});
 if(!r.ok){let msg=await r.text();throw Error("Google Drive: "+r.status+" "+msg.slice(0,150));}
 if(r.status===204)return {};return r.json();
}
async function procurarFilho(parent,name,mime){
 const filtro="'"+parent+"' in parents and name = '"+name.replace(/'/g,"\\'")+"' and trashed = false";
 const url="/drive/v3/files?q="+encodeURIComponent(filtro)+"&fields="+encodeURIComponent("files(id,name,mimeType),nextPageToken")+"&page_size=1000";
 const r=await drive(url);return (r.files||[]).find(f=>f.name===name&&(!mime||f.mimeType===mime));
}
async function criarPasta(parent,name){
 let folder=await procurarFilho(parent,name,"application/vnd.google-apps.folder");
 if(folder)return folder.id;
 folder=await drive("/drive/v3/files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,mimeType:"application/vnd.google-apps.folder",parents:[parent]})});
 return folder.id;
}
async function salvarArquivo(folder,file){
 let existing=await procurarFilho(folder,file.name);
 let id=existing?.id;
 if(!id){
  const meta=await drive("/drive/v3/files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:file.name,mimeType:file.mime,parents:[folder]})});
  id=meta.id;
 }
 const r=await fetch("https://www.googleapis.com/upload/drive/v3/files/"+encodeURIComponent(id)+"?uploadType=media&fields=id,size",{method:"PATCH",headers:{Authorization:"Bearer "+tokenGoogle,"Content-Type":file.mime},body:file.blob});
 if(!r.ok)throw Error("Erro ao salvar "+file.name+" (HTTP "+r.status+").");
 return id;
}
async function arquivar(a){
 if(!a.respostas||!a.resultados)throw Error("Esta aplicação ainda não está concluída.");
 const pasta=await criarPasta(PASTA_RAIZ,nomeSeguro(a.paciente_nome)+" - "+a.paciente_id);
 const arquivos=gerarArquivos(a);
 for(const arquivo of arquivos)await salvarArquivo(pasta,arquivo);
 await api("archive",{id:a.id,folder_id:pasta},true);
 return pasta;
}
const CHAVE_DEMO="ysq_s3_avaliacoes_teste_v1";
const nomesEsquemas=[
"Privação Emocional","Abandono","Desconfiança/Abuso","Isolamento Social/Alienação","Defectividade/Vergonha","Fracasso","Dependência/Incompetência","Vulnerabilidade","Emaranhamento","Subjugação","Autossacrifício","Inibição Emocional","Padrões Inflexíveis","Grandiosidade/Arrogo","Autocontrole e Autodisciplina Insuficientes","Busca de Aprovação","Negativismo","Postura Punitiva"];
let nomeTeste="Paciente Teste 01";
function dadosDemo(){
 try{const d=JSON.parse(localStorage.getItem(CHAVE_DEMO)||"[]");return Array.isArray(d)?d:[];}catch{return [];}
}
function gravarDemo(lista){
 try{localStorage.setItem(CHAVE_DEMO,JSON.stringify(lista));}
 catch(e){throw Error("Não foi possível salvar os testes neste navegador.");}
}
function pontuarDemo(values){
 return nomesEsquemas.map((nome,j)=>{
  const itens=[1,19,37,55,73].map(x=>x+j);
  const soma=itens.reduce((sum,n)=>sum+values[n-1],0);
  return {nome,itens,soma,media:soma/5};
 });
}
function criarRegistroTeste(){
 const d=new Date().toISOString(),id=crypto.randomUUID();
 return {id,paciente_id:0,paciente_nome:nomeTeste,criado_em:d,concluido_em:d,
  status:"concluido",respostas:respostas.slice(),resultados:pontuarDemo(respostas),tipo:"teste"};
}
function renderizarDemo(){
 const box=$("listaDemo");if(!box)return;
 box.replaceChildren();
 const lista=dadosDemo();
 if(!lista.length){const p=document.createElement("p");p.className="muted";p.textContent="Nenhuma avaliação de teste concluída ainda.";box.append(p);return;}
 for(const a of lista){
  const item=document.createElement("div");item.className="assessment";
  const h=document.createElement("strong");h.textContent=a.paciente_nome;item.append(h);
  const p=document.createElement("p");p.className="muted";p.textContent="Concluída em "+dataBR(a.concluido_em)+" · 90 respostas · 18 esquemas";item.append(p);
  const actions=document.createElement("div");actions.className="row";
  const results=document.createElement("button");results.className="secondary";results.textContent="Ver correção";results.onclick=()=>mostrarResultado(a);actions.append(results);
  const download=document.createElement("button");download.className="secondary";download.textContent="Baixar PDFs e CSV";
  download.onclick=()=>{try{for(const file of gerarArquivos(a)){
   const href=URL.createObjectURL(file.blob);const link=document.createElement("a");
   link.href=href;link.download=file.name;document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(href),60000);
  }}catch(e){text("adminAviso",e.message);}};
  actions.append(download);
  const cloud=document.createElement("button");cloud.className="outline";cloud.textContent="Enviar arquivos ao Drive";
  cloud.onclick=async()=>{
   cloud.disabled=true;
   try{
    if(!tokenGoogle||Date.now()>tokenExpira)await autorizarGoogle();
    // O Google Drive exige autorização própria para criar pastas e arquivos.
    const pasta=await criarPasta(PASTA_RAIZ,nomeSeguro(a.paciente_nome)+" - TESTE");
    for(const file of gerarArquivos(a))await salvarArquivo(pasta,file);
    text("adminAviso","Arquivos de teste enviados ao Google Drive.");
   }catch(e){text("adminAviso","Não foi possível arquivar no Drive: "+e.message);}
   finally{cloud.disabled=false;}
  };actions.append(cloud);
  item.append(actions);box.append(item);
 }
}
function concluirDemo(){
 const registro=criarRegistroTeste();
 const lista=dadosDemo();lista.unshift(registro);gravarDemo(lista.slice(0,40));
 $("perguntaArea").classList.add("hidden");$("conclusao").classList.remove("hidden");
 $("conclusao").replaceChildren();
 const h=document.createElement("h2");h.textContent="Avaliação de teste concluída";
 const p=document.createElement("p");p.textContent="As 90 respostas foram corrigidas e salvas neste navegador. Você pode consultar as médias, baixar os documentos e testar o arquivamento no Google Drive.";
 const btn=document.createElement("button");btn.textContent="Ver resultados";btn.onclick=()=>{
  $("paciente").classList.add("hidden");$("admin").classList.remove("hidden");
  renderizarDemo();mostrarResultado(registro);
 };
 $("conclusao").append(h,p,btn);
}
function iniciarTesteYSQ(){
 nomeTeste=$("nomeDemo").value.trim();
 if(nomeTeste.length<2){text("adminAviso","Informe um nome fictício para o teste.");return;}
 modoTesteYSQ=true;atual=0;respostas=Array(90).fill(null);tokenPaciente="";
 $("admin").classList.add("hidden");$("paciente").classList.remove("hidden");
 text("nomePaciente","Avaliação de teste: "+nomeTeste+" · 90 perguntas obrigatórias");
 $("introducao").classList.remove("hidden");$("perguntaArea").classList.add("hidden");
 $("conclusao").classList.add("hidden");
}
async function iniciar(){
 if(!Array.isArray(questoes)||questoes.length!==90){alerta("Não foi possível carregar as 90 questões.");return;}
 $("anterior").addEventListener("click",()=>{if(atual>0){atual--;pergunta();}});
 $("avancar").addEventListener("click",avancar);
 $("iniciar").addEventListener("click",()=>{$("introducao").classList.add("hidden");$("perguntaArea").classList.remove("hidden");pergunta();});
 if(new URL(location.href).searchParams.has("token")){$("admin").classList.add("hidden");await abrirPaciente();return;}
 $("admin").classList.remove("hidden");
 $("testarYSQ").addEventListener("click",iniciarTesteYSQ);
 $("limparDemo").addEventListener("click",()=>{
  if(confirm("Apagar todas as avaliações de TESTE armazenadas neste navegador?")){
   localStorage.removeItem(CHAVE_DEMO);
   $("resultadosYSQ")?.remove();renderizarDemo();
   text("adminAviso","Testes locais apagados.");
  }
 });
 renderizarDemo();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",iniciar);else iniciar();
})();