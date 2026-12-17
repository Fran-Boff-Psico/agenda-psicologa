/**
 * YSQ-S3 · Integração automática do Google Drive
 * Executar instalarIntegracaoYSQ() UMA VEZ usando a conta proprietária da pasta.
 * Em Configurações do Projeto > Propriedades do script, crie:
 *   YSQ_BRIDGE_TOKEN = (chave fornecida separadamente)
 * Não coloque a chave no código nem a compartilhe.
 * O gatilho sincronizarYSQ() executa a cada minuto.
 */
const YSQ_BRIDGE_URL = "https://sasbkclofsnropssrafn.supabase.co/functions/v1/ysq-s3-drive-bridge";
const YSQ_PASTA_RAIZ = "1tJjv33gpdhHoZ-ML4WK1Wa4HPW8AMoGu";
const YSQ_ESCALA = [
  "Completamente falso","Falso na maioria das vezes",
  "Ligeiramente mais verdadeiro do que falso","Moderadamente verdadeiro",
  "Verdadeiro a maioria das vezes","Descreve-me perfeitamente"
];

const YSQ_QUESTOES = [
  "Não tenho tido ninguém que cuide de mim, que partilhe comigo a sua vida ou que se preocupe realmente com tudo o que me acontece.",
  "Costumo apegar-me demasiado às pessoas que me são mais próximas porque tenho medo que elas me abandonem.",
  "Sinto que as pessoas se vão aproveitar de mim.",
  "Sou um(a) desajustado(a).",
  "Nenhum homem/mulher de quem eu goste pode gostar de mim depois de conhecer os meus defeitos ou fraquezas.",
  "Quase nada do que faço no trabalho (ou na escola) é tão bom como o que os outros são capazes de fazer.",
  "Não me sinto capaz de me desenvencilhar sozinho(a) no dia-a-dia.",
  "Não consigo deixar de sentir que alguma coisa de mal está para acontecer.",
  "Não tenho sido capaz de me separar dos meus pais, tal como fazem as outras pessoas da minha idade.",
  "Sinto que, se fizer o que quero, só vou arranjar sarilhos.",
  "Sou sempre eu que acabo por tomar conta das pessoas que me são mais chegadas.",
  "Sou demasiado controlado(a) para revelar os meus sentimentos positivos aos outros (por ex., afecto, mostrar que me preocupo).",
  "Tenho que ser o(a) melhor em quase tudo o que faço; não aceito ficar em segundo lugar.",
  "Tenho muita dificuldade em aceitar um \"não\" por resposta quando quero alguma coisa dos outros.",
  "Não sou capaz de me forçar a ter disciplina suficiente para cumprir tarefas rotineiras ou aborrecidas.",
  "Ter dinheiro e conhecer pessoas importantes faz-me sentir uma pessoa com valor.",
  "Mesmo quando as coisas parecem estar a correr bem, sinto que isso é apenas temporário.",
  "Se cometer um erro, mereço ser castigado.",
  "Não tenho pessoas que me dêem carinho, apoio e afecto.",
  "Preciso tanto dos outros que me preocupo com o facto de os poder perder.",
  "Sinto que tenho sempre que me defender na presença dos outros, senão eles magoar-me-ão intencionalmente.",
  "Sou fundamentalmente diferente dos outros.",
  "Ninguém que me agrade gostaria de ficar comigo depois de me conhecer tal como eu sou na realidade.",
  "Sou um(a) incompetente quando se trata de atingir objectivos ou de levar a cabo uma tarefa no trabalho (ou na escola).",
  "Considero-me uma pessoa dependente relativamente ao que tenho que fazer no dia-a-dia.",
  "Sinto que uma desgraça (natural, criminal, financeira ou médica) pode atingir-me a qualquer momento.",
  "Eu e os meus pais temos tendência a envolvermo-nos demasiado na vida e nos problemas uns dos outros.",
  "Sinto que não tenho outro remédio senão ceder à vontade dos outros, caso contrário, eles irão retaliar, zangar-se ou rejeitar-me de alguma maneira.",
  "Sou uma boa pessoa porque penso mais nos outros do que em mim.",
  "Considero embaraçoso exprimir os meus sentimentos aos outros.",
  "Esforço-me por fazer o melhor; não me contento com ser suficientemente bom.",
  "Sou especial e não devia ser obrigado(a) a aceitar muitas das restrições ou limitações que são impostas aos outros.",
  "Se não consigo atingir um objectivo, fico facilmente frustrado(a) e desisto.",
  "Aquilo que consigo alcançar tem mais valor para mim se for algo em que os outros reparem.",
  "Se algo de bom acontecer, preocupa-me que esteja para acontecer algo de mau a seguir.",
  "Se não me esforçar ao máximo, é de esperar que as coisas corram mal.",
  "Tenho sentido que não sou uma pessoa especial para ninguém.",
  "Preocupa-me que as pessoas a que estou ligado(a) me deixem ou me abandonem.",
  "Mais tarde ou mais cedo, acabarei por ser traído(a) por alguém.",
  "Sinto que não pertenço a grupo nenhum; sou um solitário.",
  "Não tenho valor suficiente para merecer o amor, a atenção e o respeito dos outros.",
  "A maioria das pessoas tem mais capacidades do que eu no que diz respeito ao trabalho (ou à escola).",
  "Tenho falta de bom senso.",
  "Preocupa-me poder ser fisicamente agredido por alguém.",
  "É muito difícil, para mim e para os meus pais, termos segredos íntimos que não contamos uns aos outros, sem nos sentirmos traídos ou culpados por isso.",
  "Nas minhas relações com os outros deixo que eles me dominem.",
  "Estou tão ocupado(a) a fazer coisas para as pessoas de quem gosto que tenho pouco tempo para mim.",
  "Para mim é difícil ser caloroso(a) e espontâneo(a) com os outros.",
  "Devo de estar à altura de todas as minhas responsabilidades e funções.",
  "Detesto ser reprimido(a) ou impedido(a) de fazer o que quero.",
  "Tenho muita dificuldade em abdicar de uma recompensa ou prazer imediato, a favor de um objectivo a longo prazo.",
  "Sinto-me pouco importante, a não ser que receba muita atenção dos outros.",
  "Todo o cuidado é pouco; quase sempre alguma coisa corre mal.",
  "Se não fizer bem o que me compete, mereço sofrer as consequências.",
  "Não tenho tido ninguém que me ouça atentamente, que me compreenda ou que perceba os meus verdadeiros sentimentos e necessidades.",
  "Quando sinto que alguém de quem eu gosto se está a afastar de mim, sinto-me desesperado.",
  "Sou bastante desconfiado quanto às intenções das outras pessoas.",
  "Sinto-me afastado(a) ou desligado dos outros.",
  "Sinto que nunca poderei ser amado por alguém.",
  "Não sou tão talentoso(a) no trabalho como a maioria das pessoas.",
  "Não se pode confiar no meu julgamento em situações do dia-a-dia.",
  "Preocupa-me poder perder todo o dinheiro que tenho e ficar muito pobre ou na miséria.",
  "Sinto frequentemente que é como se os meus pais vivessem através de mim — não tenho uma vida própria.",
  "Sempre deixei que os outros escolhessem por mim; por isso, não sei realmente aquilo que quero para mim.",
  "Tenho sido sempre eu quem ouve os problemas dos outros.",
  "Controlo-me tanto que as pessoas pensam que não tenho sentimentos ou que tenho um coração de pedra.",
  "Sinto sobre mim uma pressão constante para fazer coisas e atingir objectivos.",
  "Sinto que não devia ter que seguir as regras e convenções habituais que as outras pessoas têm que seguir.",
  "Não me consigo obrigar a fazer coisas de que não gosto, mesmo quando sei que é para o meu bem.",
  "Quando faço uma intervenção numa reunião ou quando sou apresentado a alguém num grupo, é importante para mim obter reconhecimento e admiração.",
  "Por muito que trabalhe, preocupa-me poder ficar na miséria e perder quase tudo o que possuo.",
  "Não interessa porque é que cometi um erro; quando faço algo errado, há que pagar as consequências.",
  "Não tenho tido uma pessoa forte ou sensata para me dar bons conselhos e me dizer o que fazer quando não tenho a certeza da atitude que devo tomar.",
  "Por vezes, a preocupação que tenho com o facto de as pessoas me poderem deixar é tão grande, que acabo por as afastar.",
  "Estou habitualmente à procura de segundas intenções ou do verdadeiro motivo por detrás do comportamento dos outros.",
  "Em grupo, sinto sempre que estou de fora.",
  "Sou demasiado inaceitável para me poder mostrar tal como sou às outras pessoas ou para deixar que me conheçam bem.",
  "No que diz respeito ao trabalho (ou à escola) não sou tão inteligente como a maior parte das pessoas.",
  "Não tenho confiança nas minhas capacidades para resolver problemas que surjam no dia-a-dia.",
  "Preocupa-me poder estar a desenvolver uma doença grave, ainda que não tenha sido diagnosticado nada de grave pelo médico.",
  "Sinto frequentemente que não tenho uma identidade separada da dos meus pais ou companheiro(a).",
  "Tenho imenso trabalho para conseguir que os meus sentimentos sejam tidos em consideração e os meus direitos sejam respeitados.",
  "As outras pessoas consideram que faço muito pelos outros e não faço o suficiente por mim.",
  "As pessoas acham que tenho dificuldade em exprimir o que sinto.",
  "Não posso descuidar as minhas obrigações de forma leviana, nem desculpar-me pelos meus erros",
  "Sinto que o que tenho para oferecer tem mais valor do que aquilo que os outros têm para dar.",
  "Raramente tenho sido capaz de levar as minhas decisões até ao fim.",
  "Receber muitos elogios dos outros faz-me sentir uma pessoa que tem valor.",
  "Preocupa-me que uma decisão errada possa provocar uma catástrofe.",
  "Sou uma pessoa má que merece ser castigada."
];


