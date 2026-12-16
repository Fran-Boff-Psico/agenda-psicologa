(()=>{
const ROOT="1tJjv33gpdhHoZ-ML4WK1Wa4HPW8AMoGu";
const CLIENT="849028585438-5ormphqm573bo36bijq1er8inoaurvkf.apps.googleusercontent.com";
let access="",expires=0;
async function auth(){
 if(access&&Date.now()<expires)return access;
 if(!window.google?.accounts?.oauth2)throw Error("A autorização Google não carregou. Atualize a página.");
 return new Promise((resolve,reject)=>{
  google.accounts.oauth2.initTokenClient({
   client_id:CLIENT,
   scope:"https://www.googleapis.com/auth/drive",
   callback:r=>{
    if(r.error||!r.access_token){reject(Error("Autorização do Google Drive cancelada ou indisponível"));return;}
    access=r.access_token;expires=Date.now()+(Math.max(60,Number(r.expires_in||3600)-60)*1000);resolve(access);
   }
  }).requestAccessToken({prompt:"consent"});
 });
}
async function drive(path,opt={}){
 const token=await auth(),headers=new Headers(opt.headers||{});
 headers.set("Authorization","Bearer "+token);
 const r=await fetch("https://www.googleapis.com"+path,{...opt,headers});
 if(!r.ok)throw Error("Google Drive: "+r.status+" — "+(await r.text()).slice(0,160));
 return r.status===204?{}:r.json();
}
const clean=s=>String(s||"Paciente").normalize("NFC").replace(/[\\/:*?"<>|]/g,"-").trim().slice(0,100);
async function find(parent,name){
 const query="'"+parent+"' in parents and name = '"+name.replace(/'/g,"\\'")+"' and trashed = false";
 const url="/drive/v3/files?q="+encodeURIComponent(query)+"&fields="+encodeURIComponent("files(id,name,mimeType)")+"&page_size=100";
 const d=await drive(url);return (d.files||[]).find(x=>x.name===name);
}
async function folder(name){
 const previous=await find(ROOT,name);
 if(previous?.mimeType==="application/vnd.google-apps.folder")return previous.id;
 const d=await drive("/drive/v3/files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,mimeType:"application/vnd.google-apps.folder",parents:[ROOT]})});
 return d.id;
}
async function upload(parent,file){
 let existing=await find(parent,file.name);
 let id=existing?.id;
 if(!id){
  const d=await drive("/drive/v3/files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:file.name,mimeType:file.mime,parents:[parent]})});
  id=d.id;
 }
 const token=await auth();
 const res=await fetch("https://www.googleapis.com/upload/drive/v3/files/"+encodeURIComponent(id)+"?uploadType=media&fields=id,size",{method:"PATCH",headers:{Authorization:"Bearer "+token,"Content-Type":file.mime},body:file.blob});
 if(!res.ok)throw Error("Falha ao salvar "+file.name+" no Drive.");
}
async function save(a,files){
 const path=await folder(clean(a.paciente_nome)+" - "+a.id.slice(0,8));
 for(const f of files)await upload(path,f);
 await window.YSQLabCore.api("archive",{id:a.id,folder_id:path},true);
}
window.YSQLabDrive={save};
})();