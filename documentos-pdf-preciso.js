(function () {
  const pdfImage = src => new Promise((resolve,reject) => {
    const im = new Image();
    im.onload=()=>resolve(im);
    im.onerror=()=>reject(new Error('Não foi possível carregar a imagem do documento.'));
    im.src=src;
  });
  const canvasImage = (im,sx,sy,sw,sh,w=800) => {
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=Math.round(w*sh/sw);
    canvas.getContext('2d').drawImage(im,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/png');
  };
  const dataExtenso = date => {
    const d=new Date(date+'T12:00:00');
    return new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',year:'numeric'}).format(d);
  };
function periodoAtestado(n){const w=["zero","um","dois","três","quatro","cinco","seis","sete","oito","nove","dez"];return n+(w[n]?' ('+w[n]+')':'')+' '+(n===1?'dia':'dias');}
  // Arimo é uma alternativa livre compatível em métricas com Arial.
  // Incorporar a fonte no PDF mantém o texto legível e selecionável.
  async function registrarFonteArialCompativel(pdf){
    const base='https://cdn.jsdelivr.net/gh/googlefonts/Arimo@main/fonts/ttf/';
    async function registrar(arquivo,estilo){
      const res=await fetch(base+arquivo);
      if(!res.ok)throw Error('Fonte indisponível: '+res.status);
      const dados=new Uint8Array(await res.arrayBuffer());
      // Converter bytes em base64, preservando os caracteres acentuados do PDF.
      let binario='';
      for(let i=0;i<dados.length;i+=8192)binario+=String.fromCharCode(...dados.subarray(i,i+8192));
      const fonteBase64=btoa(binario);
      pdf.addFileToVFS(arquivo,fonteBase64);
      pdf.addFont(arquivo,'ArialCompat',estilo);
    }
    try{
      await Promise.all([registrar('Arimo-Regular.ttf','normal'),registrar('Arimo-Bold.ttf','bold')]);
      return 'ArialCompat';
    }catch(erro){
      console.warn('Não foi possível incorporar fonte equivalente à Arial; será usada Helvetica.',erro);
      return 'helvetica';
    }
  }
  window.criarPdfClinicoPreciso=async (tipo,v) => {
    const JsPDF=window.jspdf?.jsPDF;
    if(!JsPDF)throw new Error('Biblioteca de PDF não carregada.');
    const pdf=new JsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true});
    const fonteParecer=tipo==='parecer'?await registrarFonteArialCompativel(pdf):'helvetica';
    const [marca,assinatura]=await Promise.all([
      pdfImage('assets/logo Prontuário.png'),
      pdfImage('assets/assinatura-franciele.svg')
    ]);
    const simbolo=canvasImage(marca,124,124,100,79,600);
    const carimbo=canvasImage(assinatura,0,0,assinatura.naturalWidth,assinatura.naturalHeight,700);
    const limiteX=182, margemX=29, largura=153;
    function cabecalho(){
      pdf.addImage(simbolo,'PNG',30,10,35,28);
      pdf.setTextColor(55,106,101);pdf.setFont('helvetica','normal');pdf.setFontSize(29);
      pdf.text('Franciele Boff',72,27);
      pdf.setFontSize(9);pdf.text('Psicóloga | CRP 07/42161',100,34);
      pdf.setTextColor(18,18,18);
    }
    function rodape(){
      pdf.setDrawColor(25,112,105);pdf.setLineWidth(.5);pdf.line(0,279,210,279);
      pdf.setFont('helvetica','normal');pdf.setFontSize(8);
      pdf.text('Rua: General Arcy da Rocha Nóbrega 401, sala 501 - Bairro Madureira - Caxias do Sul/RS',105,285,{align:'center'});
      pdf.text('Fone: (54) 9 9911-0558 (whatsapp) - psicofranboffdelima@gmail.com',105,289,{align:'center'});
    }
    let y=0;
    function novaPagina(){
      if(pdf.getNumberOfPages()>1||y>0)pdf.addPage();
      cabecalho();rodape();y=63;
    }
    function paragrafo(texto,deslocamento=8){
      pdf.setFont('helvetica','normal');pdf.setFontSize(11);
      const linhas=pdf.splitTextToSize(texto,largura);
      for(const linha of linhas){
        if(y>246){
          novaPagina();
          // O cabeçalho e o rodapé usam fontes menores. Restaurar o estilo
          // do corpo antes de continuar o parágrafo na página seguinte.
          pdf.setFont('helvetica','normal');
          pdf.setFontSize(11);
          pdf.setTextColor(18,18,18);
        }
        pdf.text(linha,margemX,y);y+=7;
      }
      y+=deslocamento;
    }
    function titulo(t){
      pdf.setFont('helvetica','bold');pdf.setFontSize(12);
      const linhas=pdf.splitTextToSize(t,145);
      linhas.forEach(linha=>{pdf.text(linha,105,y,{align:'center'});y+=6;});
      y+=13;
    }
    // Parecer: 12 pt, entrelinha 1,5, primeira linha com recuo de 1,25 cm
    // e alinhamento justificado. Mantém a identidade visual do documento.
    function prepararFonteParecer(estilo='normal'){
      pdf.setFont(fonteParecer,estilo);
      pdf.setFontSize(12);
      pdf.setTextColor(18,18,18);
    }
    function linhaParecer(texto,x,larguraDisponivel,justificar){
      if(!justificar){pdf.text(texto,x,y);return;}
      const palavras=texto.trim().split(/\s+/);
      if(palavras.length<2){pdf.text(texto,x,y);return;}
      const larguras=palavras.map(p=>pdf.getTextWidth(p));
      const livre=larguraDisponivel-larguras.reduce((a,b)=>a+b,0);
      if(livre<0){pdf.text(texto,x,y);return;}
      const espaco=livre/(palavras.length-1);
      let cursor=x;
      palavras.forEach((palavra,i)=>{
        pdf.text(palavra,cursor,y);
        cursor+=larguras[i]+espaco;
      });
    }
    function paragrafoParecer(conteudo){
      const textoLimpo=String(conteudo||'').replace(/\s+/g,' ').trim();
      if(!textoLimpo)return;
      prepararFonteParecer();
      const margem=30, larguraTexto=160, recuo=12.5, passo=6.35;
      const palavras=textoLimpo.split(' ');
      const linhas=[];
      let linha='', primeira=true;
      for(const palavra of palavras){
        const candidata=linha?linha+' '+palavra:palavra;
        const disponivel=larguraTexto-(primeira?recuo:0);
        if(linha&&pdf.getTextWidth(candidata)>disponivel){
          linhas.push(linha);linha=palavra;primeira=false;
        }else linha=candidata;
      }
      if(linha)linhas.push(linha);
      linhas.forEach((conteudoLinha,i)=>{
        if(y>246){
          novaPagina();
          prepararFonteParecer();
        }
        const primeiraLinha=i===0;
        const x=margem+(primeiraLinha?recuo:0);
        const larguraLinha=larguraTexto-(primeiraLinha?recuo:0);
        linhaParecer(conteudoLinha,x,larguraLinha,i<linhas.length-1);
        y+=passo;
      });
      y+=2;
    }
    function identificacaoParecer(rotulo,valor,deslocamento){
      prepararFonteParecer('bold');
      if(y>246){novaPagina();prepararFonteParecer('bold');}
      const linhas=pdf.splitTextToSize(rotulo+' '+valor,160);
      for(const linha of linhas){
        if(y>246){novaPagina();prepararFonteParecer('bold');}
        pdf.text(linha,30,y);
        y+=7;
      }
      y+=Math.max(0,deslocamento-7);
    }
    novaPagina();
    if(tipo==='atestado'){
      titulo('Atestado Psicológico');
      if(v.modo==='dias'){
        paragrafo('Eu, Franciele Boff de Lima, psicóloga, inscrita no CRP 07/42161, atesto, para os devidos fins, que '+v.nome+' necessita afastar-se de suas atividades pelo período de '+v.numeroDias+' dia(s), a partir de '+dataExtenso(v.inicioDias)+'.',17);
      }else{
        paragrafo('Eu, Franciele Boff de Lima, psicóloga, inscrita no CRP 07/42161, atesto, para os devidos fins, que '+v.nome+' esteve em atendimento psicológico nesta data, '+dataExtenso(v.atendimento)+', sendo necessária sua ausência de suas atividades no período das '+v.inicio.replace(':','h')+' até '+v.fim.replace(':','h')+'.',17);
      }
      paragrafo('Caxias do Sul, '+dataExtenso(v.data)+'.');
      pdf.addImage(carimbo,'PNG',80,195,50,35);
    }else if(tipo==='parecer'){
      titulo('Parecer Psicológico');
      identificacaoParecer('Paciente:',v.nome,8);
      identificacaoParecer('Psicóloga responsável:','Franciele Boff de Lima',8);
      identificacaoParecer('CRP:','07/42161',15);
      // Paginação inteligente: mantém data e assinatura juntas, imediatamente
      // depois do texto, sem deixar uma página apenas com o fechamento.
      prepararFonteParecer();
      const margemParecer=30, larguraParecer=160, recuoParecer=12.5;
      const entrelinhaParecer=6.35;
      const blocos=v.parecer.split(/\r?\n+/).map(p=>p.replace(/\s+/g,' ').trim()).filter(Boolean);
      const linhasParecer=[];
      for(const bloco of blocos){
        const palavras=bloco.split(' ');
        let linha='', primeira=true;
        for(const palavra of palavras){
          const candidata=linha?linha+' '+palavra:palavra;
          const larguraDisponivel=larguraParecer-(primeira?recuoParecer:0);
          if(linha&&pdf.getTextWidth(candidata)>larguraDisponivel){
            linhasParecer.push({texto:linha,primeira,altura:entrelinhaParecer});
            linha=palavra;primeira=false;
          }else linha=candidata;
        }
        if(linha)linhasParecer.push({texto:linha,primeira,altura:entrelinhaParecer+2});
      }
      const alturaRestante=(inicio)=>linhasParecer.slice(inicio).reduce((soma,linha)=>soma+linha.altura,0);
      let linhasNaPagina=0;
      for(let i=0;i<linhasParecer.length;i++){
        const linha=linhasParecer[i];
        const restantes=linhasParecer.length-i;
        const alturaFutura=alturaRestante(i);
        // Se todo o texto cabe, mas empurra a assinatura para outra folha,
        // desloca pelo menos cinco linhas do final para a página seguinte.
        if(linhasNaPagina>0 && restantes<=5 && y+alturaFutura>216){
          novaPagina();prepararFonteParecer();linhasNaPagina=0;
        }
        if(y+linha.altura>245){
          novaPagina();prepararFonteParecer();linhasNaPagina=0;
        }
        const x=margemParecer+(linha.primeira?recuoParecer:0);
        const larguraLinha=larguraParecer-(linha.primeira?recuoParecer:0);
        const proxima=linhasParecer[i+1];
        const justificar=Boolean(proxima)&&proxima.primeira===false;
        linhaParecer(linha.texto,x,larguraLinha,justificar);
        y+=linha.altura;linhasNaPagina++;
      }
      // O fechamento é um bloco único, com data imediatamente acima da
      // assinatura/carimbo e a identificação profissional abaixo dele.
      // Há espaço reservado antes do rodapé, sem posicionamento fixo em 205 mm.
      if(y>216){novaPagina();prepararFonteParecer();}
      y+=7;
      prepararFonteParecer();
      pdf.text('Caxias do Sul, '+dataExtenso(v.data)+'.',30,y);
      const posicaoAssinatura=y+8;
      pdf.addImage(carimbo,'PNG',84,posicaoAssinatura,42,27);
      pdf.setFont(fonteParecer,'normal');pdf.setFontSize(9);
      pdf.setTextColor(18,18,18);
      pdf.text('Franciele Boff de Lima',105,posicaoAssinatura+30,{align:'center'});
      pdf.text('Psicóloga - CRP 07/42161',105,posicaoAssinatura+34,{align:'center'});
      pdf.text('Assinatura e carimbo',105,posicaoAssinatura+38,{align:'center'});
    }else{
      titulo('Encaminhamento Psicológico para Avaliação Psiquiátrica');
      paragrafo('Eu, Franciele Boff de Lima, psicóloga, inscrita no CRP 07/42161, elaboro o presente encaminhamento psicológico com a finalidade de encaminhar a paciente '+v.nome+' para avaliação psiquiátrica, considerando os sinais e sintomas observados no decorrer do acompanhamento psicológico.');
      v.relato.split(/\n\s*\n/).filter(Boolean).forEach(p=>paragrafo(p.trim()));
      paragrafo('Ressalta-se que o presente documento baseia-se nas observações clínicas realizadas durante o processo psicoterapêutico e nos relatos apresentados pela paciente, não possuindo caráter pericial nem tendo por finalidade estabelecer diagnóstico psiquiátrico.');
      paragrafo('Coloco-me à disposição para eventuais esclarecimentos técnicos que se fizerem necessários.',12);
      paragrafo('Caxias do Sul, '+dataExtenso(v.data)+'.');
      if(y>233)novaPagina();
      pdf.addImage(carimbo,'PNG',80,Math.max(215,y+5),50,35);
    }
    return pdf.output('blob');
  };
})();