function ysqBridge(action,payload) {
  const secret=PropertiesService.getScriptProperties().getProperty("YSQ_BRIDGE_TOKEN");
  if(!secret || secret.length<50)throw new Error("Configure YSQ_BRIDGE_TOKEN nas Propriedades do script.");
  const response=UrlFetchApp.fetch(YSQ_BRIDGE_URL,{
    method:"post",
    contentType:"application/json",
    headers:{"x-ysq-bridge-token":secret},
    payload:JSON.stringify(Object.assign({action:action},payload||{})),
    muteHttpExceptions:true
  });
  const status=response.getResponseCode();
  let data={};
  try{data=JSON.parse(response.getContentText());}catch(e){}
  if(status<200||status>=300)throw new Error("Servidor YSQ "+status+": "+(data.error||"Falha desconhecida"));
  return data;
}
function ysqNome(s) {
  return String(s||"Paciente").normalize("NFC").replace(/[\\/:*?"<>|]/g,"-").trim().slice(0,100);
}
function ysqPastaFilha(parent,name) {
  const list=parent.getFoldersByName(name);
  return list.hasNext()?list.next():parent.createFolder(name);
}
function ysqAvaliacaoNome(a) {
  if(!/^[0-9a-f-]{36}$/i.test(String(a.id||"")))throw new Error("ID de avaliação inválido.");
  return "YSQ-S3_"+a.id;
}
function ysqPastaPaciente(a) {
  const root=DriveApp.getFolderById(YSQ_PASTA_RAIZ);
  return ysqPastaFilha(root,ysqNome(a.identificacao&&a.identificacao.nome||a.paciente_nome));
}
function ysqArquivoExiste(folder,name){
  const found=folder.getFilesByName(name);
  return found.hasNext();
}
function ysqCSV(a){
  const data=a.identificacao||{},rows=[
    ["Campo","Informação"],["ID da avaliação",a.id],["Nome",data.nome||a.paciente_nome],
    ["Idade",data.idade||""],["Data",data.data||""],["Estado civil",data.estado_civil||""],
    ["Grau de instrução",data.grau_instrucao||""],["Profissão",data.profissao||""],[],
    ["Questão","Afirmação","Resposta","Descrição da resposta"]
  ];
  if(!Array.isArray(a.respostas)||a.respostas.length!==90)throw new Error("Respostas incompletas.");
  if(!Array.isArray(a.resultados)||a.resultados.length!==18)throw new Error("Correção incompleta.");
  for(let i=0;i<90;i++){
    const v=a.respostas[i];
    if(!Number.isInteger(v)||v<1||v>6)throw new Error("Resposta inválida na questão "+(i+1));
    rows.push([i+1,YSQ_QUESTOES[i],v,YSQ_ESCALA[v-1]]);
  }
  rows.push([],["CORREÇÃO DOS 18 ESQUEMAS"],["Esquema","Soma","Média","Questão"]);
  a.resultados.forEach(x=>rows.push([x.nome,x.soma,x.media,(x.itens||[]).join("-")]));
  const csv=rows.map(r=>r.map(v=>{
    const value=String(v===null||v===undefined?"":v);
    const safe=/^[=+@\t\r]/.test(value)?"'"+value:value;
    return '"'+safe.replace(/"/g,'""')+'"';
  }).join(";")).join("\r\n");
  return Utilities.newBlob("\uFEFF"+csv,"text/csv;charset=UTF-8","YSQ-S3_"+a.id+"_Perguntas_Respostas_Correcao.csv");
}
function ysqLogoPDF(){
  const urls=[
    "https://fran-boff-psico.github.io/agenda-psicologa/assets/logo%20Prontu%C3%A1rio.png",
    "https://raw.githubusercontent.com/Fran-Boff-Psico/agenda-psicologa/main/assets/logo%20Prontu%C3%A1rio.png"
  ];
  for(const url of urls){
    try{
      const response=UrlFetchApp.fetch(url,{muteHttpExceptions:true,followRedirects:true});
      const blob=response.getBlob();
      if(response.getResponseCode()===200&&blob.getBytes().length>300&&String(blob.getContentType()).includes("image/")){
        return blob.setName("logo-franciele-ysq.png");
      }
    }catch(err){console.warn("Falha temporária ao ler logo YSQ: "+err.message);}
  }
  // Não publica um PDF sem a marca oficial; a automação tentará novamente.
  throw new Error("Não foi possível carregar o logo padrão da clínica para o PDF.");
}
function ysqPDF(a){
  const info=a.identificacao||{},temp=DocumentApp.create("TEMP-YSQ-S3-"+a.id);
  try{
    const body=temp.getBody();
    body.setMarginTop(34);
    body.setMarginBottom(38);
    body.setMarginLeft(48);
    body.setMarginRight(48);
    body.setAttributes({
      [DocumentApp.Attribute.FONT_FAMILY]:"Arial",
      [DocumentApp.Attribute.FONT_SIZE]:10,
      [DocumentApp.Attribute.FOREGROUND_COLOR]:"#172033"
    });
    // Identidade visual dos documentos clínicos: símbolo à esquerda e assinatura visual à direita.
    const header=body.appendTable([["",""]]);
    header.setBorderWidth(0);
    const marca=header.getCell(0,0).getChild(0).asParagraph().appendInlineImage(ysqLogoPDF());
    const originalWidth=marca.getWidth(),originalHeight=marca.getHeight();
    const width=150;
    marca.setWidth(width).setHeight(Math.round(originalHeight*width/originalWidth));
    const right=header.getCell(0,1);
    const brand=right.getChild(0).asParagraph();
    brand.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
    brand.appendText("Franciele Boff").setFontFamily("Arial").setFontSize(23).setBold(true).setForegroundColor("#376A65");
    const subtitle=right.appendParagraph("Psicóloga | CRP 07/42161");
    subtitle.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
    subtitle.editAsText().setFontFamily("Arial").setFontSize(11).setForegroundColor("#376A65");
    const title=body.appendParagraph("QUESTIONÁRIO DE ESQUEMAS DE YOUNG — YSQ-S3");
    title.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    title.setSpacingBefore(5).setSpacingAfter(3);
    title.editAsText().setFontFamily("Arial").setFontSize(16).setBold(true).setForegroundColor("#193E3C");
    const subtitle2=body.appendParagraph("CORREÇÃO DOS 18 ESQUEMAS");
    subtitle2.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    subtitle2.setSpacingAfter(9);
    subtitle2.editAsText().setFontFamily("Arial").setFontSize(13).setBold(true).setForegroundColor("#376A65");
    function detail(label,value){
      const text=label+": "+String(value===undefined||value===null?"":value);
      const p=body.appendParagraph(text);
      p.setSpacingAfter(1);
      const t=p.editAsText();t.setFontFamily("Arial").setFontSize(10);
      t.setBold(0,label.length,true);
    }
    detail("Paciente",info.nome||a.paciente_nome);
    detail("Data de conclusão",Utilities.formatDate(new Date(a.concluido_em),"America/Sao_Paulo","dd/MM/yyyy HH:mm"));
    detail("Idade",info.idade||"Não informada");
    detail("Data do questionário",info.data||"Não informada");
    detail("Estado civil",info.estado_civil||"Não informado");
    detail("Grau de instrução",info.grau_instrucao||"Não informado");
    detail("Profissão",info.profissao||"Não informada");
    const rows=[["Esquema","Soma","Média","Questão"]];
    for(const x of a.resultados){
      const media=Number(x.media);
      rows.push([String(x.nome),String(x.soma),isFinite(media)?media.toFixed(1).replace(".",","):"—",(x.itens||[]).join("-")||"—"]);
    }
    const table=body.appendTable(rows);
    table.setBorderWidth(0.4);
    [236,48,48,154].forEach((width,col)=>table.setColumnWidth(col,width));
    for(let row=0;row<rows.length;row++){
      for(let col=0;col<4;col++){
        const cell=table.getCell(row,col);
        cell.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(4).setPaddingRight(4);
        cell.setBackgroundColor(row===0?"#E8F2EF":(row%2===0?"#F7FAF9":"#FFFFFF"));
        const text=cell.editAsText();
        text.setFontFamily("Arial").setFontSize(row===0?10:9);
        if(row===0)text.setBold(true).setForegroundColor("#376A65");
        const par=cell.getChild(0).asParagraph();par.setSpacingBefore(0).setSpacingAfter(0);
        if(col>0)par.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
      }
    }
    body.appendParagraph("");
    const footer=body.appendParagraph("Resultado descritivo do instrumento; interpretação clínica sob responsabilidade da profissional.");
    footer.editAsText().setFontFamily("Arial").setFontSize(8).setItalic(true).setForegroundColor("#64748B");
    const id=body.appendParagraph("Identificação da avaliação: "+a.id);
    id.editAsText().setFontFamily("Arial").setFontSize(8).setForegroundColor("#64748B");
    temp.saveAndClose();
    return DriveApp.getFileById(temp.getId()).getAs(MimeType.PDF).setName("YSQ-S3_"+a.id+"_Correcao.pdf");
  }finally{
    try{DriveApp.getFileById(temp.getId()).setTrashed(true);}catch(err){console.warn(err);}
  }
}
function ysqSalvar(a){
  const folder=ysqPastaFilha(ysqPastaPaciente(a),ysqAvaliacaoNome(a));
  const pdfName="YSQ-S3_"+a.id+"_Correcao.pdf";
  const csvName="YSQ-S3_"+a.id+"_Perguntas_Respostas_Correcao.csv";
  // Gera a nova versão antes de colocar o PDF anterior na lixeira.
  // Não toca no CSV, nas respostas ou em outras avaliações do paciente.
  if(!ysqArquivoExiste(folder,pdfName)||Number(a.drive_pdf_versao||1)<3){
    const novo=folder.createFile(ysqPDF(a));
    const antigos=folder.getFilesByName(pdfName);
    while(antigos.hasNext()){
      const anterior=antigos.next();
      if(anterior.getId()!==novo.getId())anterior.setTrashed(true);
    }
  }
  if(!ysqArquivoExiste(folder,csvName))folder.createFile(ysqCSV(a));
  ysqBridge("saved",{id:a.id,folder_id:folder.getId(),pdf_version:3});
}
function ysqBuscarPasta(a){
  const root=DriveApp.getFolderById(YSQ_PASTA_RAIZ),id=ysqAvaliacaoNome(a);
  const nome=ysqNome(a.identificacao&&a.identificacao.nome||a.paciente_nome);
  const patientList=root.getFoldersByName(nome);
  if(patientList.hasNext()){
    const patientFolder=patientList.next();
    const it=patientFolder.getFoldersByName(id);
    if(it.hasNext())return it.next();
  }
  const legacy=root.getFoldersByName(ysqNome(a.paciente_nome)+" - "+a.id.slice(0,8));
  return legacy.hasNext()?legacy.next():null;
}
function ysqExcluir(a){
  // Nunca excluir a pasta inteira do paciente; somente a pasta específica do ID escolhido.
  const folder=ysqBuscarPasta(a);
  if(folder){
    const id=folder.getId();
    if(a.drive_folder_id && a.drive_folder_id!==id)throw new Error("Divergência do ID da pasta; exclusão interrompida.");
    const parents=folder.getParents();
    if(!parents.hasNext())throw new Error("Pasta sem pai; exclusão bloqueada.");
    const parent=parents.next();
    const name=folder.getName();
    const patient=ysqNome(a.identificacao&&a.identificacao.nome||a.paciente_nome);
    const modern=name===ysqAvaliacaoNome(a)&&parent.getName()===patient&&parent.getParents().hasNext()&&parent.getParents().next().getId()===YSQ_PASTA_RAIZ;
    const legacy=name===ysqNome(a.paciente_nome)+" - "+a.id.slice(0,8)&&parent.getId()===YSQ_PASTA_RAIZ;
    if(!modern&&!legacy)throw new Error("Pasta sem correspondência exata; exclusão bloqueada.");
    const resp=UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(id),{
      method:"delete",headers:{Authorization:"Bearer "+ScriptApp.getOAuthToken()},muteHttpExceptions:true
    });
    if(![200,204,404].includes(resp.getResponseCode()))throw new Error("Exclusão no Drive recusada: "+resp.getResponseCode());
  }else if(a.drive_folder_id){
    // Se o ID antigo não puder ser localizado, não se pode assegurar a exclusão.
    throw new Error("Pasta anteriormente arquivada não localizada. Registro preservado para conferência.");
  }
  ysqBridge("deleted",{id:a.id});
}
function sincronizarYSQ(){
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(3000))return;
  try{
    const tasks=ysqBridge("pull",{pdf_version:3});
    for(const item of tasks.delete||[]){
      try{ysqExcluir(item);}catch(e){console.error("Falha ao excluir "+item.id+": "+e.message);ysqBridge("failed",{id:item.id,message:e.message});}
    }
    for(const item of tasks.save||[]){
      try{ysqSalvar(item);}catch(e){console.error("Falha ao salvar "+item.id+": "+e.message);ysqBridge("failed",{id:item.id,message:e.message});}
    }
  }finally{lock.releaseLock();}
}
function instalarIntegracaoYSQ(){
  ysqBridge("health",{});
  DriveApp.getFolderById(YSQ_PASTA_RAIZ).getName();
  ScriptApp.getProjectTriggers().forEach(t=>{
    if(t.getHandlerFunction()==="sincronizarYSQ")ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("sincronizarYSQ").timeBased().everyMinutes(1).create();
  sincronizarYSQ();
  Logger.log("YSQ-S3 conectado! Sincronização automática ativada a cada minuto.");
}
function testarIntegracaoYSQ(){
  const health=ysqBridge("health",{});
  const folder=DriveApp.getFolderById(YSQ_PASTA_RAIZ).getName();
  Logger.log("Servidor: "+JSON.stringify(health)+" | Pasta acessível: "+folder);
}
