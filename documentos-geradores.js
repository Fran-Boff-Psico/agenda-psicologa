(function inicializarGeradoresClinicos(){
  let tipoAtual='atestado';
  const $=id=>document.getElementById(id);
  const texto=(v)=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dataPorExtenso=(iso)=>{const d=new Date(iso+'T12:00:00');return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',year:'numeric'}).format(d);};
  const hora=(s)=>String(s||'').replace(':','h');
  function mensagem(s){$('docAviso').textContent=s;}
  window.abrirTermoCompromissoOriginal=window.abrirTermoCompromisso;
  window.abrirTermoCompromisso=function(){window.abrirTermoCompromissoOriginal();$('docTermoContainer').style.display='block';$('geradorDocumentosClinicos').style.display='none';};
  window.alternarTipoAfastamento=function(){
    const dias=$('docTipoAfastamento')?.value==='dias';
    $('docCampoHoras').style.display=dias?'none':'flex';
    $('docCampoDias').style.display=dias?'flex':'none';
  };
  window.abrirGeradorDocumentoClinico=async function(tipo){
    tipoAtual=tipo;
    mostrarTela('documentos');
    $('docTermoContainer').style.display='none';
    $('geradorDocumentosClinicos').style.display='block';
    $('tituloGeradorClinico').textContent=tipo==='atestado'?'Atestado Psicológico':tipo==='parecer'?'Parecer Psicológico':'Encaminhamento Psicológico para Avaliação Psiquiátrica';
    $('docCamposAtestado').style.display=tipo==='atestado'?'block':'none';
    $('docCamposEncaminhamento').style.display=tipo==='encaminhamento'?'block':'none';
    $('docCamposParecer').style.display=tipo==='parecer'?'block':'none';
    const hoje=new Date();const iso=[hoje.getFullYear(),String(hoje.getMonth()+1).padStart(2,'0'),String(hoje.getDate()).padStart(2,'0')].join('-');
    $('docData').value=iso;$('docDataAtendimento').value=iso;$('docInicioDias').value=iso;
    $('docTipoAfastamento').value='horas';window.alternarTipoAfastamento();
    $('docVisualizacao').style.display='none'; mensagem('');
    try {
      const {data,error}=await bancoDados.from('pacientes').select('nome').order('nome');
      if(error) throw error;
      $('docPacientesSugestoes').innerHTML=(data||[]).map(p=>'<option value="'+texto(p.nome)+'"></option>').join('');
    }catch(e){console.warn('Sugestões de pacientes indisponíveis.',e);}
  };
function periodoAtestado(n){const w=["zero","um","dois","três","quatro","cinco","seis","sete","oito","nove","dez"];return n+(w[n]?' ('+w[n]+')':'')+' '+(n===1?'dia':'dias');}
  function verificar(){
    const nome=$('docPacienteNome').value.trim(), data=$('docData').value;
    if(!nome||!data){mensagem('Preencha o nome do paciente e a data do documento.');return null;}
    if(tipoAtual==='atestado'&&$('docTipoAfastamento').value==='horas'&&(!$('docDataAtendimento').value||!$('docHoraInicio').value||!$('docHoraFim').value)){mensagem('Preencha a data do atendimento e o período de ausência.');return null;}
    if(tipoAtual==='atestado'&&$('docTipoAfastamento').value==='dias'&&(!Number.isInteger(Number($('docNumeroDias').value))||Number($('docNumeroDias').value)<1||!$('docInicioDias').value)){mensagem('Informe a quantidade de dias e a data inicial.');return null;}
    if(tipoAtual==='parecer'&&!$('docTextoParecer').value.trim()){mensagem('Digite o texto do Parecer Psicológico antes de gerar o documento.');return null;}
    if(tipoAtual==='encaminhamento'&&!$('docRelatoClinico').value.trim()){mensagem('Preencha o relato clínico antes de gerar o encaminhamento.');return null;}
    if(tipoAtual==='atestado'&&$('docTipoAfastamento').value==='horas'&&$('docHoraFim').value<=$('docHoraInicio').value){mensagem('O horário final deve ser posterior ao inicial.');return null;}
    return {nome,data,modo:$('docTipoAfastamento').value,numeroDias:Number($('docNumeroDias').value),inicioDias:$('docInicioDias').value,atendimento:$('docDataAtendimento').value,inicio:$('docHoraInicio').value,fim:$('docHoraFim').value,relato:$('docRelatoClinico').value.trim(),parecer:$('docTextoParecer').value.trim()};
  }
  function montar(v){
    const titulo=tipoAtual==='atestado'?'Atestado Psicológico':tipoAtual==='parecer'?'Parecer Psicológico':'Encaminhamento Psicológico para Avaliação Psiquiátrica';
    const nome=texto(v.nome),extenso=dataPorExtenso(v.data);
    const corpo=tipoAtual==='parecer'
      ? '<div style="text-indent:0;font:bold 12pt Arial,sans-serif;line-height:1.5;margin:0 0 16px"><div><b>Paciente: '+nome+'</b></div><div><b>Psicóloga responsável: Franciele Boff de Lima</b></div><div><b>CRP: 07/42161</b></div></div>'
        +v.parecer.split(/\r?\n+/).filter(p=>p.trim()).map(p=>'<p style="font:12pt/1.5 Arial,sans-serif;text-align:justify;text-indent:12.5mm;margin:0 0 9px">'+texto(p.trim())+'</p>').join('')
      : tipoAtual==='atestado'
      ? (v.modo==='dias'
          ? '<p>Eu, <b>Franciele Boff de Lima</b>, psicóloga, inscrita no <b>CRP 07/42161</b>, atesto, para os devidos fins, que <b>'+nome+'</b> necessita afastar-se de suas atividades pelo período de <b>'+v.numeroDias+' dia(s)</b>, a partir de <b>'+dataPorExtenso(v.inicioDias)+'</b>.</p>'
          : '<p>Eu, <b>Franciele Boff de Lima</b>, psicóloga, inscrita no <b>CRP 07/42161</b>, atesto, para os devidos fins, que <b>'+nome+'</b> esteve em atendimento psicológico nesta data, <b>'+dataPorExtenso(v.atendimento)+'</b>, sendo necessária sua ausência de suas atividades no <b>período das '+hora(v.inicio)+' até '+hora(v.fim)+'</b>.</p>')
      :'<p>Eu, <b>Franciele Boff de Lima</b>, psicóloga, inscrita no <b>CRP 07/42161</b>, elaboro o presente encaminhamento psicológico com a finalidade de encaminhar a paciente <b>'+nome+'</b> para avaliação psiquiátrica, considerando os sinais e sintomas observados no decorrer do acompanhamento psicológico.</p>'
       +v.relato.split(/\n\s*\n/).map(p=>'<p>'+texto(p).replace(/\n/g,'<br>')+'</p>').join('')
       +'<p>Ressalta-se que o presente documento baseia-se nas observações clínicas realizadas durante o processo psicoterapêutico e nos relatos apresentados pela paciente, não possuindo caráter pericial nem tendo por finalidade estabelecer diagnóstico psiquiátrico.</p><p style="margin-top:28px">Coloco-me à disposição para eventuais esclarecimentos técnicos que se fizerem necessários.</p>';
    const header='<div style="width:100%;height:114px;display:flex;align-items:center;justify-content:center;margin:0 0 10px"><img src="assets/logo-documentos-recortado.svg" alt="Franciele Boff - Psicóloga | CRP 07/42161" style="display:block;width:510px;height:110px;max-width:100%;object-fit:contain" /></div>';
    const style='font-family:Arial,sans-serif;color:#111;background:white;width:208mm;'+(tipoAtual==='parecer'?'min-height:294mm;height:auto;max-height:none;overflow:visible;padding:9mm 20mm 46mm 30mm;':'height:294mm;min-height:0;max-height:294mm;overflow:hidden;padding:9mm 19mm 19mm;')+'box-sizing:border-box;position:relative;margin:0 auto;font-size:11.5pt;line-height:1.55';
    const assinatura='<div style="text-align:center;margin:25px auto 10px;break-inside:avoid"><img src="assets/assinatura-franciele.svg" style="width:174px;height:auto;max-height:120px;object-fit:contain" alt="Assinatura e carimbo de Franciele Boff de Lima">'+(tipoAtual==='parecer'?'<div style="font-size:10pt;line-height:1.35"><b>Franciele Boff de Lima</b><br>Psicóloga – CRP 07/42161<br>Assinatura e carimbo</div>':'')+'</div>';
    return '<article id="documentoClinicoPagina" style="'+style+'">'+header+'<h3 style="text-align:center;font-size:13pt;text-decoration:underline;line-height:1.2;margin:12px auto 28px;max-width:420px">'+titulo+'</h3><div style="text-align:justify;text-indent:28px">'+corpo+'</div><p style="margin:20px 0 0">Caxias do Sul, '+extenso+'.</p>'+assinatura+'<footer style="position:absolute;bottom:6mm;left:0;right:0;border-top:1.5px solid #176e65;padding:8px 15mm 0;text-align:center;font-size:8pt;line-height:1.5">Rua: General Arcy da Rocha Nóbrega 401, sala 501 - Bairro Madureira – Caxias do Sul/RS<br>Fone: (54) 9 9911-0558 (whatsapp) – psicofranboffdelima@gmail.com</footer></article>';
  }
  window.visualizarDocumentoClinico=function(){const v=verificar();if(!v)return;const box=$('docVisualizacao');box.innerHTML=montar(v);box.style.display='block';mensagem('Prévia atualizada. Confira o texto antes de gerar o PDF.');};
  window.gerarDocumentoClinico=async function(compartilhar){
    const v=verificar();if(!v)return;
    if(!window.html2pdf){mensagem('Não foi possível carregar o gerador de PDF. Verifique sua conexão e tente novamente.');return;}
    const area=$('docVisualizacao');area.innerHTML=montar(v);area.style.display='block';mensagem('Preparando o PDF...');
    const elemento=area.firstElementChild;
    try{
      const blob=await window.criarPdfClinicoPreciso(tipoAtual,v);
      const nomeArquivo=(tipoAtual==='atestado'?'Atestado-':tipoAtual==='parecer'?'Parecer-Psicologico-':'Encaminhamento-')+v.nome.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9 -]/g,'').trim().replace(/\s+/g,'-')+'-'+v.data+'.pdf';
      const arquivo=new File([blob],nomeArquivo,{type:'application/pdf'});
      if(compartilhar&&navigator.share&&(!navigator.canShare||navigator.canShare({files:[arquivo]}))){
        try{await navigator.share({files:[arquivo],title:tipoAtual==='atestado'?'Atestado Psicológico':tipoAtual==='parecer'?'Parecer Psicológico':'Encaminhamento Psiquiátrico'});mensagem('Compartilhamento iniciado.');return;}
        catch(e){if(e.name==='AbortError'){mensagem('Compartilhamento cancelado.');return;}}
      }
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=nomeArquivo;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
      mensagem(compartilhar?'PDF baixado. Anexe o arquivo à conversa no WhatsApp.':'PDF gerado. Abra o arquivo baixado para conferir antes de enviar.');
    }catch(e){console.error(e);mensagem('Não foi possível gerar o documento: '+e.message);}
  };
})();