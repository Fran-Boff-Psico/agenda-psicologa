(()=>{
'use strict';
const ROOT="1tJjv33gpdhHoZ-ML4WK1Wa4HPW8AMoGu";
const CLIENT="849028585438-5ormphqm573bo36bijq1er8inoaurvkf.apps.googleusercontent.com";
let token="",expires=0,authorizing=null;
const validId=id=>/^[a-zA-Z0-9_-]{10,180}$/.test(String(id||""));
const safe=s=>String(s||"Paciente").normalize("NFC").replace(/[\\/:*?"<>|]/g,"-").trim().slice(0,100);
const authorized=()=>!!token&&Date.now()<expires;
async function authorize(){
 if(authorized())return token;
 if(authorizing)return authorizing;
 if(!window.google?.accounts?.oauth2)throw Error("A autorização do Google não carregou; atualize a página.");
 authorizing=new Promise((resolve,reject)=>{
  google.accounts.oauth2.initTokenClient({
   client_id:CLIENT,scope:"https://www.googleapis.com/auth/drive",
   callback:r=>{
    if(r.error||!r.access_token){reject(Error("A conta Google não autorizou o acesso ao Drive."));return;}
    token=r.access_token;expires=Date.now()+Math.max(60,Number(r.expires_in||3600)-90)*1000;resolve(token);
   }
  }).requestAccessToken({prompt:"consent"});
 }).finally(()=>{authorizing=null;});
 return authorizing;
}
async function drive(path,options={}){
 if(!authorized())throw Error("Conecte o Google Drive para sincronizar as avaliações.");
 const headers=new Headers(options.headers||{});
 headers.set("Authorization","Bearer "+token);
 const res=await fetch("https://www.googleapis.com"+path,{...options,headers});
 if(res.status===404){const e=new Error("Arquivo não encontrado no Drive.");e.code=404;throw e;}
 if(!res.ok)throw Error("Google Drive "+res.status+": "+(await res.text()).slice(0,180));
 if(res.status===204)return {};
 return res.json();
}
async function metadata(id){
 if(!validId(id))throw Error("Identificador de pasta inválido.");
 return drive("/drive/v3/files/"+encodeURIComponent(id)+"?fields=id,name,mimeType,parents,trashed");
}
async function find(parent,name){
 const query="'"+parent+"' in parents and name = '"+name.replace(/\\/g,"\\\\").replace(/'/g,"\\'")+"' and trashed = false";
 let cursor="";
 do{
  const qs=new URLSearchParams({q:query,fields:"nextPageToken,files(id,name,mimeType)",page_size:"100"});
  if(cursor)qs.set("pageToken",cursor);
  const results=await drive("/drive/v3/files?"+qs.toString());
  const match=(results.files||[]).find(x=>x.name===name);
  if(match)return match;
  cursor=results.nextPageToken||"";
 }while(cursor);
 return null;
}
async function createFolder(parent,name){
 const found=await find(parent,name);
 if(found){
  if(found.mimeType!=="application/vnd.google-apps.folder")throw Error("Existe um arquivo com o nome da pasta: "+name);
  return found.id;
 }
 const created=await drive("/drive/v3/files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,mimeType:"application/vnd.google-apps.folder",parents:[parent]})});
 return created.id;
}
async function saveFile(parent,file){
 const found=await find(parent,file.name);
 let id=found?.id;
 if(!id){
  const created=await drive("/drive/v3/files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:file.name,mimeType:file.mime,parents:[parent]})});
  id=created.id;
 }
 const response=await fetch("https://www.googleapis.com/upload/drive/v3/files/"+encodeURIComponent(id)+"?uploadType=media&fields=id,size",{method:"PATCH",headers:{"Authorization":"Bearer "+token,"Content-Type":file.mime},body:file.blob});
 if(!response.ok)throw Error("Falha ao salvar "+file.name+" no Drive ("+response.status+").");
}
function folderName(a){return "YSQ-S3_"+String(a.id||"");}
function patientName(a){return safe(a.identificacao?.nome||a.paciente_nome);}
async function save(a,attachments){
 if(!authorized())throw Error("O Google Drive precisa ser conectado.");
 if(!/^[0-9a-f-]{36}$/i.test(String(a.id||"")))throw Error("ID de avaliação inválido.");
 const patientFolder=await createFolder(ROOT,patientName(a));
 const assessmentFolder=await createFolder(patientFolder,folderName(a));
 for(const item of attachments)await saveFile(assessmentFolder,item);
 await window.YSQLabCore.api("archive",{id:a.id,folder_id:assessmentFolder},true);
 return assessmentFolder;
}
async function remove(a){
 if(!authorized())throw Error("Conecte o Google Drive antes de excluir uma avaliação arquivada.");
 let id=a.drive_folder_id;
 if(!id){
  // Mesmo uma tentativa de envio interrompida pode ter criado uma pasta.
  const patient=await find(ROOT,patientName(a));
  const partial=patient?await find(patient.id,folderName(a)):null;
  const legacy=await find(ROOT,safe(a.paciente_nome)+" - "+a.id.slice(0,8));
  id=partial?.id||legacy?.id;
  if(!id)return {removed:true};
 }
 let meta;
 try{meta=await metadata(id);}
 catch(e){if(e.code===404)return {removed:true,alreadyMissing:true};throw e;}
 if(meta.mimeType!=="application/vnd.google-apps.folder")throw Error("O destino da avaliação não é uma pasta do Drive.");
 const parent=meta.parents?.[0];
 const expected=folderName(a);
 if(meta.name===expected){
  const info=await metadata(parent);
  if(info.name!==patientName(a)||!(info.parents||[]).includes(ROOT))throw Error("A pasta da avaliação não corresponde à pasta do paciente.");
 }else{
  // Compatibilidade com avaliações antigas: cada uma já possuía uma pasta individual na raiz.
  if(meta.name!==safe(a.paciente_nome)+" - "+a.id.slice(0,8)||parent!==ROOT)throw Error("A pasta não corresponde ao ID da avaliação escolhida.");
 }
 await drive("/drive/v3/files/"+encodeURIComponent(id),{method:"DELETE"});
 return {removed:true};
}
window.YSQLabDrive={authorize,authorized,save,remove};
})();