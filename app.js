const SUPABASE_URL = 'https://sasbkclofsnropssrafn.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNhc2JrY2xvZnNucm9wc3NyYWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODExODg3NjcsImV4cCI6MjA5Njc2NDc2N30._8_tmYoRlyEhARjXZ3swW8ynCPY5aysGMFCTzgcnK5Y';

const TITULO_PADRAO_CLINICA = 'Psicóloga Franciele Boff';
const SUBTITULO_PADRAO_CLINICA = 'CRP 07/42161';
// Esta imagem acompanha o projeto e, por isso, é igual na abertura Web e mobile.
// Uma imagem escolhida em Configurações continua tendo prioridade sobre ela.
const IMAGEM_PADRAO_ABERTURA = 'assets/logo-abertura-padrao.jpeg';
const IMAGEM_LOGO_PRONTUARIO = 'assets/logo Prontuário.png';
const URL_TERMO_COMPROMISSO = 'https://script.google.com/macros/s/AKfycbwk_djJIHZJ8pzVGHlFDMN1GUEc-63V_g6oetxjSCXIjPdJ-CSNsUF9a6aFzMKdaCIXgA/exec';

const AGENDA_USUARIO_AUTORIZADO = '97f8f03c-c8c4-486d-a866-f86f7c487022';
const AGENDA_AUTH_STORAGE = 'agenda-franciele-auth-v1';
let agendaSessaoAtiva = false;
let agendaSaindo = false;
let bancoDados;
if (window.supabase) {
    bancoDados = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth:{storage:window.sessionStorage,storageKey:AGENDA_AUTH_STORAGE,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
} else {
    console.error("Erro crítico: biblioteca Supabase inacessível.");
}

let idPacienteEditando = null;
let pacientesListagemCache = [];
let uploadLogoBase64 = "";
let uploadImagemAberturaBase64 = "";
const CHAVE_CONTAS_MANUAIS = 'agenda_contas_manuais_v1';
let contaPagarEmEdicao = null;
const CHAVE_MIGRACAO_FINANCEIRA = 'agenda_financeiro_migrado_supabase_v1';
const CHAVE_PRONTUARIOS_SESSAO = 'agenda_prontuarios_sessao_v1';
const GOOGLE_DRIVE_CLIENT_ID = '849028585438-5ormphqm573bo36bijq1er8inoaurvkf.apps.googleusercontent.com';
const GOOGLE_DRIVE_PASTA_RAIZ_ID = '1y8K_mowUqJDOuzrsnxs0zPIRE_U7T4ku';
const GOOGLE_DRIVE_ESCOPO = 'https://www.googleapis.com/auth/drive';
let prontuarioSessaoAtual = null;
let arquivosProntuarioSelecionados = [];
let reconhecimentoProntuario = null;
let ditadoProntuarioAtivo = false;
let temporizadorTelaAbertura = null;
let temporizadorAvisoSistema = null;
let tokenGoogleDrive = '';
let tokenGoogleDriveExpiraEm = 0;
let telaAtual = 'dashboard';
let historicoMobilePreparado = false;
let contasManuaisCache = null;
let pagamentosContasCache = {};
let pagamentosAtendimentosCache = {};
let sincronizacaoFinanceiraEmAndamento = null;
let ultimaSincronizacaoFinanceira = 0;
let verificacaoFinanceiraIniciada = false;
let filtroAgendaAtivo = null;
let modoModalAgendamento = 'editar';
let salvamentoAgendamentoEmAndamento = false;
let ultimoHistoricoAgendamentos = null;
const CHAVE_LOGS_LOCAIS = 'agenda_logs_sistema_v1';
const canalFinanceiro = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('agenda-psicologa-financeiro')
    : null;

const MAPA_CLASSES_STATUS = {
    'Realizado': 'status-realizado',
    'Falta': 'status-falta',
    'Agendado': 'status-agendado',
    'Cancelado': 'status-cancelado'
};

function mostrarAvisoSistema(mensagem) {
    let aviso = document.getElementById('avisoSistema');
    if (!aviso) {
        aviso = document.createElement('div');
        aviso.id = 'avisoSistema';
        aviso.className = 'aviso-sistema';
        aviso.setAttribute('role', 'status');
        aviso.setAttribute('aria-live', 'polite');
        document.body.appendChild(aviso);
    }
    aviso.textContent = mensagem;
    aviso.classList.add('visivel');
    if (temporizadorAvisoSistema) window.clearTimeout(temporizadorAvisoSistema);
    temporizadorAvisoSistema = window.setTimeout(() => aviso.classList.remove('visivel'), 3000);
}

function chavePagamentoOcorrencia(pacienteId, dataISO) {
    return `pagamento_ocorrencia_${pacienteId}_${dataISO}`;
}

function chavePagamentoConta(contaId, dataISO) {
    return `${contaId}_${dataISO}`;
}

function obterContasManuaisLocais() {
    try { return JSON.parse(localStorage.getItem(CHAVE_CONTAS_MANUAIS) || '[]'); } catch { return []; }
}

function salvarContasManuaisLocais(contas) {
    localStorage.setItem(CHAVE_CONTAS_MANUAIS, JSON.stringify(contas));
}

function obterContasManuais() {
    return contasManuaisCache || obterContasManuaisLocais();
}

function normalizarPacienteIdParaBanco(pacienteId) {
    const valor = Number(pacienteId);
    return Number.isInteger(valor) && valor > 0 ? valor : null;
}

function converterContaParaBanco(conta) {
    return {
        id: String(conta.id),
        tipo: conta.tipo,
        origem: conta.origem || null,
        paciente_id: normalizarPacienteIdParaBanco(conta.pacienteId),
        paciente_nome: conta.pacienteNome || null,
        data: conta.data,
        valor: Number(conta.valor || 0),
        categoria: conta.categoria || null,
        descricao: conta.descricao || null,
        pago: Boolean(conta.pago),
        recorrente: Boolean(conta.recorrente),
        ativo: conta.ativo !== false,
        frequencia: conta.frequencia || null,
        dia_semana: conta.diaSemana || null,
        atualizado_em: new Date().toISOString()
    };
}

function converterContaDoBanco(conta) {
    return {
        id: String(conta.id),
        tipo: conta.tipo,
        origem: conta.origem || '',
        pacienteId: conta.paciente_id == null ? '' : String(conta.paciente_id),
        pacienteNome: conta.paciente_nome || '',
        data: conta.data,
        valor: Number(conta.valor || 0),
        categoria: conta.categoria || '',
        descricao: conta.descricao || '',
        pago: Boolean(conta.pago),
        recorrente: Boolean(conta.recorrente),
        ativo: conta.ativo !== false,
        frequencia: conta.frequencia || '',
        diaSemana: conta.dia_semana || ''
    };
}

function pagamentosLocaisPorPrefixo(prefixo, padrao) {
    const pagamentos = [];
    for (let indice = 0; indice < localStorage.length; indice++) {
        const chave = localStorage.key(indice);
        if (!chave?.startsWith(prefixo)) continue;
        const correspondencia = chave.match(padrao);
        if (!correspondencia) continue;
        pagamentos.push({ referencia: correspondencia[1], data: correspondencia[2], pago: localStorage.getItem(chave) === 'true' });
    }
    return pagamentos;
}

function obterPagamentoConta(contaId, dataISO) {
    const chave = chavePagamentoConta(contaId, dataISO);
    if (Object.prototype.hasOwnProperty.call(pagamentosContasCache, chave)) return pagamentosContasCache[chave];
    return localStorage.getItem(`pagamento_conta_${contaId}_${dataISO}`) === 'true';
}

function obterPagamentoAtendimento(pacienteId, dataISO) {
    const chave = chavePagamentoOcorrencia(pacienteId, dataISO);
    if (Object.prototype.hasOwnProperty.call(pagamentosAtendimentosCache, chave)) return pagamentosAtendimentosCache[chave];
    return localStorage.getItem(chave) === 'true';
}

async function salvarPagamentoContaNoBanco(contaId, dataISO, pago) {
    const chave = chavePagamentoConta(contaId, dataISO);
    pagamentosContasCache[chave] = Boolean(pago);
    localStorage.setItem(`pagamento_conta_${contaId}_${dataISO}`, pago ? 'true' : 'false');
    if (!bancoDados) return;
    const { error } = await bancoDados.from('pagamentos_contas').upsert({
        conta_id: String(contaId), data: dataISO, pago: Boolean(pago), atualizado_em: new Date().toISOString()
    }, { onConflict: 'conta_id,data' });
    if (error) throw error;
}

async function salvarPagamentoAtendimentoNoBanco(pacienteId, dataISO, pago) {
    const chave = chavePagamentoOcorrencia(pacienteId, dataISO);
    pagamentosAtendimentosCache[chave] = Boolean(pago);
    localStorage.setItem(chave, pago ? 'true' : 'false');
    if (!bancoDados) return;
    const { error } = await bancoDados.from('pagamentos_atendimentos').upsert({
        paciente_id: normalizarPacienteIdParaBanco(pacienteId), data: dataISO, pago: Boolean(pago), atualizado_em: new Date().toISOString()
    }, { onConflict: 'paciente_id,data' });
    if (error) throw error;
}

async function removerPagamentoAtendimentoNoBanco(pacienteId, dataISO) {
    delete pagamentosAtendimentosCache[chavePagamentoOcorrencia(pacienteId, dataISO)];
    localStorage.removeItem(chavePagamentoOcorrencia(pacienteId, dataISO));
    if (!bancoDados) return;
    const { error } = await bancoDados.from('pagamentos_atendimentos')
        .delete().eq('paciente_id', normalizarPacienteIdParaBanco(pacienteId)).eq('data', dataISO);
    if (error) throw error;
}

async function sincronizarFinanceiroComBanco(forcar = false) {
    if (!bancoDados) return;
    if (sincronizacaoFinanceiraEmAndamento) return sincronizacaoFinanceiraEmAndamento;
    if (!forcar && ultimaSincronizacaoFinanceira && Date.now() - ultimaSincronizacaoFinanceira < 4000) return;

    sincronizacaoFinanceiraEmAndamento = (async () => {
        const [contasResposta, pagamentosContasResposta, pagamentosAtendimentosResposta] = await Promise.all([
            bancoDados.from('contas_financeiras').select('*').order('data'),
            bancoDados.from('pagamentos_contas').select('conta_id, data, pago'),
            bancoDados.from('pagamentos_atendimentos').select('paciente_id, data, pago')
        ]);
        if (contasResposta.error) throw contasResposta.error;
        if (pagamentosContasResposta.error) throw pagamentosContasResposta.error;
        if (pagamentosAtendimentosResposta.error) throw pagamentosAtendimentosResposta.error;

        const deveMigrarDadosLocais = localStorage.getItem(CHAVE_MIGRACAO_FINANCEIRA) !== 'true';
        let contasRemotas = contasResposta.data || [];
        const idsRemotos = new Set(contasRemotas.map(conta => String(conta.id)));
        const contasLegadas = deveMigrarDadosLocais
            ? obterContasManuaisLocais().filter(conta => conta?.id && !idsRemotos.has(String(conta.id)))
            : [];
        if (contasLegadas.length) {
            const { data, error } = await bancoDados.from('contas_financeiras')
                .upsert(contasLegadas.map(converterContaParaBanco), { onConflict: 'id' }).select();
            if (error) throw error;
            contasRemotas = contasRemotas.concat(data || []);
        }

        const pagamentosContasRemotos = pagamentosContasResposta.data || [];
        const pagamentosAtendimentosRemotos = pagamentosAtendimentosResposta.data || [];
        const chavesContasRemotas = new Set(pagamentosContasRemotos.map(item => chavePagamentoConta(item.conta_id, item.data)));
        const chavesAtendimentosRemotas = new Set(pagamentosAtendimentosRemotos.map(item => chavePagamentoOcorrencia(item.paciente_id, item.data)));
        const pagamentosContasLegados = (deveMigrarDadosLocais ? pagamentosLocaisPorPrefixo('pagamento_conta_', /^pagamento_conta_(.+)_(\d{4}-\d{2}-\d{2})$/) : [])
            .filter(item => !chavesContasRemotas.has(chavePagamentoConta(item.referencia, item.data)));
        const pagamentosAtendimentosLegados = (deveMigrarDadosLocais ? pagamentosLocaisPorPrefixo('pagamento_ocorrencia_', /^pagamento_ocorrencia_(.+)_(\d{4}-\d{2}-\d{2})$/) : [])
            .filter(item => !chavesAtendimentosRemotas.has(chavePagamentoOcorrencia(item.referencia, item.data)));

        if (pagamentosContasLegados.length) {
            const { data, error } = await bancoDados.from('pagamentos_contas').upsert(
                pagamentosContasLegados.map(item => ({ conta_id: item.referencia, data: item.data, pago: item.pago })),
                { onConflict: 'conta_id,data' }
            ).select('conta_id, data, pago');
            if (error) throw error;
            pagamentosContasRemotos.push(...(data || []));
        }
        if (pagamentosAtendimentosLegados.length) {
            const { data, error } = await bancoDados.from('pagamentos_atendimentos').upsert(
                pagamentosAtendimentosLegados.map(item => ({ paciente_id: normalizarPacienteIdParaBanco(item.referencia), data: item.data, pago: item.pago })),
                { onConflict: 'paciente_id,data' }
            ).select('paciente_id, data, pago');
            if (error) throw error;
            pagamentosAtendimentosRemotos.push(...(data || []));
        }

        contasManuaisCache = contasRemotas.map(converterContaDoBanco);
        salvarContasManuaisLocais(contasManuaisCache);
        pagamentosContasCache = {};
        pagamentosAtendimentosCache = {};
        pagamentosContasRemotos.forEach(item => pagamentosContasCache[chavePagamentoConta(item.conta_id, item.data)] = Boolean(item.pago));
        pagamentosAtendimentosRemotos.forEach(item => pagamentosAtendimentosCache[chavePagamentoOcorrencia(item.paciente_id, item.data)] = Boolean(item.pago));
        localStorage.setItem(CHAVE_MIGRACAO_FINANCEIRA, 'true');
        ultimaSincronizacaoFinanceira = Date.now();
    })().catch(erro => {
        console.error('Não foi possível sincronizar os dados financeiros.', erro);
    }).finally(() => {
        sincronizacaoFinanceiraEmAndamento = null;
    });
    return sincronizacaoFinanceiraEmAndamento;
}

async function salvarContasManuais(contas) {
    contasManuaisCache = contas;
    salvarContasManuaisLocais(contas);
    emitirAlteracaoFinanceira();
    if (!bancoDados) return;
    const { error } = await bancoDados.from('contas_financeiras')
        .upsert(contas.map(converterContaParaBanco), { onConflict: 'id' });
    if (error) {
        console.error('Não foi possível salvar a conta na nuvem.', error);
        throw error;
    }
    ultimaSincronizacaoFinanceira = Date.now();
}

function chaveProntuarioSessao(pacienteId, dataISO) {
    return `${pacienteId}_${dataISO}`;
}

function obterProntuariosSessao() {
    try { return JSON.parse(localStorage.getItem(CHAVE_PRONTUARIOS_SESSAO) || '{}'); } catch { return {}; }
}

function salvarProntuariosSessao(prontuarios) {
    localStorage.setItem(CHAVE_PRONTUARIOS_SESSAO, JSON.stringify(prontuarios));
}

function obterTituloClinicaConfigurado() {
    const tituloSalvo = String(localStorage.getItem('cfg_titulo_clinica') || '').trim();
    return !tituloSalvo || tituloSalvo === 'Clínica Integrada' ? TITULO_PADRAO_CLINICA : tituloSalvo;
}

function obterSubtituloClinicaConfigurado() {
    const subtituloSalvo = String(localStorage.getItem('cfg_subtitulo_clinica') || '').trim();
    // Atualiza somente versões anteriores do padrão. Subtítulos personalizados são preservados.
    const normalizado = subtituloSalvo.replace(/\s+/g, ' ');
    const ePadraoAntigo = [
        'Gestão de Saúde',
        'CRP - 07/42161',
        'CRP-07/42161',
        'CRP - XXX-XXX'
    ].includes(normalizado) || /^CRP\s*[-–—]?\s*07\s*\/\s*42161$/i.test(normalizado);

    if (!subtituloSalvo || ePadraoAntigo) {
        // Grava a migração para que a versão nova também prevaleça nos próximos acessos.
        localStorage.setItem('cfg_subtitulo_clinica', SUBTITULO_PADRAO_CLINICA);
        return SUBTITULO_PADRAO_CLINICA;
    }
    return subtituloSalvo;
}

function criarOcorrenciaDeContaRecorrente(regra, dataISO) {
    return {
        ...regra,
        id: `${regra.id}_${dataISO}`,
        contaId: regra.id,
        data: dataISO,
        recorrente: true,
        chavePagamento: `pagamento_conta_${regra.id}_${dataISO}`,
        pago: obterPagamentoConta(regra.id, dataISO)
    };
}

// Quando há uma agenda disponível, a recorrência financeira acompanha as sessões
// reais do paciente (inclusive uma sessão reagendada), e não apenas o calendário.
// Assim, "esta data e todas as sessões seguintes" aparece em cada atendimento futuro.
// A partir de 01/10/2026 não há mais sublocações na agenda nem no financeiro.
function sublocacaoDescontinuada(conta, dataOcorrencia = conta?.data) {
    if (String(dataOcorrencia || '') < '2026-10-01') return false;
    const categoria = String(conta?.categoria || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const descricao = String(conta?.descricao || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    return categoria === 'sublocacao' || descricao === 'sublocacao';
}

function dataCorrespondeRecorrenciaMensal(data, inicioISO) {
    const inicial = criarDataLocal(inicioISO);
    if (!inicial || data < inicial) return false;
    const ultimoDiaMes = new Date(data.getFullYear(), data.getMonth() + 1, 0).getDate();
    return data.getDate() === Math.min(inicial.getDate(), ultimoDiaMes);
}

function grupoRecorrenciaManual(conta) {
    return conta?.origem && String(conta.origem).startsWith('recorrencia_manual_')
        ? String(conta.origem) : (conta?.recorrente && conta?.frequencia === 'MensalCalendario' ? 'recorrencia_manual_' + conta.id : '');
}
function proximaRegraFinanceira(regra, regras) {
    const grupo = grupoRecorrenciaManual(regra);
    return regras.filter(item => item.id !== regra.id && item.data > regra.data &&
        (grupo ? grupoRecorrenciaManual(item) === grupo : (regra.pacienteId && String(item.pacienteId) === String(regra.pacienteId))))
        .sort((a, b) => a.data.localeCompare(b.data))[0];
}

function contasNoPeriodo(tipo, inicio, fim, baseFinanceira = null) {
    const inicioISO = formatarDataISO(inicio);
    const fimISO = formatarDataISO(fim);
    const contas = obterContasManuais();
    const contasPontuais = contas.filter(conta => conta.tipo === tipo && !conta.recorrente && conta.ativo !== false && conta.data >= inicioISO && conta.data <= fimISO);
    const regras = contas.filter(conta => conta.tipo === tipo && conta.recorrente && conta.data <= fimISO);
    const contasRecorrentes = [];
    const regrasProcessadasPelaAgenda = new Set();
    const possuiContaPontualNaData = (regra, dataISO) => contas.some(conta =>
        !conta.recorrente
        && conta.tipo === tipo
        && conta.origem === chaveOrigemContaPagar(regra.pacienteId, dataISO)
    );

    if (baseFinanceira?.pacientes && baseFinanceira?.planos && baseFinanceira?.agendamentos) {
        const pacientesAtivos = new Set(
            baseFinanceira.pacientes
                .filter(paciente => !statusPacienteEhInativo(paciente))
                .map(paciente => String(paciente.id))
        );
        const sessoesDoPeriodo = montarOcorrenciasFinanceiras(baseFinanceira, inicio, fim, '', true);

        regras.forEach(regra => {
            const pacienteId = regra.pacienteId == null ? '' : String(regra.pacienteId);
            if (!pacienteId || !baseFinanceira.pacientes.some(p => String(p.id) === pacienteId)) return;

            // Uma regra posterior do mesmo paciente passa a valer no lugar da anterior.
            const proximaRegra = proximaRegraFinanceira(regra, regras);
            const limiteISO = proximaRegra
                ? formatarDataISO(adicionarDias(criarDataLocal(proximaRegra.data), -1))
                : fimISO;
            if (!regra.ativo || limiteISO < inicioISO) {
                regrasProcessadasPelaAgenda.add(regra.id);
                return;
            }

            sessoesDoPeriodo
                .filter(sessao => String(sessao.pacienteId) === pacienteId
                    && sessao.dataISO >= regra.data
                    && sessao.dataISO <= limiteISO)
                .forEach(sessao => {
                    if (!possuiContaPontualNaData(regra, sessao.dataISO)) {
                        contasRecorrentes.push(criarOcorrenciaDeContaRecorrente(regra, sessao.dataISO));
                    }
                });
            regrasProcessadasPelaAgenda.add(regra.id);
        });
    }

    regras.forEach(regra => {
        if (regrasProcessadasPelaAgenda.has(regra.id)) return;
        const proximaRegra = proximaRegraFinanceira(regra, regras);
        const limiteISO = proximaRegra ? formatarDataISO(adicionarDias(criarDataLocal(proximaRegra.data), -1)) : fimISO;
        if (!regra.ativo || limiteISO < inicioISO) return;
        const inicioRegra = criarDataLocal(regra.data);
        const limite = criarDataLocal(limiteISO);
        const primeiroDia = criarDataLocal(inicioISO) > inicioRegra ? criarDataLocal(inicioISO) : inicioRegra;
        const totalDias = Math.round((limite.getTime() - primeiroDia.getTime()) / (1000 * 60 * 60 * 24));

        for (let i = 0; i <= totalDias; i++) {
            const dataFoco = adicionarDias(primeiroDia, i);
            const dataISO = formatarDataISO(dataFoco);
            if (regra.frequencia === 'MensalCalendario'
                ? !dataCorrespondeRecorrenciaMensal(dataFoco, regra.data)
                : !checarDataCorrespondeAoPlano(dataFoco, regra.data, regra.diaSemana, regra.frequencia)) continue;
            if (possuiContaPontualNaData(regra, dataISO)) continue;
            contasRecorrentes.push(criarOcorrenciaDeContaRecorrente(regra, dataISO));
        }
    });
    return contasPontuais.concat(contasRecorrentes).filter(conta => !sublocacaoDescontinuada(conta)).sort((a, b) => a.data.localeCompare(b.data));
}

function normalizarNomePacienteFinanceiro(nome) {
    return String(nome || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLocaleLowerCase('pt-BR');
}

// Registros antigos podem trazer o vínculo como "Inativo (Arquivado)", com
// espaços ou diferença de maiúsculas. Todos devem ser tratados como inativos.
function statusPacienteEhInativo(pacienteOuStatus) {
    const status = typeof pacienteOuStatus === 'object'
        ? pacienteOuStatus?.status
        : pacienteOuStatus;
    return String(status || '').trim().toLocaleLowerCase('pt-BR').startsWith('inativo');
}

function obterPacienteIdDaOrigemFinanceira(conta) {
    const origem = String(conta?.origem || '');
    return origem.match(/^ocorrencia_(\d+)_\d{4}-\d{2}-\d{2}$/)?.[1] || '';
}

// Preserva cobranças anteriores de inativos, sem gerar cobranças futuras.
function filtrarContasDePacientesAtivos(contas, baseFinanceira) {
    if (!baseFinanceira?.pacientes) return contas;
    const porId = new Map(baseFinanceira.pacientes.map(p => [String(p.id), p]));
    const porNome = new Map(baseFinanceira.pacientes.filter(p => p.nome)
        .map(p => [normalizarNomePacienteFinanceiro(p.nome), p]));
    const hojeISO = formatarDataISO(normalizarData(new Date()));
    return contas.filter(conta => {
        const id = String(conta?.pacienteId || obterPacienteIdDaOrigemFinanceira(conta) || '');
        const nome = normalizarNomePacienteFinanceiro(conta?.pacienteNome);
        const paciente = id ? porId.get(id) : (nome ? porNome.get(nome) : null);
        if (!paciente) return !id && !nome;
        return !statusPacienteEhInativo(paciente) || String(conta.data || '') < hojeISO;
    });
}

// Relatórios são históricos: um paciente arquivado continua aparecendo apenas
// nos lançamentos anteriores ao dia atual, sem voltar a compor projeções futuras.
function filtrarContasParaRelatorio(contas, baseFinanceira) {
    if (!baseFinanceira?.pacientes) return contas;
    const pacientesPorId = new Map(baseFinanceira.pacientes.map(paciente => [String(paciente.id), paciente]));
    const hojeISO = formatarDataISO(normalizarData(new Date()));
    return contas.filter(conta => {
        const pacienteIdInformado = conta?.pacienteId == null || conta.pacienteId === '' ? '' : String(conta.pacienteId);
        const pacienteId = pacienteIdInformado || obterPacienteIdDaOrigemFinanceira(conta);
        if (!pacienteId) return true;
        const paciente = pacientesPorId.get(pacienteId);
        if (!paciente) return false;
        return !statusPacienteEhInativo(paciente) || String(conta.data || '') < hojeISO;
    });
}

function totalizarContas(contas, somenteEmAberto = false) {
    return contas.filter(conta => !somenteEmAberto || !conta.pago).reduce((total, conta) => total + Number(conta.valor || 0), 0);
}

function carregarStatusPagamentoOcorrencia(pacienteId, dataISO) {
    const campoPago = document.getElementById('valorOcorrenciaPago');
    if (!campoPago) return;
    campoPago.checked = pacienteId && dataISO ? obterPagamentoAtendimento(pacienteId, dataISO) : false;
}

async function salvarStatusPagamentoOcorrencia(pacienteId, dataISO) {
    const campoPago = document.getElementById('valorOcorrenciaPago');
    if (!campoPago || !pacienteId || !dataISO) return;
    await salvarPagamentoAtendimentoNoBanco(pacienteId, dataISO, campoPago.checked);
    emitirAlteracaoFinanceira();
}

function formatarDataISO(data) {
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
}

function criarDataLocal(dataISO) {
    if (!dataISO) return null;
    const partes = dataISO.split('-');
    if (partes.length !== 3) return null;
    const data = new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));
    return isNaN(data.getTime()) ? null : data;
}

function adicionarDias(data, dias) {
    const novaData = new Date(data.getFullYear(), data.getMonth(), data.getDate());
    novaData.setDate(novaData.getDate() + dias);
    return novaData;
}

function normalizarData(data) {
    const novaData = new Date(data.getFullYear(), data.getMonth(), data.getDate());
    novaData.setHours(0, 0, 0, 0);
    return novaData;
}

function formatarDataBR(data) {
    return `${String(data.getDate()).padStart(2, '0')}/${String(data.getMonth() + 1).padStart(2, '0')}/${data.getFullYear()}`;
}

function formatarMoeda(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function converterTextoMoedaParaNumero(valor) {
    const texto = String(valor ?? '').replace(/[^0-9,.-]/g, '');
    const numeroNormalizado = texto.includes(',')
        ? texto.replace(/\./g, '').replace(',', '.')
        : texto;
    return Number(numeroNormalizado) || 0;
}

function escaparHTML(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, caractere => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[caractere]);
}

function obterPeriodoMesAtual() {
    const hoje = new Date();
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    const fim = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);
    return { inicio, fim };
}

function inicioDaSemana(data) {
    const dataNormalizada = normalizarData(data);
    const deslocamento = dataNormalizada.getDay() === 0 ? -6 : 1 - dataNormalizada.getDay();
    return adicionarDias(dataNormalizada, deslocamento);
}

function obterPeriodoFiltroAgenda() {
    return filtroAgendaAtivo ? {
        inicio: criarDataLocal(filtroAgendaAtivo.inicio),
        fim: criarDataLocal(filtroAgendaAtivo.fim)
    } : null;
}

function obterPeriodoFinanceiroDashboard() {
    return obterPeriodoFiltroAgenda() || obterPeriodoMesAtual();
}

function montarControlesFiltroAgenda() {
    const inicio = filtroAgendaAtivo?.inicio || '';
    const fim = filtroAgendaAtivo?.fim || '';
    return `
        <div class="filtros-agenda" aria-label="Consultar período da agenda">
            <label class="sr-only" for="filtroAgendaInicio">Data inicial da agenda</label>
            <input id="filtroAgendaInicio" type="date" value="${inicio}" title="Data inicial">
            <span class="filtros-agenda-separador">a</span>
            <label class="sr-only" for="filtroAgendaFim">Data final da agenda</label>
            <input id="filtroAgendaFim" type="date" value="${fim}" title="Data final">
            <button type="button" onclick="aplicarFiltroAgenda()" style="background:#2563eb;color:white;border:1px solid #578af5;border-radius:5px;min-height:25px;padding:3px 10px;cursor:pointer;font-weight:600" title="Pesquisar somente após informar as duas datas">Consultar</button>
            <button type="button" class="btn-limpar-filtro-agenda" title="Voltar para a semana atual" aria-label="Voltar para a semana atual" onclick="limparFiltroAgenda()">×</button>
        </div>
    `;
}

function aplicarFiltroAgenda() {
    const inicio = criarDataLocal(document.getElementById('filtroAgendaInicio')?.value);
    const fim = criarDataLocal(document.getElementById('filtroAgendaFim')?.value);
    // Nunca iniciar a pesquisa enquanto o usuário estiver preenchendo as datas.
    if (!inicio || !fim) {
        alert('Informe a data inicial e a data final antes de consultar.');
        return;
    }

    const periodoOrdenado = inicio <= fim ? { inicio, fim } : { inicio: fim, fim: inicio };
    filtroAgendaAtivo = {
        inicio: formatarDataISO(periodoOrdenado.inicio),
        fim: formatarDataISO(periodoOrdenado.fim)
    };
    carregarAgendaSemanal();
    atualizarIndicadoresFinanceirosDashboard();
}
window.aplicarFiltroAgenda = aplicarFiltroAgenda;

function limparFiltroAgenda() {
    filtroAgendaAtivo = null;
    carregarAgendaSemanal();
    atualizarIndicadoresFinanceirosDashboard();
}
window.limparFiltroAgenda = limparFiltroAgenda;

function alternarSubmenuPacientes() {
    const sub = document.getElementById('submenuPacientes');
    if (sub) sub.style.display = (sub.style.display === 'flex') ? 'none' : 'flex';
}
window.alternarSubmenuPacientes = alternarSubmenuPacientes;

function fecharSubmenusNavegacao(excetoId = '') {
    ['submenuFinanceiro', 'submenuRelatorios', 'submenuTestePsicologico', 'submenuDocumentos'].forEach(id => {
        if (id !== excetoId) document.getElementById(id)?.classList.remove('aberto');
    });
}

function alternarSubmenuFinanceiro() {
    const submenu = document.getElementById('submenuFinanceiro');
    fecharSubmenusNavegacao('submenuFinanceiro');
    submenu?.classList.toggle('aberto');
}
window.alternarSubmenuFinanceiro = alternarSubmenuFinanceiro;

function alternarSubmenuRelatorios() {
    const submenu = document.getElementById('submenuRelatorios');
    fecharSubmenusNavegacao('submenuRelatorios');
    submenu?.classList.toggle('aberto');
}
window.alternarSubmenuRelatorios = alternarSubmenuRelatorios;

function alternarSubmenuTestePsicologico() {
    const submenu = document.getElementById('submenuTestePsicologico');
    fecharSubmenusNavegacao('submenuTestePsicologico');
    submenu?.classList.toggle('aberto');
}
window.alternarSubmenuTestePsicologico = alternarSubmenuTestePsicologico;

function alternarSubmenuDocumentos() {
    const submenu = document.getElementById('submenuDocumentos');
    fecharSubmenusNavegacao('submenuDocumentos');
    submenu?.classList.toggle('aberto');
}
window.alternarSubmenuDocumentos = alternarSubmenuDocumentos;

function carregarTermoCompromisso() {
    const frame = document.getElementById('frameTermoCompromisso');
    if (frame && frame.dataset.carregado !== 'true') {
        frame.src = URL_TERMO_COMPROMISSO;
        frame.dataset.carregado = 'true';
    }
}

function abrirTermoCompromisso() {
    mostrarTela('documentos');
    carregarTermoCompromisso();
}
window.abrirTermoCompromisso = abrirTermoCompromisso;

function abrirHistoricoLogs() {
    mostrarTela('consultaLogs');
    carregarHistoricoLogs();
}
window.abrirHistoricoLogs = abrirHistoricoLogs;

function obterLogsLocais() {
    try {
        const dados = JSON.parse(localStorage.getItem(CHAVE_LOGS_LOCAIS) || '[]');
        return Array.isArray(dados) ? dados : [];
    } catch (_) {
        return [];
    }
}

function salvarLogLocal(registro) {
    const logs = obterLogsLocais();
    logs.unshift(registro);
    localStorage.setItem(CHAVE_LOGS_LOCAIS, JSON.stringify(logs.slice(0, 300)));
}

async function obterNomePacienteParaLog(pacienteId) {
    if (!pacienteId || !bancoDados) return '';
    try {
        const { data, error } = await bancoDados.from('pacientes').select('nome').eq('id', pacienteId);
        if (error) throw error;
        return data?.[0]?.nome || '';
    } catch (_) {
        return '';
    }
}

async function registrarLogSistema(evento) {
    const registro = {
        criado_em: new Date().toISOString(),
        acao: evento.acao || 'Alteração registrada',
        entidade: evento.entidade || 'sistema',
        entidade_id: String(evento.entidadeId || ''),
        paciente_id: evento.pacienteId || null,
        paciente_nome: evento.pacienteNome || '',
        detalhes: evento.detalhes || '',
        dados_antes: evento.dadosAntes || null,
        dados_depois: evento.dadosDepois || null
    };
    salvarLogLocal(registro);
    if (!bancoDados) return;
    try {
        const { error } = await bancoDados.from('logs_sistema').insert([registro]);
        if (error) throw error;
    } catch (erro) {
        // O registro local evita perder o evento no dispositivo enquanto a tabela
        // de logs ainda não foi criada no Supabase.
        console.warn('Histórico remoto ainda não disponível.', erro);
    }
}

async function preencherFiltroPacientesLogs() {
    const select = document.getElementById('logPaciente');
    if (!select || !bancoDados) return;
    const valorSelecionado = select.value;
    const { data, error } = await bancoDados.from('pacientes').select('id, nome, status').order('nome');
    if (error) throw error;
    select.innerHTML = '<option value="">Todos os pacientes</option>' + (data || []).map(paciente => {
        const sufixo = statusPacienteEhInativo(paciente) ? ' (Inativo)' : '';
        return `<option value="${paciente.id}">${escaparHTML((paciente.nome || 'Paciente sem nome') + sufixo)}</option>`;
    }).join('');
    select.value = valorSelecionado;
}

function mostrarResultadoLogs(logs, mensagem = '') {
    const resultado = document.getElementById('resultadoLogs');
    if (!resultado) return;
    if (!logs.length) {
        resultado.innerHTML = mensagem || 'Nenhum log encontrado para os filtros selecionados.';
        return;
    }
    resultado.innerHTML = `${mensagem ? `<p class="mensagem-logs">${escaparHTML(mensagem)}</p>` : ''}
        <table class="tabela-relatorio tabela-logs"><thead><tr><th>Data e hora</th><th>Ação</th><th>Paciente</th><th>Detalhes</th></tr></thead><tbody>
        ${logs.map(log => {
            const quando = log.criado_em ? new Date(log.criado_em).toLocaleString('pt-BR') : '--';
            const detalhes = log.entidade === 'agendamento' && log.dados_antes && log.dados_depois
                ? detalhesAlteracaoAgendamento(log.dados_antes, log.dados_depois, log.dados_depois.escopo || 'somente')
                : (log.detalhes || '—');
            return `<tr><td data-label="Data e hora">${escaparHTML(quando)}</td><td data-label="Ação">${escaparHTML(log.acao || '')}</td><td data-label="Paciente">${escaparHTML(log.paciente_nome || '—')}</td><td data-label="Detalhes">${escaparHTML(detalhes)}</td></tr>`;
        }).join('')}</tbody></table>`;
}

async function carregarHistoricoLogs() {
    const inicioInput = document.getElementById('logInicio');
    const fimInput = document.getElementById('logFim');
    const pacienteInput = document.getElementById('logPaciente');
    const resultado = document.getElementById('resultadoLogs');
    if (!inicioInput || !fimInput || !pacienteInput || !resultado) return;
    const periodo = obterPeriodoMesAtual();
    if (!inicioInput.value) inicioInput.value = formatarDataISO(periodo.inicio);
    if (!fimInput.value) fimInput.value = formatarDataISO(periodo.fim);
    resultado.innerHTML = 'Carregando histórico...';

    try {
        await preencherFiltroPacientesLogs();
        const inicio = criarDataLocal(inicioInput.value);
        const fim = criarDataLocal(fimInput.value);
        if (!inicio || !fim) throw new Error('Informe um período válido.');
        const inicioOrdenado = inicio <= fim ? inicio : fim;
        const fimOrdenado = inicio <= fim ? fim : inicio;
        inicioInput.value = formatarDataISO(inicioOrdenado);
        fimInput.value = formatarDataISO(fimOrdenado);
        const proximoDia = adicionarDias(fimOrdenado, 1);
        let consulta = bancoDados.from('logs_sistema')
            .select('id, criado_em, acao, entidade, entidade_id, paciente_id, paciente_nome, detalhes, dados_antes, dados_depois')
            .gte('criado_em', `${formatarDataISO(inicioOrdenado)}T00:00:00`)
            .lt('criado_em', `${formatarDataISO(proximoDia)}T00:00:00`)
            .order('criado_em', { ascending: false })
            .limit(500);
        if (pacienteInput.value) consulta = consulta.eq('paciente_id', pacienteInput.value);
        const { data, error } = await consulta;
        if (error) throw error;
        mostrarResultadoLogs(data || []);
    } catch (erro) {
        console.warn('Não foi possível carregar o histórico remoto.', erro);
        const logsLocais = obterLogsLocais().filter(log => {
            const dataLog = String(log.criado_em || '').slice(0, 10);
            return dataLog >= inicioInput.value && dataLog <= fimInput.value
                && (!pacienteInput.value || String(log.paciente_id || '') === String(pacienteInput.value));
        });
        const tabelaNaoConfigurada = String(erro?.code || '') === '42P01' || String(erro?.code || '') === 'PGRST205';
        const mensagem = tabelaNaoConfigurada
            ? 'O histórico remoto ainda precisa ser ativado no Supabase com o arquivo supabase-logs.sql. Os eventos deste dispositivo aparecem abaixo quando existirem.'
            : 'Não foi possível consultar o histórico remoto. Exibindo os eventos guardados neste dispositivo.';
        mostrarResultadoLogs(logsLocais, mensagem);
    }
}

function acionarMenuNovoPaciente() {
    idPacienteEditando = null;
    mostrarTela('novoPaciente');
}
window.acionarMenuNovoPaciente = acionarMenuNovoPaciente;

function estaEmModoMobile() {
    return Boolean(window.matchMedia?.('(max-width: 760px)').matches);
}

function prepararHistoricoMobile() {
    if (!estaEmModoMobile() || historicoMobilePreparado) return;

    if (!history.state?.agendaPsicologa) {
        history.replaceState({ agendaPsicologa: true, tela: 'dashboard', raiz: true }, '', window.location.href);
        // Mantém uma entrada interna antes da página para que o botão Voltar não feche o site.
        history.pushState({ agendaPsicologa: true, tela: 'dashboard', protecao: true }, '', window.location.href);
    }
    historicoMobilePreparado = true;
}

function registrarTelaNoHistorico(nomeTela) {
    if (!estaEmModoMobile()) return;
    prepararHistoricoMobile();
    if (history.state?.agendaPsicologa && history.state.tela === nomeTela) return;
    history.pushState({ agendaPsicologa: true, tela: nomeTela }, '', window.location.href);
}

function mostrarTela(nomeTela, opcoes = {}) {
    if (!agendaSessaoAtiva) return;
    const telaAlvo = document.getElementById(nomeTela);
    if (!telaAlvo) return;

    fecharMenuMobile();
    document.querySelectorAll('.tela').forEach(tela => tela.style.display = 'none');
    telaAlvo.style.display = 'block';
    telaAtual = nomeTela;
    if (opcoes.registrarHistorico !== false) registrarTelaNoHistorico(nomeTela);

    const sidePerfil = document.getElementById('sidebar-agenda-paciente');
    if (sidePerfil) sidePerfil.style.display = 'none';

    const btnExcluirForm = document.getElementById('btnExcluirPacienteForm');
    if (btnExcluirForm) {
        btnExcluirForm.style.display = (nomeTela === 'novoPaciente' && idPacienteEditando) ? 'inline-block' : 'none';
    }
    const btnFecharPerfil = document.getElementById('btnFecharPerfilPaciente');
    if (btnFecharPerfil) {
        btnFecharPerfil.style.display = (nomeTela === 'novoPaciente' && idPacienteEditando) ? 'inline-flex' : 'none';
    }

    const titulosModulos = {
        'dashboard': 'Agenda',
        'indicadores': 'Indicadores Estratégicos',
        'avaliacoesPsicologicas': 'Avaliações Psicológicas · YSQ-S3',
        'agendaLivre': 'Agenda Livre',
        'pacientes': 'Pacientes',
        'relatorios': 'Relatórios',
        'historicoAgendamentos': 'Histórico de Agendamentos',
        'consultaLogs': 'Consulta de Logs',
        'contasReceber': 'Contas a Receber',
        'contasPagar': 'Contas a Pagar',
        'documentos': 'Documentos',
        'novoPaciente': idPacienteEditando ? 'Perfil e Histórico Clínico' : 'Cadastro de Novo Paciente',
        'configuracoes': 'Configurações do Sistema'
    };

    const elTituloSecao = document.getElementById('tituloSecao');
    if (elTituloSecao) elTituloSecao.innerText = titulosModulos[nomeTela] || 'Painel';

    switch (nomeTela) {
        case 'dashboard':
            atualizarDashboard();
            carregarAgendaSemanal();
            break;
        case 'indicadores':
            carregarIndicadoresEstrategicos();
            break;
        case 'agendaLivre':
            renderizarAgendaLivre();
            break;
        case 'pacientes':
            carregarPacientes();
            break;
        case 'relatorios':
            carregarTelaRelatorios();
            break;
        case 'historicoAgendamentos':
            carregarTelaHistoricoAgendamentos();
            break;
        case 'consultaLogs':
            carregarHistoricoLogs();
            break;
        case 'contasReceber':
            carregarTelaContas('receber');
            break;
        case 'contasPagar':
            carregarTelaContas('pagar');
            break;
        case 'novoPaciente':
            if (!idPacienteEditando) {
                document.getElementById('formPaciente')?.reset();
                if (document.getElementById('statusVinculo')) document.getElementById('statusVinculo').value = 'Ativo';
                const elDia = document.getElementById('diaSemana');
                if (elDia) elDia.value = 'Segunda';
                configurarPeriodoPadraoSidebar();
                renderizarSidebarCalendarioPaciente(null);
            }
            break;
        case 'configuracoes':
            carregarConfiguracoesCampos();
            break;
        case 'avaliacoesPsicologicas': {
            const frame = document.getElementById('frameYSQS3');
            if (frame && !frame.hasAttribute('src')) frame.src = frame.dataset.src;
            break;
        }
        case 'documentos':
            carregarTermoCompromisso();
            break;
    }
}
window.mostrarTela = mostrarTela;

function atualizarTelasFinanceirasAbertas() {
    if (!agendaSessaoAtiva) return;
    if (telaAtual === 'dashboard') {
        atualizarIndicadoresFinanceirosDashboard();
    } else if (telaAtual === 'indicadores') {
        carregarIndicadoresEstrategicos();
    } else if (telaAtual === 'relatorios') {
        gerarRelatorioFinanceiro();
    } else if (telaAtual === 'contasReceber') {
        carregarTelaContas('receber');
    } else if (telaAtual === 'contasPagar') {
        carregarTelaContas('pagar');
    } else if (telaAtual === 'novoPaciente' && idPacienteEditando) {
        renderizarSidebarCalendarioPaciente(idPacienteEditando, true);
    }
}

// Nas atualizações periódicas, preservamos o último resultado visível até a
// resposta nova estar pronta. Assim a consulta não parece "sumir" a cada ciclo.
function iniciarAtualizacaoSemApagar(container, mensagemInicial) {
    if (!container) return false;
    const possuiConteudoAnterior = container.dataset.conteudoCarregado === 'true';
    container.setAttribute('aria-busy', 'true');
    if (possuiConteudoAnterior) {
        container.classList.add('atualizando-em-segundo-plano');
    } else {
        container.innerHTML = mensagemInicial;
    }
    return possuiConteudoAnterior;
}

function concluirAtualizacaoSemApagar(container) {
    if (!container) return;
    container.dataset.conteudoCarregado = 'true';
    container.removeAttribute('aria-busy');
    container.classList.remove('atualizando-em-segundo-plano');
}

function encerrarAtualizacaoSemApagar(container) {
    if (!container) return;
    container.removeAttribute('aria-busy');
    container.classList.remove('atualizando-em-segundo-plano');
}

function emitirAlteracaoFinanceira() {
    try { canalFinanceiro?.postMessage({ tipo: 'financeiro-atualizado', em: Date.now() }); } catch (erro) { console.warn(erro); }
    atualizarTelasFinanceirasAbertas();
}

function iniciarVerificacaoFinanceiraPeriodica() {
    if (verificacaoFinanceiraIniciada) return;
    verificacaoFinanceiraIniciada = true;
    window.setInterval(async () => {
        if (document.hidden || !agendaSessaoAtiva) return;
        await sincronizarFinanceiroComBanco(true);
        atualizarTelasFinanceirasAbertas();
    }, 12000);
}

function fecharPerfilPaciente() {
    idPacienteEditando = null;
    mostrarTela('pacientes');
}
window.fecharPerfilPaciente = fecharPerfilPaciente;

function alternarMenuMobile() {
    document.body.classList.toggle('menu-mobile-aberto');
}
window.alternarMenuMobile = alternarMenuMobile;

function fecharMenuMobile() {
    document.body.classList.remove('menu-mobile-aberto');
}
window.fecharMenuMobile = fecharMenuMobile;


function iniciarAgendaAutenticada(user) {
    if (agendaSessaoAtiva || user?.id !== AGENDA_USUARIO_AUTORIZADO) return;
    agendaSessaoAtiva = true;
    document.getElementById('agendaLogin').hidden = true;
    document.getElementById('agendaSenha').value = '';
    document.documentElement.classList.add('agenda-autenticada');
    prepararHistoricoMobile();
    aplicarConfiguracoesVisuais();
    iniciarTelaAbertura();
    const telaDoHistorico = history.state?.agendaPsicologa ? history.state.tela : 'dashboard';
    mostrarTela(document.getElementById(telaDoHistorico) ? telaDoHistorico : 'dashboard', { registrarHistorico: false });
    sincronizarFinanceiroComBanco(true).then(() => atualizarTelasFinanceirasAbertas());
    iniciarVerificacaoFinanceiraPeriodica();
}

function bloquearAgenda() {
    agendaSessaoAtiva = false;
    document.documentElement.classList.remove('agenda-autenticada');
    document.getElementById('agendaLogin').hidden = false;
}

async function sairDaAgenda() {
    if (agendaSaindo) return;
    agendaSaindo = true;
    bloquearAgenda();
    document.getElementById('agendaEntrar').disabled = true;
    document.getElementById('agendaLoginEstado').textContent = 'Encerrando sessão...';
    try { await bancoDados.auth.signOut({scope:'local'}); }
    catch (erro) { console.warn('Não foi possível encerrar a sessão remota.', erro); }
    finally {
        try { sessionStorage.removeItem(AGENDA_AUTH_STORAGE); } catch (_) {}
        // Limpa toda a interface carregada, sem apagar cadastros ou dados locais da agenda.
        location.reload();
    }
}

async function inicializarLoginAgenda() {
    const form = document.getElementById('agendaLoginForm');
    const email = document.getElementById('agendaEmail');
    const senha = document.getElementById('agendaSenha');
    const entrar = document.getElementById('agendaEntrar');
    const status = document.getElementById('agendaLoginEstado');
    const mostrar = document.getElementById('agendaMostrarSenha');

    mostrar.addEventListener('click', () => {
        const visivel = senha.type === 'password';
        senha.type = visivel ? 'text' : 'password';
        mostrar.textContent = visivel ? 'Ocultar' : 'Mostrar';
        mostrar.setAttribute('aria-pressed', String(visivel));
    });
    document.getElementById('agendaSair').addEventListener('click', sairDaAgenda);
    if (!bancoDados) {
        status.textContent = 'Não foi possível conectar ao serviço de login. Recarregue a página.';
        return;
    }

    bancoDados.auth.onAuthStateChange((evento, sessao) => {
        if (agendaSessaoAtiva && (evento === 'SIGNED_OUT' || !sessao || sessao.user?.id !== AGENDA_USUARIO_AUTORIZADO)) {
            bloquearAgenda();
            if (!agendaSaindo) location.reload();
        }
    });

    form.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (entrar.disabled || agendaSessaoAtiva) return;
        entrar.disabled = true;
        status.textContent = 'Entrando...';
        try {
            const { data, error } = await bancoDados.auth.signInWithPassword({email:email.value.trim(), password:senha.value});
            if (error || !data.session || data.user?.id !== AGENDA_USUARIO_AUTORIZADO) {
                if (data?.session) await bancoDados.auth.signOut({scope:'local'});
                status.textContent = 'E-mail ou senha inválidos, ou acesso não autorizado.';
                senha.value = '';
                senha.focus();
                return;
            }
            status.textContent = '';
            iniciarAgendaAutenticada(data.user);
        } catch (erro) {
            status.textContent = 'Não foi possível entrar. Verifique sua conexão e tente novamente.';
        } finally {
            entrar.disabled = false;
        }
    });

    try {
        const {data, error} = await bancoDados.auth.getSession();
        if (!error && data.session) {
            const resultado = await bancoDados.auth.getUser();
            if (!resultado.error && resultado.data.user?.id === AGENDA_USUARIO_AUTORIZADO) {
                iniciarAgendaAutenticada(resultado.data.user);
                return;
            }
            await bancoDados.auth.signOut({scope:'local'});
        }
        status.textContent = '';
    } catch (erro) {
        status.textContent = 'Não foi possível verificar a sessão. Tente entrar novamente.';
    } finally {
        entrar.disabled = false;
    }
}

window.addEventListener('load', inicializarLoginAgenda);

window.addEventListener('popstate', evento => {
    if (!agendaSessaoAtiva || !estaEmModoMobile()) return;
    const estado = evento.state;
    if (!estado?.agendaPsicologa) return;

    mostrarTela(document.getElementById(estado.tela) ? estado.tela : 'dashboard', { registrarHistorico: false });
    if (estado.raiz) {
        history.pushState({ agendaPsicologa: true, tela: 'dashboard', protecao: true }, '', window.location.href);
    }
});

window.addEventListener('storage', evento => {
    if (evento.key === CHAVE_CONTAS_MANUAIS || evento.key?.startsWith('pagamento_')) {
        atualizarTelasFinanceirasAbertas();
    }
});

canalFinanceiro?.addEventListener('message', () => atualizarTelasFinanceirasAbertas());

document.addEventListener('visibilitychange', () => {
    if (agendaSessaoAtiva && !document.hidden) {
        sincronizarFinanceiroComBanco(true).then(() => atualizarTelasFinanceirasAbertas());
    }
});

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btnSalvarPaciente')?.addEventListener('click', salvarPaciente);
    document.getElementById('btnSalvarConfiguracoes')?.addEventListener('click', salvarConfiguracoes);
    document.getElementById('btnAplicarPeriodoPaciente')?.addEventListener('click', () => renderizarSidebarCalendarioPaciente(idPacienteEditando, true));
    document.getElementById('btnExportarRelatorio')?.addEventListener('click', exportarRelatorioFinanceiro);
    document.getElementById('btnExportarExcelRelatorio')?.addEventListener('click', exportarRelatorioExcel);
    document.getElementById('btnEnviarWhatsAppRelatorio')?.addEventListener('click', enviarRelatorioViaWhatsApp);
    document.getElementById('btnConsultarHistoricoAgendamentos')?.addEventListener('click', gerarHistoricoAgendamentos);
    document.getElementById('btnExportarPdfHistoricoAgendamentos')?.addEventListener('click', exportarPdfHistoricoAgendamentos);
    document.getElementById('btnExportarExcelHistoricoAgendamentos')?.addEventListener('click', exportarExcelHistoricoAgendamentos);
    document.getElementById('btnEnviarWhatsAppHistoricoAgendamentos')?.addEventListener('click', enviarHistoricoAgendamentosViaWhatsApp);
    document.getElementById('btnConsultarLogs')?.addEventListener('click', carregarHistoricoLogs);
    document.getElementById('filtroReceberPaciente')?.addEventListener('change', () => carregarTelaContas('receber'));
    ['tipoRelatorio', 'filtroPacienteRelatorio', 'filtroStatusAtendimentoRelatorio', 'filtroPagamentoRelatorio', 'dataInicioRelatorio', 'dataFimRelatorio'].forEach(campoId => {
        document.getElementById(campoId)?.addEventListener('change', gerarRelatorioFinanceiro);
    });
    document.getElementById('arquivosProntuarioSessao')?.addEventListener('change', atualizarArquivosProntuarioSelecionados);
    document.getElementById('btnDitadoProntuario')?.addEventListener('click', alternarDitadoProntuario);
    document.getElementById('pesquisaPacientes')?.addEventListener('input', () => {
        atualizarBotaoLimparPesquisaPacientes();
        renderizarListaPacientes();
    });

    document.getElementById('dataInicial')?.addEventListener('change', () => {
        atualizarDiaSemanaAutomatico();
        // A alteração do plano não pode trocar as datas que a profissional filtrou.
        renderizarSidebarCalendarioPaciente(idPacienteEditando, true);
    });

    ['frequencia', 'horario', 'modalidade', 'valor'].forEach(campoId => {
        document.getElementById(campoId)?.addEventListener('change', () => {
            renderizarSidebarCalendarioPaciente(idPacienteEditando, true);
        });
    });

    document.getElementById('cfgLogoFile')?.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(evt) {
                uploadLogoBase64 = evt.target.result;
                const urlInput = document.getElementById('cfgLogoUrl');
                if (urlInput) urlInput.value = "(Arquivo local anexado)";
            };
            reader.readAsDataURL(file);
        }
    });

    document.getElementById('cfgImagemAberturaFile')?.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(evt) {
            uploadImagemAberturaBase64 = evt.target.result;
            const urlInput = document.getElementById('cfgImagemAberturaUrl');
            if (urlInput) urlInput.value = "(Arquivo local anexado)";
        };
        reader.readAsDataURL(file);
    });
});

function atualizarDiaSemanaAutomatico() {
    const inputData = document.getElementById('dataInicial');
    if (!inputData || !inputData.value) return;
    const dataObjeto = criarDataLocal(inputData.value);
    if (!dataObjeto) return;
    const diasDaSemana = ['Domingo', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado'];
    const selectDia = document.getElementById('diaSemana');
    if (selectDia) {
        selectDia.removeAttribute('disabled');
        selectDia.value = diasDaSemana[dataObjeto.getDay()];
        selectDia.setAttribute('disabled', 'true');
    }
}

function checarDataCorrespondeAoPlano(dataAlvoObj, dataInicioStr, diaSemanaPlan, frequenciaPlan) {
    if (!dataInicioStr) return false;
    const dataInicioObj = criarDataLocal(dataInicioStr);
    if (!dataInicioObj) return false;

    const dataAlvo = normalizarData(dataAlvoObj);
    const dataInicio = normalizarData(dataInicioObj);
    if (dataAlvo < dataInicio) return false;

    const diferencaTime = dataAlvo.getTime() - dataInicio.getTime();
    const diferencaDias = Math.round(diferencaTime / (1000 * 60 * 60 * 24));
    if (diferencaDias % 7 !== 0) return false;
    const diferencaSemanas = diferencaDias / 7;
    if (frequenciaPlan === 'Semanal') return true;
    if (frequenciaPlan === 'Quinzenal') return diferencaSemanas % 2 === 0;
    if (frequenciaPlan === 'Mensal') return diferencaSemanas % 4 === 0;
    return false;
}

// Somente leitura, paginação integral e filtro inclusivo pelo período solicitado.
async function consultarAgendamentosPorPeriodo(inicioISO = '', fimISO = '') {
    if (!bancoDados) throw new Error('Conexão com os agendamentos indisponível.');
    const registros = [];
    const tamanhoPagina = 1000;
    for (let indice = 0; ; indice += tamanhoPagina) {
        let consulta = bancoDados.from('agendamentos').select('*');
        if (inicioISO) consulta = consulta.gte('data', inicioISO);
        if (fimISO) consulta = consulta.lte('data', fimISO);
        const { data, error } = await consulta.order('id', { ascending: true }).range(indice, indice + tamanhoPagina - 1);
        if (error) throw error;
        if (!Array.isArray(data)) throw new Error('Dados inválidos na consulta de agendamentos.');
        registros.push(...data);
        if (data.length < tamanhoPagina) break;
    }
    return registros;
}

let sequenciaConsultaAgenda = 0;
async function carregarAgendaSemanal() {
    const containerGeral = document.getElementById('grade-agenda-container');
    if (!containerGeral) return;
    const idConsultaAgenda = ++sequenciaConsultaAgenda;
    const temAgendaRenderizada = Boolean(containerGeral.querySelector('.semana-bloco'));
    // Se houver uma agenda visível, ela permanece na tela durante a pesquisa.
    if (!temAgendaRenderizada) containerGeral.innerHTML = '<div style="padding: 10px;">Carregando compromissos organizados...</div>';

    if (!bancoDados) return;

    try {
        const hoje = new Date();
        const periodoFiltro = obterPeriodoFiltroAgenda();
        const segundaCorrente = inicioDaSemana(periodoFiltro?.inicio || hoje);
        const domingoFinal = periodoFiltro ? adicionarDias(inicioDaSemana(periodoFiltro.fim), 6) : adicionarDias(segundaCorrente, 34);
        const totalSemanas = Math.round((domingoFinal.getTime() - segundaCorrente.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;
        const [pacientesResposta, planosResposta, agendamentos] = await Promise.all([
            bancoDados.from('pacientes').select('id, nome, status'),
            bancoDados.from('planos_atendimento').select('*').eq('ativo', true),
            consultarAgendamentosPorPeriodo(formatarDataISO(segundaCorrente), formatarDataISO(domingoFinal))
        ]);
        if (pacientesResposta.error) throw pacientesResposta.error;
        if (planosResposta.error) throw planosResposta.error;
        const pacientes = pacientesResposta.data;
        const planos = planosResposta.data;
        const mapaPacientes = {};
        // A Agenda é operacional: paciente arquivado não ocupa nem aparece em
        // nenhuma célula. O histórico permanece disponível exclusivamente no
        // perfil do paciente e em Histórico de Agendamentos.
        if (pacientes) pacientes.forEach(paciente => mapaPacientes[paciente.id] = paciente);
        const pacienteVisivelNaAgenda = pacienteId => {
            const paciente = mapaPacientes[pacienteId];
            if (!paciente) return false;
            return !statusPacienteEhInativo(paciente);
        };

        let htmlSemanas = '';
        const nomesDiasSemana = ['Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado', 'Domingo'];
        const classesDias = ['dia-seg', 'dia-ter', 'dia-qua', 'dia-qui', 'dia-sex', 'dia-sab', 'dia-dom'];

        for (let s = 0; s < totalSemanas; s++) {
            const dataInicioBloco = adicionarDias(segundaCorrente, s * 7);
            const dataFimBloco = adicionarDias(dataInicioBloco, 6);

            let dadosSemanaCorrente = [];
            let maxPacientesNaSemana = 1;

            for (let d = 0; d < 7; d++) {
                const dataDiaCell = adicionarDias(dataInicioBloco, d);
                const dataISOChave = formatarDataISO(dataDiaCell);

                let itensDoDia = [];
                const especificosHoje = agendamentos ? agendamentos.filter(a => a.data === dataISOChave) : [];

                especificosHoje.forEach(esp => {
                    if (pacienteVisivelNaAgenda(esp.paciente_id, dataISOChave) && esp.status !== 'Cancelado' && !ehMarcadorDeReagendamento(esp)) {
                        const planoOrigem = planos ? planos.find(pl => pl.paciente_id === esp.paciente_id) : null;
                        itensDoDia.push({
                            id: esp.id,
                            pacienteId: esp.paciente_id,
                            nome: mapaPacientes[esp.paciente_id].nome,
                            hora: esp.hora ? esp.hora.substring(0, 5) : '--:--',
                            modalidade: esp.modalidade || (planoOrigem ? planoOrigem.modalidade : 'Presencial'),
                            valor: esp.valor || (planoOrigem ? planoOrigem.valor : 0),
                            status: esp.status || 'Agendado'
                        });
                    }
                });

                if (planos) {
                    planos.forEach(plano => {
                        const possuiExcecaoHoje = especificosHoje.some(e => e.paciente_id === plano.paciente_id);
                        if (!possuiExcecaoHoje && pacienteVisivelNaAgenda(plano.paciente_id, dataISOChave)) {
                            const corresponde = checarDataCorrespondeAoPlano(new Date(dataDiaCell), plano.data_inicio, plano.dia_semana, plano.frequencia);
                            if (corresponde) {
                                itensDoDia.push({
                                    id: null,
                                    pacienteId: plano.paciente_id,
                                    nome: mapaPacientes[plano.paciente_id].nome,
                                    hora: plano.hora_padrao ? plano.hora_padrao.substring(0, 5) : '--:--',
                                    modalidade: plano.modalidade || 'Presencial',
                                    valor: plano.valor || 0,
                                    status: 'Agendado'
                                });
                            }
                        }
                    });
                }

                // A origem do registro (recorrente, alterado ou pontual) não pode
                // interferir na ordem visual: cada dia sempre segue do menor horário ao maior.
                itensDoDia.sort((primeiro, segundo) => {
                    const horaPrimeiro = /^\d{2}:\d{2}$/.test(primeiro.hora || '') ? primeiro.hora : '99:99';
                    const horaSegundo = /^\d{2}:\d{2}$/.test(segundo.hora || '') ? segundo.hora : '99:99';
                    return horaPrimeiro.localeCompare(horaSegundo)
                        || String(primeiro.nome || '').localeCompare(String(segundo.nome || ''), 'pt-BR', { sensitivity: 'base' });
                });

                // Alerta os dois compromissos quando houver menos de 50 minutos
                // entre eles no mesmo dia. Em sequência, todos os envolvidos são marcados.
                const minutosDoHorario = horario => {
                    if (!/^\d{2}:\d{2}$/.test(horario || '')) return null;
                    const [hora, minuto] = horario.split(':').map(Number);
                    return (hora * 60) + minuto;
                };
                itensDoDia.forEach((compromisso, indice) => {
                    const minutosAtuais = minutosDoHorario(compromisso.hora);
                    if (minutosAtuais === null) return;
                    for (let proximoIndice = indice + 1; proximoIndice < itensDoDia.length; proximoIndice++) {
                        const proximo = itensDoDia[proximoIndice];
                        const minutosProximos = minutosDoHorario(proximo.hora);
                        if (minutosProximos === null) continue;
                        const intervalo = minutosProximos - minutosAtuais;
                        if (intervalo >= 50) break;
                        compromisso.alertaIntervaloCurto = true;
                        proximo.alertaIntervaloCurto = true;
                    }
                });

                dadosSemanaCorrente.push({
                    dataISO: dataISOChave,
                    itens: itensDoDia,
                    tituloTexto: `${nomesDiasSemana[d].toLowerCase().substring(0, 3)}. ${formatarDataBR(dataDiaCell)}`,
                    classeCor: classesDias[d]
                });

                if (itensDoDia.length > maxPacientesNaSemana) {
                    maxPacientesNaSemana = itensDoDia.length;
                }
            }

            const controlesFiltro = s === 0 ? montarControlesFiltroAgenda() : '';
            htmlSemanas += `
                <div class="semana-bloco">
                    <div class="semana-titulo ${s === 0 ? 'semana-titulo-com-filtro' : ''}">
                        <span class="semana-titulo-texto">Agenda da Semana: ${formatarDataBR(dataInicioBloco)} a ${formatarDataBR(dataFimBloco)}</span>
                        ${controlesFiltro}
                    </div>
                    <div class="agenda-desktop"><div class="grade-agenda">
            `;

            dadosSemanaCorrente.forEach(dia => {
                htmlSemanas += `<div class="coluna-dia-titulo ${dia.classeCor}">${dia.tituloTexto}</div>`;
            });

            dadosSemanaCorrente.forEach(dia => {
                htmlSemanas += `<div class="coluna-dia-conteudo">`;

                for (let r = 0; r < maxPacientesNaSemana; r++) {
                    const compromisso = dia.itens[r];
                    if (compromisso) {
                        const classeStatus = MAPA_CLASSES_STATUS[compromisso.status] || 'status-agendado';
                        const classeAlerta = compromisso.alertaIntervaloCurto ? 'alerta-intervalo-curto' : '';

                        htmlSemanas += `
                            <div class="card-compromisso ${classeStatus} ${classeAlerta}">
                                <div class="card-paciente-nome">${compromisso.nome}</div>
                                <div class="card-paciente-hora">${compromisso.hora} - ${compromisso.modalidade}</div>
                                ${compromisso.status !== 'Agendado' ? `<div class="card-paciente-status-badge"><span>${compromisso.status}</span></div>` : ''}
                                <button class="btn-tres-pontos-agenda" title="Editar esta data" onclick="abrirEditorDiretoAgenda('${compromisso.pacienteId}', '${dia.dataISO}', '${compromisso.hora}', '${compromisso.modalidade}', '${compromisso.valor}', '${compromisso.status}')">...</button>
                            </div>
                        `;
                    } else {
                        htmlSemanas += `<div class="card-compromisso cell-vazia">&nbsp;</div>`;
                    }
                }

                htmlSemanas += `</div>`;
            });

            htmlSemanas += `</div></div><div class="agenda-mobile">`;
            dadosSemanaCorrente.forEach(dia => {
                htmlSemanas += `<section class="agenda-mobile-dia"><h4 class="${dia.classeCor}">${dia.tituloTexto}</h4>`;
                if (dia.itens.length === 0) {
                    htmlSemanas += `<div class="agenda-mobile-vazio">Sem atendimentos</div>`;
                } else {
                    dia.itens.forEach(compromisso => {
                        const classeStatus = MAPA_CLASSES_STATUS[compromisso.status] || 'status-agendado';
                        const classeAlerta = compromisso.alertaIntervaloCurto ? 'alerta-intervalo-curto' : '';
                        htmlSemanas += `<div class="card-compromisso ${classeStatus} ${classeAlerta}"><div class="card-paciente-nome">${compromisso.nome}</div><div class="card-paciente-hora">${compromisso.hora} - ${compromisso.modalidade}</div>${compromisso.status !== 'Agendado' ? `<div class="card-paciente-status-badge"><span>${compromisso.status}</span></div>` : ''}<button class="btn-tres-pontos-agenda" title="Editar esta data" onclick="abrirEditorDiretoAgenda('${compromisso.pacienteId}', '${dia.dataISO}', '${compromisso.hora}', '${compromisso.modalidade}', '${compromisso.valor}', '${compromisso.status}')">...</button></div>`;
                    });
                }
                htmlSemanas += `</section>`;
            });
            htmlSemanas += `</div></div>`;
        }
        if (idConsultaAgenda !== sequenciaConsultaAgenda) return;
        containerGeral.innerHTML = htmlSemanas;
    } catch (err) {
        if (idConsultaAgenda !== sequenciaConsultaAgenda) return;
        console.error('Falha na consulta completa da agenda:', err);
        const mensagem = '<div role="alert" style="padding:14px;color:#a52734;background:#fff3f3;border:1px solid #d59a9a">Não foi possível completar a consulta. A agenda anterior foi preservada. Tente novamente.</div>';
        if (temAgendaRenderizada) {
            containerGeral.querySelector('[data-erro-consulta-agenda]')?.remove();
            containerGeral.insertAdjacentHTML('afterbegin', '<div data-erro-consulta-agenda>'+mensagem+'</div>');
        } else {
            containerGeral.innerHTML = mensagem;
        }
    }
}

function converterHorarioEmMinutos(horario) {
    if (!/^\d{2}:\d{2}$/.test(String(horario || ''))) return null;
    const [hora, minuto] = horario.split(':').map(Number);
    return (hora * 60) + minuto;
}

function converterMinutosEmHorario(minutos) {
    const valor = Math.max(0, Math.round(Number(minutos) || 0));
    return `${String(Math.floor(valor / 60)).padStart(2, '0')}:${String(valor % 60).padStart(2, '0')}`;
}

function unirFaixasDeHorario(faixas) {
    const ordenadas = faixas
        .filter(faixa => faixa.fim > faixa.inicio)
        .sort((a, b) => a.inicio - b.inicio);
    return ordenadas.reduce((unidas, faixa) => {
        const ultima = unidas[unidas.length - 1];
        if (!ultima || faixa.inicio > ultima.fim) {
            unidas.push({ ...faixa });
        } else {
            ultima.fim = Math.max(ultima.fim, faixa.fim);
        }
        return unidas;
    }, []);
}

// Retorna somente as faixas que permanecem livres em TODAS as datas da série.
// Não há grade de 15 minutos: a tela mostra as lacunas reais da agenda.
function obterFaixasLivresCompativeis(datasDaSerie, ocorrenciasPorData, duracaoSolicitada) {
    const inicioExpediente = 8 * 60;
    const fimExpediente = 21 * 60;
    const duracaoAtendimentoExistente = 50;
    const ocupacoes = [];

    datasDaSerie.forEach(dataISO => {
        (ocorrenciasPorData[dataISO] || []).forEach(ocorrencia => {
            const inicio = converterHorarioEmMinutos(ocorrencia.hora);
            if (inicio === null) return;
            const fim = inicio + duracaoAtendimentoExistente;
            if (fim <= inicioExpediente || inicio >= fimExpediente) return;
            ocupacoes.push({
                inicio: Math.max(inicio, inicioExpediente),
                fim: Math.min(fim, fimExpediente)
            });
        });
    });

    const ocupacoesUnidas = unirFaixasDeHorario(ocupacoes);
    const faixasLivres = [];
    let cursor = inicioExpediente;
    ocupacoesUnidas.forEach(ocupacao => {
        if (ocupacao.inicio - cursor >= duracaoSolicitada) {
            faixasLivres.push({ inicio: cursor, fim: ocupacao.inicio });
        }
        cursor = Math.max(cursor, ocupacao.fim);
    });
    if (fimExpediente - cursor >= duracaoSolicitada) {
        faixasLivres.push({ inicio: cursor, fim: fimExpediente });
    }
    return faixasLivres;
}

function montarSerieDaAgendaLivre(dataInicial, frequencia, dataLimite) {
    const intervaloDias = frequencia === 'Quinzenal' ? 14 : 7;
    const datas = [];
    for (let data = normalizarData(dataInicial); data <= dataLimite; data = adicionarDias(data, intervaloDias)) {
        datas.push(formatarDataISO(data));
    }
    return datas;
}

function diaDaSemanaPorExtenso(data) {
    return ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'][data.getDay()];
}

async function renderizarAgendaLivre() {
    const resultado = document.getElementById('resultadoAgendaLivre');
    const resumo = document.getElementById('resumoAgendaLivre');
    if (!resultado || !resumo) return;

    resultado.innerHTML = '<div class="agenda-livre-carregando">Analisando horários livres...</div>';
    resumo.innerHTML = '';
    if (!bancoDados) {
        resultado.innerHTML = '<div class="agenda-livre-vazio">Não foi possível acessar a agenda neste momento.</div>';
        return;
    }

    const frequencia = document.getElementById('frequenciaAgendaLivre')?.value || 'Semanal';
    const duracao = Number(document.getElementById('duracaoAgendaLivre')?.value || 50);
    const hoje = normalizarData(new Date());
    const fimDaAnalise = adicionarDias(hoje, 34);

    try {
        const [pacientesResposta, planosResposta, agendamentosResposta] = await Promise.all([
            bancoDados.from('pacientes').select('id, nome, status'),
            bancoDados.from('planos_atendimento').select('*').eq('ativo', true),
            consultarAgendamentosPorPeriodo(formatarDataISO(hoje), formatarDataISO(fimDaAnalise))
        ]);
        if (pacientesResposta.error) throw pacientesResposta.error;
        if (planosResposta.error) throw planosResposta.error;
        // O auxiliar já verifica erros e garante que todas as páginas foram recebidas.

        const base = {
            pacientes: pacientesResposta.data || [],
            planos: planosResposta.data || [],
            agendamentos: agendamentosResposta
        };
        const ocorrencias = montarOcorrenciasFinanceiras(base, hoje, fimDaAnalise);
        const ocorrenciasPorData = ocorrencias.reduce((mapa, ocorrencia) => {
            (mapa[ocorrencia.dataISO] ||= []).push(ocorrencia);
            return mapa;
        }, {});

        const grupos = [];
        for (let indice = 0; indice < 7; indice++) {
            const primeiraData = adicionarDias(hoje, indice);
            const datasDaSerie = montarSerieDaAgendaLivre(primeiraData, frequencia, fimDaAnalise);
            const faixas = obterFaixasLivresCompativeis(datasDaSerie, ocorrenciasPorData, duracao);
            if (faixas.length) grupos.push({ primeiraData, datasDaSerie, faixas });
        }

        const quantidadeFaixas = grupos.reduce((total, grupo) => total + grupo.faixas.length, 0);
        const textoFrequencia = frequencia.toLowerCase();
        resumo.innerHTML = `<strong>${quantidadeFaixas}</strong> faixas compatíveis para frequência <strong>${textoFrequencia}</strong>, entre ${formatarDataBR(hoje)} e ${formatarDataBR(fimDaAnalise)}. Cada faixa comporta sessões de ${duracao} minutos.`;

        if (!grupos.length) {
            resultado.innerHTML = '<div class="agenda-livre-vazio">Não há uma faixa livre compatível nas próximas cinco semanas para esta frequência.</div>';
            return;
        }

        resultado.innerHTML = grupos.map(grupo => {
            const dataInicialISO = formatarDataISO(grupo.primeiraData);
            const datasExibidas = grupo.datasDaSerie.map(dataISO => formatarDataBR(criarDataLocal(dataISO))).join(' · ');
            return `
                <article class="grupo-agenda-livre">
                    <header>
                        <h4>${diaDaSemanaPorExtenso(grupo.primeiraData)} — ${formatarDataBR(grupo.primeiraData)}</h4>
                        <span>${grupo.datasDaSerie.length} sessões</span>
                    </header>
                    <p>Datas verificadas: ${datasExibidas}</p>
                    <div class="faixas-livres-lista">
                        ${grupo.faixas.map(faixa => {
                            const horarioInicial = converterMinutosEmHorario(faixa.inicio);
                            const horarioFinal = converterMinutosEmHorario(faixa.fim);
                            return `
                                <div class="faixa-livre-item">
                                    <div><strong>${horarioInicial} às ${horarioFinal}</strong><span>Faixa livre em todas as sessões</span></div>
                                    <button type="button" class="btn-secundario" onclick="prepararNovoPacienteComHorarioLivre('${dataInicialISO}', '${horarioInicial}', '${frequencia}')">Usar início ${horarioInicial}</button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </article>
            `;
        }).join('');
    } catch (erro) {
        console.error(erro);
        resultado.innerHTML = '<div class="agenda-livre-vazio">Não foi possível analisar os horários livres. Tente novamente.</div>';
    }
}
window.renderizarAgendaLivre = renderizarAgendaLivre;

function prepararNovoPacienteComHorarioLivre(dataISO, horario, frequencia) {
    idPacienteEditando = null;
    mostrarTela('novoPaciente');
    const data = criarDataLocal(dataISO);
    if (document.getElementById('dataInicial')) document.getElementById('dataInicial').value = dataISO;
    if (document.getElementById('horario')) document.getElementById('horario').value = horario;
    if (document.getElementById('frequencia')) document.getElementById('frequencia').value = frequencia;
    if (document.getElementById('diaSemana') && data) {
        document.getElementById('diaSemana').value = ['Domingo', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado'][data.getDay()];
    }
    renderizarSidebarCalendarioPaciente(null, true);
    mostrarAvisoSistema(`Horário ${horario} reservado para o novo cadastro. Complete os dados do paciente.`);
}
window.prepararNovoPacienteComHorarioLivre = prepararNovoPacienteComHorarioLivre;

window.abrirEditorDiretoAgenda = function(pacienteId, dataISO, hora, modalidade, valor, status) {
    const modal = document.getElementById('modalAgendamento');
    if (!modal) return;

    modoModalAgendamento = 'editar';
    document.getElementById('modalAgendamentoTitulo').innerText = 'Editar ocorrência';
    document.getElementById('containerSelectPacienteAgendamento').style.display = 'none';
    document.getElementById('boxEscopoAgenda').style.display = 'block';
    document.getElementById('modalLinhaFrequencia').style.display = 'flex';
    document.getElementById('btnAbrirProntuario').style.display = '';
    document.getElementById('escopoModificacaoAgenda').value = 'somente';

    document.getElementById('selectPacienteAgendamento').value = pacienteId;
    document.getElementById('dataAgendamento').value = dataISO;
    document.getElementById('horaAgendamento').value = hora;
    document.getElementById('modalidadeAgendamento').value = modalidade;
    document.getElementById('valorAgendamento').value = valor;
    document.getElementById('statusAgendamento').value = status;
    carregarStatusPagamentoOcorrencia(pacienteId, dataISO);
    sincronizarFinanceiroComBanco().then(() => {
        carregarStatusPagamentoOcorrencia(pacienteId, dataISO);
        carregarContaPagarOcorrencia(pacienteId, dataISO);
    });
    document.getElementById('btnAbrirProntuario').onclick = () => abrirProntuarioSessao(pacienteId, dataISO, hora);
    const campoFrequencia = document.getElementById('frequenciaAgendamento');
    if (campoFrequencia) {
        campoFrequencia.value = 'Semanal';
        campoFrequencia.dataset.original = 'Semanal';
        bancoDados?.from('planos_atendimento').select('frequencia').eq('paciente_id', pacienteId).then(resposta => {
            const frequencia = resposta.data?.[0]?.frequencia || 'Semanal';
            campoFrequencia.value = frequencia;
            campoFrequencia.dataset.original = frequencia;
        });
    }
    carregarContaPagarOcorrencia(pacienteId, dataISO);

    document.getElementById('btnPersistirAgendamento').onclick = async function() {
        if (salvamentoAgendamentoEmAndamento) return;
        let escopoAtendimento = document.getElementById('escopoModificacaoAgenda').value;
        const escopoContaPagar = document.getElementById('escopoContaPagarOcorrencia')?.value || 'somente';
        const novaData = document.getElementById('dataAgendamento').value;
        const novaHora = document.getElementById('horaAgendamento').value;
        const novaMod = document.getElementById('modalidadeAgendamento').value;
        const novoVal = Number(document.getElementById('valorAgendamento').value || 0);
        const novoStat = document.getElementById('statusAgendamento').value;
        const novaFreq = document.getElementById('frequenciaAgendamento')?.value || 'Semanal';
        if (novaFreq !== document.getElementById('frequenciaAgendamento')?.dataset.original) escopoAtendimento = 'demais';
        if (!validarContaPagarOcorrencia()) return;

        // Cancelamento é uma decisão clínica/financeira explícita. A confirmação
        // impede que uma edição comum, um clique repetido ou um estado antigo do
        // formulário transforme a sessão em Cancelado por engano.
        if (novoStat === 'Cancelado' && status !== 'Cancelado') {
            const pacienteNome = document.getElementById('nome')?.value || 'este paciente';
            const confirmarCancelamento = confirm(`Confirmar cancelamento da sessão de ${pacienteNome} em ${formatarDataBR(criarDataLocal(novaData))}?`);
            if (!confirmarCancelamento) return;
        }

        const botaoConfirmar = this;
        const textoOriginal = botaoConfirmar.innerText;
        salvamentoAgendamentoEmAndamento = true;
        botaoConfirmar.disabled = true;
        botaoConfirmar.innerText = 'Salvando...';
        try {
            const agendamentoSalvo = await executarSalvamentoPorEscopo(pacienteId, dataISO, novaData, novaHora, novaMod, novoVal, novoStat, escopoAtendimento, novaFreq);
            if (!agendamentoSalvo) return;
            await salvarStatusPagamentoOcorrencia(pacienteId, novaData);
            await salvarContaPagarOcorrencia(pacienteId, dataISO, novaData, escopoContaPagar, novaFreq);
            if (novaData !== dataISO) {
                await removerPagamentoAtendimentoNoBanco(pacienteId, dataISO);
            }
            fecharModalAgendamento();
            carregarAgendaSemanal();
            renderizarSidebarCalendarioPaciente(idPacienteEditando, true);
        } finally {
            salvamentoAgendamentoEmAndamento = false;
            botaoConfirmar.disabled = false;
            botaoConfirmar.innerText = textoOriginal;
        }
    };

    modal.style.display = 'flex';
};

function limparCamposContaPagarOcorrencia() {
    const campos = {
        contaPagarOcorrenciaCategoria: '',
        contaPagarOcorrenciaDescricao: '',
        contaPagarOcorrenciaValor: ''
    };
    Object.entries(campos).forEach(([id, valor]) => {
        const campo = document.getElementById(id);
        if (campo) campo.value = valor;
    });
    const campoPago = document.getElementById('contaPagarOcorrenciaPago');
    if (campoPago) campoPago.checked = false;
    const escopo = document.getElementById('escopoContaPagarOcorrencia');
    if (escopo) escopo.value = 'somente';
    alternarDescricaoContaPagarOcorrencia();
}

window.abrirAgendamentoExtraPaciente = function() {
    if (!idPacienteEditando || !bancoDados) {
        alert('Abra primeiro o perfil de um paciente para inserir um agendamento extra.');
        return;
    }
    if (statusPacienteEhInativo(document.getElementById('statusVinculo')?.value)) {
        alert('Não é possível criar um novo agendamento para paciente inativo.');
        return;
    }

    const modal = document.getElementById('modalAgendamento');
    if (!modal) return;
    modoModalAgendamento = 'extra';
    const dataPadrao = formatarDataISO(normalizarData(new Date()));
    const horaPadrao = document.getElementById('horario')?.value || '';
    const modalidadePadrao = document.getElementById('modalidade')?.value || 'Presencial';
    const valorPadrao = Number(document.getElementById('valor')?.value || 0);
    const frequenciaPadrao = document.getElementById('frequencia')?.value || 'Semanal';

    document.getElementById('modalAgendamentoTitulo').innerText = 'Inserir agendamento extra';
    document.getElementById('containerSelectPacienteAgendamento').style.display = 'none';
    document.getElementById('boxEscopoAgenda').style.display = 'none';
    document.getElementById('modalLinhaFrequencia').style.display = 'none';
    document.getElementById('btnAbrirProntuario').style.display = 'none';
    document.getElementById('selectPacienteAgendamento').value = idPacienteEditando;
    document.getElementById('dataAgendamento').value = dataPadrao;
    document.getElementById('horaAgendamento').value = horaPadrao;
    document.getElementById('modalidadeAgendamento').value = modalidadePadrao;
    document.getElementById('valorAgendamento').value = valorPadrao;
    document.getElementById('statusAgendamento').value = 'Agendado';
    document.getElementById('valorOcorrenciaPago').checked = false;
    const campoFrequencia = document.getElementById('frequenciaAgendamento');
    if (campoFrequencia) {
        campoFrequencia.value = frequenciaPadrao;
        campoFrequencia.dataset.original = frequenciaPadrao;
    }
    limparCamposContaPagarOcorrencia();

    document.getElementById('btnPersistirAgendamento').onclick = async function() {
        const novaData = document.getElementById('dataAgendamento').value;
        const novaHora = document.getElementById('horaAgendamento').value;
        const novaMod = document.getElementById('modalidadeAgendamento').value;
        const novoVal = Number(document.getElementById('valorAgendamento').value || 0);
        const novoStat = document.getElementById('statusAgendamento').value;
        if (!novaData || !novaHora) {
            alert('Informe a data e a hora do agendamento extra.');
            return;
        }
        if (!validarContaPagarOcorrencia()) return;

        try {
            const [{ data: existentes, error: erroExistentes }, { data: planos, error: erroPlano }] = await Promise.all([
                bancoDados.from('agendamentos').select('id, status').eq('paciente_id', idPacienteEditando).eq('data', novaData),
                bancoDados.from('planos_atendimento').select('data_inicio, dia_semana, frequencia').eq('paciente_id', idPacienteEditando).eq('ativo', true)
            ]);
            if (erroExistentes) throw erroExistentes;
            if (erroPlano) throw erroPlano;
            const coincideComCronograma = (planos || []).some(plano =>
                checarDataCorrespondeAoPlano(criarDataLocal(novaData), plano.data_inicio, plano.dia_semana, plano.frequencia)
            );
            if ((existentes || []).length || coincideComCronograma) {
                alert('Já existe uma sessão ou uma data prevista no cronograma para este dia. Para alterá-la, use os três pontos da própria sessão.');
                return;
            }

            // Somente esta ação cria uma sessão Extra. A marca interna evita que
            // reagendamentos pontuais sejam confundidos com atendimentos extras.
            const payload = {
                paciente_id: idPacienteEditando, data: novaData, hora: novaHora,
                modalidade: novaMod, valor: novoVal, status: novoStat,
                observacao: '__agenda_origem:extra'
            };
            const { data: inserido, error: erroInserir } = await bancoDados.from('agendamentos').insert([payload]).select();
            if (erroInserir) throw erroInserir;
            await salvarStatusPagamentoOcorrencia(idPacienteEditando, novaData);
            await salvarContaPagarOcorrencia(idPacienteEditando, novaData, novaData, 'somente', frequenciaPadrao);
            await registrarLogSistema({
                acao: 'Agendamento extra criado', entidade: 'agendamento', entidadeId: inserido?.[0]?.id || '',
                pacienteId: idPacienteEditando, pacienteNome: document.getElementById('nome')?.value || 'Paciente',
                detalhes: `Data extra inserida para ${formatarDataBR(criarDataLocal(novaData))} às ${novaHora.substring(0, 5)}.`,
                dadosDepois: { data: novaData, hora: novaHora, modalidade: novaMod, valor: novoVal, status: novoStat, tipo: 'Extra' }
            });
            fecharModalAgendamento();
            carregarAgendaSemanal();
            renderizarSidebarCalendarioPaciente(idPacienteEditando, true);
            mostrarAvisoSistema('Agendamento extra salvo com sucesso.');
        } catch (erro) {
            console.error(erro);
            alert('Não foi possível salvar o agendamento extra. Tente novamente.');
        }
    };
    modal.style.display = 'flex';
};

window.fecharModalAgendamento = function() {
    const modal = document.getElementById('modalAgendamento');
    if (modal) modal.style.display = 'none';
};

async function abrirProntuarioSessao(pacienteId, dataISO, hora = '') {
    const modal = document.getElementById('modalProntuario');
    const campoTexto = document.getElementById('textoProntuarioSessao');
    const identificacao = document.getElementById('prontuarioIdentificacao');
    if (!modal || !campoTexto || !identificacao) return;

    prontuarioSessaoAtual = { pacienteId, dataISO, hora, nomePaciente: '' };
    // Inicia a autorização enquanto a abertura ainda é resultado de um clique do usuário.
    // Assim não é necessário um botão separado para conectar/carregar o Drive.
    const autorizacaoDrive = obterTokenGoogleDrive(false).catch(() => null);
    arquivosProntuarioSelecionados = [];
    const inputArquivos = document.getElementById('arquivosProntuarioSessao');
    if (inputArquivos) inputArquivos.value = '';

    const registro = obterProntuariosSessao()[chaveProntuarioSessao(pacienteId, dataISO)];
    campoTexto.value = registro?.texto || '';
    identificacao.innerText = `Sessão de ${formatarDataBR(criarDataLocal(dataISO))}`;
    if (bancoDados) {
        const resposta = await bancoDados.from('pacientes').select('nome').eq('id', pacienteId);
        const nome = resposta.data?.[0]?.nome;
        if (nome) {
            prontuarioSessaoAtual.nomePaciente = nome;
            identificacao.innerText = `${nome} - Sessão de ${formatarDataBR(criarDataLocal(dataISO))}`;
        }
    }
    atualizarListaArquivosProntuario();
    atualizarLinksProntuarioGoogleDrive(registro);
    atualizarStatusGoogleDrive();
    modal.style.display = 'flex';
    if (await autorizacaoDrive) {
        await carregarProntuarioDoGoogleDrive({ silencioso: true });
    } else {
        atualizarStatusGoogleDrive('O Google Drive será conectado automaticamente ao salvar o prontuário.', 'desconectado');
    }
}
window.abrirProntuarioSessao = abrirProntuarioSessao;

function fecharProntuarioSessao() {
    ditadoProntuarioAtivo = false;
    if (reconhecimentoProntuario) reconhecimentoProntuario.stop();
    const modal = document.getElementById('modalProntuario');
    if (modal) modal.style.display = 'none';
}
window.fecharProntuarioSessao = fecharProntuarioSessao;

function atualizarArquivosProntuarioSelecionados(evento) {
    arquivosProntuarioSelecionados = Array.from(evento.target.files || []).map(arquivo => ({
        arquivo,
        nome: arquivo.name,
        tamanho: arquivo.size,
        tipo: arquivo.type || 'Arquivo'
    }));
    atualizarListaArquivosProntuario();
}

function atualizarListaArquivosProntuario() {
    const lista = document.getElementById('listaArquivosProntuario');
    if (!lista) return;
    const registro = prontuarioSessaoAtual
        ? obterProntuariosSessao()[chaveProntuarioSessao(prontuarioSessaoAtual.pacienteId, prontuarioSessaoAtual.dataISO)]
        : null;
    const arquivosSalvos = registro?.anexosDrive || [];
    if (arquivosProntuarioSelecionados.length === 0 && arquivosSalvos.length === 0) {
        lista.innerText = 'Nenhum arquivo selecionado.';
        return;
    }
    const salvos = arquivosSalvos.map(arquivo => {
        const nome = escaparHTML(arquivo.nome);
        const link = arquivo.webViewLink ? ` <a href="${escaparHTML(arquivo.webViewLink)}" target="_blank" rel="noopener">abrir no Drive</a>` : '';
        return `<div>☁️ ${nome}${link}</div>`;
    });
    const selecionados = arquivosProntuarioSelecionados.map(arquivo => `<div>📎 ${escaparHTML(arquivo.nome)} <span>(${Math.ceil(arquivo.tamanho / 1024)} KB)</span></div>`);
    lista.innerHTML = [...salvos, ...selecionados].join('');
}

function linkGoogleDrive(arquivoId, linkSalvo) {
    return linkSalvo || (arquivoId ? `https://drive.google.com/open?id=${encodeURIComponent(arquivoId)}` : '');
}

function atualizarLinksProntuarioGoogleDrive(registro) {
    const area = document.getElementById('linksProntuarioGoogleDrive');
    if (!area) return;
    const arquivoId = registro?.driveArquivoProntuarioId;
    const pastaId = registro?.drivePastaSessaoId;
    if (!arquivoId && !pastaId) {
        area.hidden = true;
        area.innerHTML = '';
        return;
    }
    const links = [];
    const arquivoLink = linkGoogleDrive(arquivoId, registro?.driveArquivoProntuarioLink);
    if (arquivoLink) links.push(`<a href="${escaparHTML(arquivoLink)}" target="_blank" rel="noopener">↗ Abrir / editar prontuário no Drive</a>`);
    if (pastaId) links.push(`<a href="https://drive.google.com/drive/folders/${encodeURIComponent(pastaId)}" target="_blank" rel="noopener">↗ Abrir pasta da sessão</a>`);
    area.innerHTML = links.join('');
    area.hidden = links.length === 0;
}

function nomePastaDataAtendimento(dataISO, hora = '') {
    const [ano, mes, dia] = String(dataISO).split('-');
    const horario = String(hora || '').trim().replace(':', 'h').replace(/[^0-9h]/g, '');
    return `Atendimento - ${dia}-${mes}-${ano}${horario ? ` - ${horario}` : ''}`;
}

function nomeDataAtendimentoLegada(dataISO) {
    const [ano, mes, dia] = String(dataISO).split('-');
    return `${dia}-${mes}-${ano}`;
}

function nomeDocumentoProntuario(sessao) {
    return `Prontuario - ${nomeSeguroDrive(sessao.nomePaciente)} - ${nomePastaDataAtendimento(sessao.dataISO, sessao.hora)}`;
}

async function converterImagemParaDataUrl(endereco) {
    const resposta = await fetch(endereco);
    if (!resposta.ok) throw new Error('Não foi possível carregar o logo padrão.');
    const arquivo = await resposta.blob();
    return new Promise((resolve, reject) => {
        const leitor = new FileReader();
        leitor.onload = () => resolve(String(leitor.result || ''));
        leitor.onerror = () => reject(new Error('Não foi possível preparar o logo do prontuário.'));
        leitor.readAsDataURL(arquivo);
    });
}

async function obterLogoProntuario() {
    // O prontuário possui uma identidade visual própria, definida pela clínica.
    try {
        return await converterImagemParaDataUrl(IMAGEM_LOGO_PRONTUARIO);
    } catch (erroLogoProntuario) {
        console.warn('Logo específico do prontuário não pôde ser carregado.', erroLogoProntuario);
    }

    // Mantém a identidade configurada como alternativa, caso o arquivo padrão não exista.
    const logoConfigurado = String(localStorage.getItem('cfg_logo_url') || '').trim();
    if (/^data:image\//i.test(logoConfigurado)) return logoConfigurado;
    if (/^https?:\/\//i.test(logoConfigurado)) return logoConfigurado;

    const logoNaTela = String(document.getElementById('logoClinicaDisplay')?.getAttribute('src') || '').trim();
    if (/^(data:image\/|https?:\/\/)/i.test(logoNaTela)) return logoNaTela;

    // O logo padrão acompanha o arquivo HTML. Convertê-lo em data URL garante que
    // ele seja incorporado ao documento do Drive, inclusive quando aberto depois.
    try {
        return await converterImagemParaDataUrl(IMAGEM_PADRAO_ABERTURA);
    } catch (erro) {
        console.warn('Logo não pôde ser incorporado ao prontuário.', erro);
        return '';
    }
}

async function montarDocumentoProntuario(sessao, texto) {
    const dataAtendimento = formatarDataBR(criarDataLocal(sessao.dataISO));
    const horaAtendimento = String(sessao.hora || '').substring(0, 5) || '--:--';
    const registradoEm = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const logo = await obterLogoProntuario();
    const conteudo = escaparHTML(texto || '').replace(/\r?\n/g, '<br>');
    const blocoLogo = logo ? `<img class="logo-clinica" src="${escaparHTML(logo)}" alt="Logo da clínica">` : '';
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>body{font-family:Arial,sans-serif;color:#172033;margin:48px;line-height:1.55}.cabecalho{margin:0 0 26px;padding:0;border:0}.linha-identidade{display:flex;align-items:center;width:100%;margin:0 0 20px}.logo-clinica{display:inline-block;width:190px;height:auto;max-height:104px;object-fit:contain;object-position:left center;vertical-align:middle}.titulo-documento{display:inline-block;width:calc(100% - 205px);margin:0 0 0 15px;color:#234f50;font-size:24px;font-weight:bold;line-height:1.2;text-align:center;vertical-align:middle}.dados{margin:0;color:#475569;line-height:1.7}.titulo-registro{margin:30px 0 10px;font-size:15px;font-weight:bold;color:#234f50}.conteudo{margin:0;font-size:12pt;line-height:1.65}.espaco-assinatura{height:4.95em;line-height:1.65}.assinatura{margin:0;color:#234f50;font-size:12pt;line-height:1.55}.assinatura-nome{font-weight:bold}</style></head><body><header class="cabecalho"><div class="linha-identidade">${blocoLogo}<span class="titulo-documento">Prontuário de Atendimento</span></div><p class="dados"><b>Paciente:</b> ${escaparHTML(sessao.nomePaciente || 'Paciente')}<br><b>Data do atendimento:</b> ${escaparHTML(dataAtendimento)} às ${escaparHTML(horaAtendimento)}<br><b>Registrado em:</b> ${escaparHTML(registradoEm)}</p></header><div class="titulo-registro">Registro clínico</div><main class="conteudo">${conteudo || '<p></p>'}</main><div class="espaco-assinatura">&nbsp;<br>&nbsp;<br>&nbsp;</div><footer class="assinatura"><div class="assinatura-nome">${TITULO_PADRAO_CLINICA}</div><div>${SUBTITULO_PADRAO_CLINICA}</div></footer></body></html>`;
}

function extrairTextoClinicoProntuario(texto) {
    const marcador = '[[AGENDA_REGISTRO_CLINICO]]';
    const indice = String(texto || '').indexOf(marcador);
    if (indice >= 0) return String(texto).slice(indice + marcador.length).trim();

    // Modelo atual não usa marcador invisível, pois ele ficava visível em alguns celulares.
    // O título do registro separa com segurança os dados do cabeçalho do texto clínico.
    const tituloRegistro = /registro\s+cl[ií]nico\s*/i.exec(String(texto || ''));
    const textoClinico = tituloRegistro ? String(texto).slice((tituloRegistro.index || 0) + tituloRegistro[0].length).trim() : String(texto || '');
    // A assinatura pertence ao documento, não às anotações editáveis da sessão.
    return textoClinico.replace(/\s*Psicóloga Franciele Boff\s*CRP\s*07\s*\/\s*42161\s*$/i, '').trim();
}

function nomeSeguroDrive(nome) {
    return String(nome || 'Paciente sem nome')
        .replace(/[\\/:*?"<>|]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160) || 'Paciente sem nome';
}

function escaparConsultaDrive(valor) {
    return String(valor).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function atualizarStatusGoogleDrive(mensagem, status) {
    const elemento = document.getElementById('statusGoogleDrive');
    if (!elemento) return;
    const conectado = Boolean(tokenGoogleDrive && Date.now() < tokenGoogleDriveExpiraEm);
    elemento.innerText = mensagem || (conectado ? 'Google Drive conectado. Os arquivos serão sincronizados automaticamente.' : 'O Google Drive será conectado automaticamente ao abrir ou salvar o prontuário.');
    elemento.dataset.status = status || (conectado ? 'conectado' : 'desconectado');
}

function tokenGoogleDriveValido() {
    return Boolean(tokenGoogleDrive && Date.now() < tokenGoogleDriveExpiraEm);
}

function obterTokenGoogleDrive(exigirConsentimento = false) {
    if (tokenGoogleDriveValido()) return Promise.resolve(tokenGoogleDrive);
    if (!window.google?.accounts?.oauth2) {
        return Promise.reject(new Error('O serviço de autorização do Google ainda não carregou. Verifique sua conexão e tente novamente.'));
    }

    return new Promise((resolve, reject) => {
        const cliente = window.google.accounts.oauth2.initTokenClient({
            client_id: GOOGLE_DRIVE_CLIENT_ID,
            scope: GOOGLE_DRIVE_ESCOPO,
            callback: resposta => {
                if (resposta.error || !resposta.access_token) {
                    reject(new Error(resposta.error_description || resposta.error || 'A autorização do Google Drive não foi concluída.'));
                    return;
                }
                tokenGoogleDrive = resposta.access_token;
                tokenGoogleDriveExpiraEm = Date.now() + Math.max(60, Number(resposta.expires_in || 3600) - 30) * 1000;
                atualizarStatusGoogleDrive('Google Drive conectado.');
                resolve(tokenGoogleDrive);
            }
        });
        cliente.requestAccessToken({ prompt: exigirConsentimento ? 'consent' : '' });
    });
}

async function requisicaoGoogleDrive(url, opcoes = {}) {
    const token = await obterTokenGoogleDrive();
    const headers = new Headers(opcoes.headers || {});
    headers.set('Authorization', `Bearer ${token}`);
    const resposta = await fetch(url, { ...opcoes, headers });
    const texto = await resposta.text();
    let corpo = {};
    try { corpo = texto ? JSON.parse(texto) : {}; } catch { corpo = texto; }
    if (!resposta.ok) {
        const detalhe = corpo?.error?.message || corpo?.error_description || texto || `Erro ${resposta.status}`;
        throw new Error(detalhe);
    }
    return corpo;
}

async function localizarPastaGoogleDrive(pastaPaiId, nome, propriedades = {}) {
    const filtros = [
        `'${escaparConsultaDrive(pastaPaiId)}' in parents`,
        `name = '${escaparConsultaDrive(nome)}'`,
        "mimeType = 'application/vnd.google-apps.folder'",
        'trashed = false'
    ];
    Object.entries(propriedades).forEach(([chave, valor]) => {
        filtros.push(`appProperties has { key='${escaparConsultaDrive(chave)}' and value='${escaparConsultaDrive(valor)}' }`);
    });
    const parametros = new URLSearchParams({
        q: filtros.join(' and '),
        fields: 'files(id,name,webViewLink,appProperties)',
        pageSize: '1',
        spaces: 'drive'
    });
    const dados = await requisicaoGoogleDrive(`https://www.googleapis.com/drive/v3/files?${parametros}`);
    return dados.files?.[0] || null;
}

async function localizarPastaGoogleDrivePorPropriedades(pastaPaiId, propriedades = {}) {
    const filtros = [
        `'${escaparConsultaDrive(pastaPaiId)}' in parents`,
        "mimeType = 'application/vnd.google-apps.folder'",
        'trashed = false'
    ];
    Object.entries(propriedades).forEach(([chave, valor]) => {
        filtros.push(`appProperties has { key='${escaparConsultaDrive(chave)}' and value='${escaparConsultaDrive(valor)}' }`);
    });
    const parametros = new URLSearchParams({
        q: filtros.join(' and '),
        fields: 'files(id,name,webViewLink,appProperties)',
        pageSize: '1',
        spaces: 'drive'
    });
    const dados = await requisicaoGoogleDrive(`https://www.googleapis.com/drive/v3/files?${parametros}`);
    return dados.files?.[0] || null;
}

async function criarPastaGoogleDrive(nome, pastaPaiId, propriedades = {}) {
    return requisicaoGoogleDrive('https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink,appProperties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            name: nome,
            mimeType: 'application/vnd.google-apps.folder',
            parents: [pastaPaiId],
            appProperties: propriedades
        })
    });
}

async function renomearItemGoogleDrive(arquivoId, nome) {
    return requisicaoGoogleDrive(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(arquivoId)}?fields=id,name,webViewLink,appProperties`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nome })
    });
}

async function listarArquivosGoogleDrive(pastaPaiId) {
    const parametros = new URLSearchParams({
        q: `'${escaparConsultaDrive(pastaPaiId)}' in parents and trashed = false`,
        fields: 'files(id,name,webViewLink,mimeType)',
        pageSize: '100',
        spaces: 'drive'
    });
    const dados = await requisicaoGoogleDrive(`https://www.googleapis.com/drive/v3/files?${parametros}`);
    return dados.files || [];
}

async function localizarEstruturaGoogleDrive(paciente, dataISO) {
    const nomePaciente = nomeSeguroDrive(paciente.nomePaciente);
    const pastaPaciente = await localizarPastaGoogleDrive(GOOGLE_DRIVE_PASTA_RAIZ_ID, nomePaciente, { agendaPacienteId: String(paciente.pacienteId) });
    if (!pastaPaciente) return null;
    const chaveSessao = `${paciente.pacienteId}_${dataISO}`;
    const pastaSessao = await localizarPastaGoogleDrivePorPropriedades(pastaPaciente.id, { agendaSessao: chaveSessao });
    return pastaSessao ? { pastaPaciente, pastaSessao } : null;
}

async function garantirEstruturaGoogleDrive(paciente, dataISO) {
    const nomePaciente = nomeSeguroDrive(paciente.nomePaciente);
    let pastaPaciente = await localizarPastaGoogleDrive(GOOGLE_DRIVE_PASTA_RAIZ_ID, nomePaciente, { agendaPacienteId: String(paciente.pacienteId) });
    if (!pastaPaciente) {
        pastaPaciente = await criarPastaGoogleDrive(nomePaciente, GOOGLE_DRIVE_PASTA_RAIZ_ID, { agendaPacienteId: String(paciente.pacienteId) });
    }

    const nomeAtendimento = nomePastaDataAtendimento(dataISO, paciente.hora);
    const chaveSessao = `${paciente.pacienteId}_${dataISO}`;
    let pastaSessao = await localizarPastaGoogleDrivePorPropriedades(pastaPaciente.id, { agendaSessao: chaveSessao });
    if (!pastaSessao) {
        pastaSessao = await criarPastaGoogleDrive(nomeAtendimento, pastaPaciente.id, { agendaSessao: chaveSessao });
    } else if (pastaSessao.name !== nomeAtendimento) {
        pastaSessao = await renomearItemGoogleDrive(pastaSessao.id, nomeAtendimento);
    }
    return { pastaPaciente, pastaSessao };
}

async function enviarArquivoGoogleDrive(pastaId, arquivo, nome, arquivoExistenteId = '', opcoes = {}) {
    const tipo = arquivo.type || 'application/octet-stream';
    const mimeGoogleWorkspace = opcoes.mimeGoogleWorkspace || '';
    if (arquivoExistenteId && !mimeGoogleWorkspace) {
        return requisicaoGoogleDrive(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(arquivoExistenteId)}?uploadType=media&fields=id,name,webViewLink,mimeType`, {
            method: 'PATCH',
            headers: { 'Content-Type': tipo },
            body: arquivo
        });
    }

    const limite = `agenda_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const metadadosArquivo = { name: nome };
    if (arquivoExistenteId) {
        if (mimeGoogleWorkspace) metadadosArquivo.mimeType = mimeGoogleWorkspace;
    } else {
        metadadosArquivo.parents = [pastaId];
        if (mimeGoogleWorkspace) metadadosArquivo.mimeType = mimeGoogleWorkspace;
    }
    const metadados = JSON.stringify(metadadosArquivo);
    const corpo = new Blob([
        `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadados}\r\n`,
        `--${limite}\r\nContent-Type: ${tipo}\r\n\r\n`,
        arquivo,
        `\r\n--${limite}--`
    ], { type: `multipart/related; boundary=${limite}` });
    const endereco = arquivoExistenteId
        ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(arquivoExistenteId)}?uploadType=multipart&fields=id,name,webViewLink,mimeType`
        : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,mimeType';
    return requisicaoGoogleDrive(endereco, {
        method: arquivoExistenteId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
        body: corpo
    });
}

async function obterMetadadosArquivoGoogleDrive(arquivoId) {
    return requisicaoGoogleDrive(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(arquivoId)}?fields=id,name,mimeType,webViewLink,parents`);
}

async function baixarTextoProntuarioGoogleDrive(arquivoId) {
    const token = await obterTokenGoogleDrive();
    const metadados = await obterMetadadosArquivoGoogleDrive(arquivoId);
    const ehDocumentoGoogle = metadados.mimeType === 'application/vnd.google-apps.document';
    const endereco = ehDocumentoGoogle
        ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(arquivoId)}/export?mimeType=text%2Fplain`
        : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(arquivoId)}?alt=media`;
    const resposta = await fetch(endereco, {
        headers: { Authorization: `Bearer ${token}` }
    });
    if (!resposta.ok) throw new Error('Não foi possível carregar o texto do prontuário salvo no Drive.');
    return { texto: await resposta.text(), metadados };
}

async function carregarProntuarioDoGoogleDrive(opcoes = {}) {
    const silencioso = Boolean(opcoes.silencioso);
    try {
        atualizarStatusGoogleDrive('Carregando prontuário do Google Drive...');
        await obterTokenGoogleDrive(!silencioso);
        const sessao = prontuarioSessaoAtual;
        const chave = sessao && chaveProntuarioSessao(sessao.pacienteId, sessao.dataISO);
        const prontuarios = obterProntuariosSessao();
        let registro = chave ? prontuarios[chave] : null;
        if (!registro?.driveArquivoProntuarioId && sessao?.nomePaciente) {
            const estrutura = await localizarEstruturaGoogleDrive(sessao, sessao.dataISO);
            if (estrutura) {
                const nomeData = nomePastaDataAtendimento(sessao.dataISO, sessao.hora);
                const nomeDataLegado = nomeDataAtendimentoLegada(sessao.dataISO);
                const nomeDocumento = nomeDocumentoProntuario(sessao);
                const arquivos = await listarArquivosGoogleDrive(estrutura.pastaSessao.id);
                const arquivoProntuario = arquivos.find(arquivo => arquivo.nome === nomeDocumento)
                    || arquivos.find(arquivo => arquivo.nome === `Prontuario - ${nomeDataLegado}`)
                    || arquivos.find(arquivo => arquivo.nome === `Prontuario_${nomeDataLegado}.txt`)
                    || arquivos.find(arquivo => arquivo.nome.startsWith('Prontuario - '));
                if (arquivoProntuario) {
                    registro = {
                        ...(registro || {}),
                        pacienteId: sessao.pacienteId,
                        dataISO: sessao.dataISO,
                        hora: sessao.hora || '',
                        nomePaciente: sessao.nomePaciente,
                        drivePastaPacienteId: estrutura.pastaPaciente.id,
                        drivePastaSessaoId: estrutura.pastaSessao.id,
                        driveArquivoProntuarioId: arquivoProntuario.id,
                        driveArquivoProntuarioLink: arquivoProntuario.webViewLink || '',
                        driveArquivoProntuarioMimeType: arquivoProntuario.mimeType || '',
                        anexosDrive: arquivos.filter(arquivo => arquivo.id !== arquivoProntuario.id).map(arquivo => ({ id: arquivo.id, nome: arquivo.nome, webViewLink: arquivo.webViewLink || '' })),
                        atualizadoEm: registro?.atualizadoEm || new Date().toISOString()
                    };
                    prontuarios[chave] = registro;
                    salvarProntuariosSessao(prontuarios);
                    atualizarListaArquivosProntuario();
                    atualizarLinksProntuarioGoogleDrive(registro);
                }
            }
        }
        if (registro?.driveArquivoProntuarioId) {
            const campoTexto = document.getElementById('textoProntuarioSessao');
            const conteudo = await baixarTextoProntuarioGoogleDrive(registro.driveArquivoProntuarioId);
            if (campoTexto) campoTexto.value = extrairTextoClinicoProntuario(conteudo.texto);
            registro.driveArquivoProntuarioLink = conteudo.metadados.webViewLink || registro.driveArquivoProntuarioLink || '';
            registro.driveArquivoProntuarioMimeType = conteudo.metadados.mimeType || registro.driveArquivoProntuarioMimeType || '';
            prontuarios[chave] = registro;
            salvarProntuariosSessao(prontuarios);
            atualizarLinksProntuarioGoogleDrive(registro);
            atualizarListaArquivosProntuario();
            atualizarStatusGoogleDrive('Prontuário carregado do Google Drive.', 'conectado');
        } else {
            atualizarStatusGoogleDrive('Ainda não existe prontuário salvo no Drive para esta sessão.', 'desconectado');
        }
    } catch (erro) {
        console.error(erro);
        atualizarStatusGoogleDrive(`Não foi possível carregar: ${erro.message}`, 'erro');
        if (!silencioso) alert(`Google Drive: ${erro.message}`);
    }
}
window.carregarProntuarioDoGoogleDrive = carregarProntuarioDoGoogleDrive;

async function salvarProntuarioSessao() {
    if (!prontuarioSessaoAtual) return;
    const botao = document.querySelector('#modalProntuario .btn-principal');
    const campoTexto = document.getElementById('textoProntuarioSessao');
    const texto = campoTexto?.value || '';
    const chave = chaveProntuarioSessao(prontuarioSessaoAtual.pacienteId, prontuarioSessaoAtual.dataISO);
    const prontuarios = obterProntuariosSessao();
    const registroAnterior = prontuarios[chave] || {};

    try {
        if (botao) {
            botao.disabled = true;
            botao.innerText = 'Salvando no Drive...';
        }
        atualizarStatusGoogleDrive('Autorizando e preparando as pastas do Google Drive...');
        await obterTokenGoogleDrive();
        const estrutura = await garantirEstruturaGoogleDrive(prontuarioSessaoAtual, prontuarioSessaoAtual.dataISO);
        const nomeDataLegado = nomeDataAtendimentoLegada(prontuarioSessaoAtual.dataISO);
        const nomeDocumento = nomeDocumentoProntuario(prontuarioSessaoAtual);
        const documentoHtml = await montarDocumentoProntuario(prontuarioSessaoAtual, texto);
        const arquivoTexto = new File([documentoHtml], nomeDocumento, { type: 'text/html;charset=utf-8' });
        const arquivosDaSessao = await listarArquivosGoogleDrive(estrutura.pastaSessao.id);
        const arquivoExistente = registroAnterior.driveArquivoProntuarioId
            ? { id: registroAnterior.driveArquivoProntuarioId }
            : arquivosDaSessao.find(arquivo => arquivo.nome === arquivoTexto.name)
                || arquivosDaSessao.find(arquivo => arquivo.nome === `Prontuario - ${nomeDataLegado}`)
                || arquivosDaSessao.find(arquivo => arquivo.nome === `Prontuario_${nomeDataLegado}.txt`)
                || arquivosDaSessao.find(arquivo => arquivo.nome.startsWith('Prontuario - '));
        const arquivoProntuario = await enviarArquivoGoogleDrive(
            estrutura.pastaSessao.id,
            arquivoTexto,
            arquivoTexto.name,
            arquivoExistente?.id || '',
            { mimeGoogleWorkspace: 'application/vnd.google-apps.document' }
        );

        const anexosAnteriores = registroAnterior.anexosDrive || [];
        const anexosDrive = [...anexosAnteriores];
        for (const item of arquivosProntuarioSelecionados) {
            const anterior = anexosDrive.find(arquivo => arquivo.nome === item.nome);
            const enviado = await enviarArquivoGoogleDrive(estrutura.pastaSessao.id, item.arquivo, item.nome, anterior?.id || '');
            const indice = anexosDrive.findIndex(arquivo => arquivo.nome === item.nome);
            const dadosArquivo = { id: enviado.id, nome: enviado.name || item.nome, webViewLink: enviado.webViewLink || anterior?.webViewLink || '' };
            if (indice >= 0) anexosDrive[indice] = dadosArquivo;
            else anexosDrive.push(dadosArquivo);
        }

        prontuarios[chave] = {
            pacienteId: prontuarioSessaoAtual.pacienteId,
            dataISO: prontuarioSessaoAtual.dataISO,
            hora: prontuarioSessaoAtual.hora || '',
            nomePaciente: prontuarioSessaoAtual.nomePaciente,
            drivePastaPacienteId: estrutura.pastaPaciente.id,
            drivePastaSessaoId: estrutura.pastaSessao.id,
            driveArquivoProntuarioId: arquivoProntuario.id,
            driveArquivoProntuarioLink: arquivoProntuario.webViewLink || registroAnterior.driveArquivoProntuarioLink || '',
            driveArquivoProntuarioMimeType: arquivoProntuario.mimeType || 'application/vnd.google-apps.document',
            anexosDrive,
            atualizadoEm: new Date().toISOString()
        };
        salvarProntuariosSessao(prontuarios);
        arquivosProntuarioSelecionados = [];
        const inputArquivos = document.getElementById('arquivosProntuarioSessao');
        if (inputArquivos) inputArquivos.value = '';
        atualizarListaArquivosProntuario();
        atualizarLinksProntuarioGoogleDrive(prontuarios[chave]);
        atualizarStatusGoogleDrive('Prontuário salvo com segurança no Google Drive.', 'conectado');
    } catch (erro) {
        console.error(erro);
        atualizarStatusGoogleDrive(`Erro ao salvar: ${erro.message}`, 'erro');
        alert(`Não foi possível salvar no Google Drive: ${erro.message}`);
    } finally {
        if (botao) {
            botao.disabled = false;
            botao.innerText = 'Salvar prontuário';
        }
    }
}
window.salvarProntuarioSessao = salvarProntuarioSessao;

function alternarDitadoProntuario() {
    const campoTexto = document.getElementById('textoProntuarioSessao');
    const botao = document.getElementById('btnDitadoProntuario');
    if (!campoTexto || !botao) return;
    const APIReconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!APIReconhecimento) {
        alert('O reconhecimento de voz não é compatível com este navegador. Tente abrir no Google Chrome ou Microsoft Edge.');
        return;
    }
    if (ditadoProntuarioAtivo) {
        ditadoProntuarioAtivo = false;
        botao.innerText = '🎙️ Iniciar ditado';
        if (reconhecimentoProntuario) reconhecimentoProntuario.stop();
        return;
    }

    const normalizarTextoDitado = texto => String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();

    const removerEcoInterno = texto => {
        let palavras = String(texto || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
        let palavrasNormalizadas = normalizarTextoDitado(palavras.join(' ')).split(' ').filter(Boolean);

        // Em alguns aparelhos o mesmo início é reenviado dentro do próprio resultado,
        // por exemplo: "hoje é hoje é 27". Mantemos apenas a versão mais completa.
        for (let inicioRepeticao = 1; inicioRepeticao < palavrasNormalizadas.length; inicioRepeticao++) {
            let tamanhoRepetido = 0;
            while (
                inicioRepeticao + tamanhoRepetido < palavrasNormalizadas.length &&
                palavrasNormalizadas[tamanhoRepetido] === palavrasNormalizadas[inicioRepeticao + tamanhoRepetido]
            ) {
                tamanhoRepetido++;
            }
            if (tamanhoRepetido >= 2 || (inicioRepeticao === 1 && tamanhoRepetido === 1)) {
                palavras = palavras.slice(inicioRepeticao);
                palavrasNormalizadas = palavrasNormalizadas.slice(inicioRepeticao);
                inicioRepeticao = 0;
            }
        }
        return palavras.join(' ');
    };

    const juntarTrechoFinal = (textoAtual, novoTexto) => {
        const atual = String(textoAtual || '').replace(/\s+/g, ' ').trim();
        const novo = removerEcoInterno(novoTexto);
        if (!atual) return novo;
        if (!novo) return atual;

        const atualNormalizado = normalizarTextoDitado(atual);
        const novoNormalizado = normalizarTextoDitado(novo);
        if (
            atualNormalizado === novoNormalizado ||
            atualNormalizado.startsWith(novoNormalizado) ||
            atualNormalizado.includes(novoNormalizado)
        ) return atual;
        if (novoNormalizado.startsWith(atualNormalizado)) return novo;

        const palavrasNovas = novo.split(/\s+/);
        const palavrasAtuaisNormalizadas = normalizarTextoDitado(atual).split(' ').filter(Boolean);
        const palavrasNovasNormalizadas = normalizarTextoDitado(novo).split(' ').filter(Boolean);
        const limite = Math.min(palavrasAtuaisNormalizadas.length, palavrasNovasNormalizadas.length);
        let sobreposicao = 0;
        for (let tamanho = limite; tamanho > 0; tamanho--) {
            const fimAtual = palavrasAtuaisNormalizadas.slice(-tamanho).join(' ');
            const inicioNovo = palavrasNovasNormalizadas.slice(0, tamanho).join(' ');
            if (fimAtual === inicioNovo) {
                sobreposicao = tamanho;
                break;
            }
        }
        if (sobreposicao) {
            return `${atual} ${palavrasNovas.slice(sobreposicao).join(' ')}`.replace(/\s+/g, ' ').trim();
        }

        return `${atual} ${palavrasNovas.slice(sobreposicao).join(' ')}`.replace(/\s+/g, ' ').trim();
    };

    const textoBase = campoTexto.value.trim();
    let textoConfirmado = '';
    let textoProvisorio = '';
    let reinicioAgendado = false;
    ditadoProntuarioAtivo = true;

    const montarTextoDitado = () => {
        campoTexto.value = [textoBase, textoConfirmado, textoProvisorio]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trimStart();
    };

    const iniciarReconhecimento = () => {
        if (!ditadoProntuarioAtivo) return;
        reinicioAgendado = false;
        const reconhecimento = new APIReconhecimento();
        reconhecimento.lang = 'pt-BR';
        // A escuta contínua evita perder o começo da próxima frase após uma pausa.
        // Os resultados provisórios só são mostrados: apenas os finais entram no texto definitivo.
        reconhecimento.continuous = true;
        reconhecimento.interimResults = true;
        reconhecimento.maxAlternatives = 1;
        reconhecimentoProntuario = reconhecimento;
        const resultadosFinaisDoCiclo = new Set();

        reconhecimento.onstart = () => {
            if (ditadoProntuarioAtivo) botao.innerText = '⏹️ Encerrar ditado';
        };
        reconhecimento.onresult = evento => {
            let ultimoResultadoProvisorio = '';
            for (let i = evento.resultIndex; i < evento.results.length; i++) {
                const texto = String(evento.results[i][0]?.transcript || '').replace(/\s+/g, ' ').trim();
                if (!texto) continue;
                const assinatura = normalizarTextoDitado(texto);
                if (!assinatura) continue;

                if (!evento.results[i].isFinal) {
                    ultimoResultadoProvisorio = removerEcoInterno(texto);
                    continue;
                }

                const identificador = `${i}:${assinatura}`;
                if (resultadosFinaisDoCiclo.has(identificador)) continue;
                resultadosFinaisDoCiclo.add(identificador);
                textoConfirmado = juntarTrechoFinal(textoConfirmado, texto);
                textoProvisorio = '';
            }
            if (ultimoResultadoProvisorio) textoProvisorio = ultimoResultadoProvisorio;
            montarTextoDitado();
        };
        reconhecimento.onerror = evento => {
            if (evento.error === 'not-allowed' || evento.error === 'service-not-allowed') {
                ditadoProntuarioAtivo = false;
                reconhecimentoProntuario = null;
                botao.innerText = '🎙️ Iniciar ditado';
                alert('Não foi possível acessar o microfone. Autorize o uso do microfone no navegador e tente novamente.');
            } else if (evento.error === 'audio-capture') {
                ditadoProntuarioAtivo = false;
                reconhecimentoProntuario = null;
                botao.innerText = '🎙️ Iniciar ditado';
                alert('Não foi possível usar o microfone. Feche outros aplicativos que possam estar usando o microfone e tente novamente.');
            } else if (evento.error === 'network' && ditadoProntuarioAtivo) {
                botao.innerText = '🎙️ Reconectando o ditado…';
            }
        };
        reconhecimento.onend = () => {
            if (reconhecimentoProntuario === reconhecimento) reconhecimentoProntuario = null;
            textoProvisorio = '';
            montarTextoDitado();
            if (!ditadoProntuarioAtivo) {
                botao.innerText = '🎙️ Iniciar ditado';
                return;
            }
            // Alguns celulares encerram a escuta após silêncio. Reiniciamos sem
            // encerrar o ditado para o usuário, preservando as frases já reconhecidas.
            if (!reinicioAgendado) {
                reinicioAgendado = true;
                botao.innerText = '🎙️ Reconectando o ditado…';
                window.setTimeout(iniciarReconhecimento, 450);
            }
        };
        try {
            reconhecimento.start();
        } catch (erro) {
            if (ditadoProntuarioAtivo && !reinicioAgendado) {
                reinicioAgendado = true;
                window.setTimeout(iniciarReconhecimento, 700);
            }
        }
    };

    iniciarReconhecimento();
}
window.alternarDitadoProntuario = alternarDitadoProntuario;

function configurarPeriodoPadraoSidebar() {
    const inicioInput = document.getElementById('periodoConsultaInicio');
    const fimInput = document.getElementById('periodoConsultaFim');
    if (!inicioInput || !fimInput) return;

    const periodoMesAtual = obterPeriodoMesAtual();
    inicioInput.value = formatarDataISO(periodoMesAtual.inicio);
    // A projeção inicia no mês corrente e já inclui todo o mês seguinte.
    const hoje = new Date();
    const fimMesSeguinte = new Date(hoje.getFullYear(), hoje.getMonth() + 2, 0);
    fimInput.value = formatarDataISO(fimMesSeguinte);
}

function obterPeriodoConsultaPaciente() {
    const inicioInput = document.getElementById('periodoConsultaInicio');
    const fimInput = document.getElementById('periodoConsultaFim');
    const aviso = document.getElementById('aviso-periodo-paciente');

    if (!inicioInput || !fimInput) return null;

    const dataInicio = criarDataLocal(inicioInput.value);
    const dataFim = criarDataLocal(fimInput.value);

    if (!dataInicio || !dataFim) {
        if (aviso) aviso.innerText = 'Informe uma data inicial e uma data final válidas.';
        return null;
    }

    if (dataInicio > dataFim) {
        if (aviso) aviso.innerText = 'A data inicial não pode ser posterior à data final.';
        return null;
    }

    if (aviso) aviso.innerText = '';

    return { dataInicio, dataFim };
}

async function renderizarSidebarCalendarioPaciente(pacienteId, manterPeriodoAtual = false) {
    const sidebar = document.getElementById('sidebar-agenda-paciente');
    const resumoBox = document.getElementById('info-plano-resumo');
    const listaScroll = document.getElementById('lista-proximas-sessoes');
    if (!sidebar || !resumoBox || !listaScroll) return;

    const dataInicioStr = document.getElementById('dataInicial')?.value;
    const frequencia = document.getElementById('frequencia')?.value || 'Semanal';
    const horaPadrao = document.getElementById('horario')?.value || '';
    const modalidade = document.getElementById('modalidade')?.value || 'Presencial';
    const valor = Number(document.getElementById('valor')?.value || 0);
    const diaSemana = document.getElementById('diaSemana')?.value || 'Segunda';

    if (!dataInicioStr) {
        sidebar.style.display = 'none';
        return;
    }

    sidebar.style.display = 'block';
    const botaoAgendamentoExtra = document.getElementById('btnAgendamentoExtraPaciente');
    if (botaoAgendamentoExtra) {
        const pacienteEstaInativo = statusPacienteEhInativo(document.getElementById('statusVinculo')?.value);
        botaoAgendamentoExtra.style.display = pacienteId && pacienteId !== 'null' ? 'block' : 'none';
        botaoAgendamentoExtra.disabled = pacienteEstaInativo;
        botaoAgendamentoExtra.title = pacienteEstaInativo ? 'Pacientes inativos não recebem novos agendamentos.' : '';
    }
    if (!manterPeriodoAtual) configurarPeriodoPadraoSidebar();
    const periodo = obterPeriodoConsultaPaciente();
    if (!periodo) return;
    const horaExibResumo = horaPadrao ? horaPadrao.substring(0, 5) : '--:--';
    resumoBox.innerHTML = `
        <strong>Frequência atual:</strong> ${frequencia}<br>
        <strong>Horário fixo:</strong> ${horaExibResumo}<br>
        <strong>Modalidade Base:</strong> ${modalidade}<br>
        <strong>Valor Base:</strong> R$ ${valor.toFixed(2)}
    `;

    listaScroll.innerHTML = '<div style="font-size:12px; padding:10px;">Processando período...</div>';

    try {
        let agendamentos = [];
        if (pacienteId && pacienteId !== 'null' && bancoDados) {
            const res = await bancoDados
                .from('agendamentos')
                .select('*')
                .eq('paciente_id', pacienteId)
                .gte('data', formatarDataISO(periodo.dataInicio))
                .lte('data', formatarDataISO(periodo.dataFim));
            if (res.data) agendamentos = res.data;
        }

        // Na lateral do prontuário a conta recorrente deve seguir as sessões que
        // realmente serão exibidas, mesmo se alguma delas foi reagendada.
        const baseDaAgendaDoPaciente = {
            pacientes: [{
                id: pacienteId,
                nome: document.getElementById('nome')?.value || 'Paciente',
                status: document.getElementById('statusVinculo')?.value || 'Ativo'
            }],
            planos: [{
                paciente_id: pacienteId,
                data_inicio: dataInicioStr,
                dia_semana: diaSemana,
                frequencia,
                hora_padrao: horaPadrao,
                modalidade,
                valor
            }],
            agendamentos
        };
        const contasPagarPeriodo = contasNoPeriodo('pagar', periodo.dataInicio, periodo.dataFim, baseDaAgendaDoPaciente)
            .filter(conta => String(conta.pacienteId) === String(pacienteId));

        let htmlProxe = '';
        const dataBaseLoop = criarDataLocal(dataInicioStr);

        if (!dataBaseLoop) {
            listaScroll.innerHTML = '<div style="font-size:12px; color:#e53e3e; padding:10px;">Data de início inválida.</div>';
            return;
        }

        const pacienteInativo = statusPacienteEhInativo(document.getElementById('statusVinculo')?.value);
        const hoje = normalizarData(new Date());
        const totalDias = Math.round((periodo.dataFim.getTime() - periodo.dataInicio.getTime()) / (1000 * 60 * 60 * 24));

        for (let i = 0; i <= totalDias; i++) {
            const dataFoco = adicionarDias(periodo.dataInicio, i);
            const dataISO = formatarDataISO(dataFoco);
            // No prontuário arquivado o passado continua consultável; a partir de
            // hoje nenhuma projeção ou sessão futura deve ser apresentada.
            if (pacienteInativo && normalizarData(dataFoco) >= hoje) continue;
            const atendeRecorrencia = checarDataCorrespondeAoPlano(new Date(dataFoco), dataInicioStr, diaSemana, frequencia);
            const excecao = agendamentos.find(a => a.data === dataISO);
            // Reagendado é uma marca técnica para impedir que o cronograma recrie
            // a data original. Não é falta nem cancelamento clínico e não aparece.
            if (ehMarcadorDeReagendamento(excecao)) continue;

            if (atendeRecorrencia || excecao) {
                const exibData = formatarDataBR(dataFoco);
                const diasSemanaAbreviados = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
                const exibDiaSemana = diasSemanaAbreviados[dataFoco.getDay()];
                const exibHora = excecao ? (excecao.hora ? excecao.hora.substring(0, 5) : '--:--') : (horaPadrao ? horaPadrao.substring(0, 5) : '--:--');
                const exibValor = excecao && excecao.valor !== undefined ? excecao.valor : valor;
                const exibMod = excecao && excecao.modalidade ? excecao.modalidade : modalidade;
                const exibStatus = excecao ? excecao.status : 'Agendado';
                const classeStatusSide = MAPA_CLASSES_STATUS[exibStatus] || 'status-agendado';
                const pago = obterPagamentoAtendimento(pacienteId, dataISO);
                const contasDaData = contasPagarPeriodo.filter(conta => conta.data === dataISO && !sublocacaoDescontinuada(conta, dataISO));
                const textoContasPagar = contasDaData.map(conta => {
                    const categoria = conta.categoria === 'Outro' || conta.categoria === 'Manual'
                        ? 'Reg. Manual'
                        : (conta.categoria === 'Sublocacao' ? 'Sublocação' : (conta.categoria || 'Reg. Manual'));
                    const complemento = categoria === 'Reg. Manual' && conta.descricao ? ` - ${escaparHTML(conta.descricao)}` : '';
                    return `<div class="linha-conta-pagar">Conta a Pagar: <b>${escaparHTML(categoria)}</b>${complemento} | R$ ${Number(conta.valor || 0).toFixed(2)}${conta.pago ? ' | R$ Pago' : ''}</div>`;
                }).join('');

                htmlProxe += `
                    <div class="container-linha-bloco ${classeStatusSide}">
                        <div class="linha-data">${exibData} - ${exibDiaSemana} às ${exibHora} - ${exibMod}</div>
                        <div class="linha-status">Status: <b>${exibStatus}</b> | R$ ${Number(exibValor).toFixed(2)}${pago ? ' | Pago' : ''}</div>
                        ${textoContasPagar}
                        <button class="btn-tres-pontos-sidebar" title="Editar esta data" onclick="abrirEditorDiretoAgenda('${pacienteId}', '${dataISO}', '${exibHora}', '${exibMod}', '${Number(exibValor)}', '${exibStatus}')">...</button>
                    </div>
                `;
            }
        }

        listaScroll.innerHTML = htmlProxe || '<div style="font-size:12px; color:#718096; padding:10px;">Nenhuma sessão encontrada neste período.</div>';
    } catch (err) {
        console.error(err);
        listaScroll.innerHTML = '<div style="font-size:12px; color:#e53e3e; padding:10px;">Erro ao processar consulta do calendário.</div>';
    }
}

function normalizarHorarioParaLog(hora) {
    return String(hora || '').substring(0, 5);
}

function ehMarcadorDeReagendamento(agendamento) {
    const observacao = String(agendamento?.observacao || '');
    // Marcadores internos nunca são atendimento clínico. Eles existem somente
    // para impedir que o cronograma recrie uma data que foi movida/ocultada.
    // Por isso não podem aparecer como "Cancelado", gerar valores ou entrar
    // em relatórios.
    return agendamento?.status === 'Reagendado' || observacao.startsWith('__agenda_marcador:');
}

function ehAgendamentoReagendado(agendamento) {
    return String(agendamento?.observacao || '').startsWith('__agenda_origem:reagendamento:');
}

function ehAgendamentoExtraRegistrado(agendamento) {
    return String(agendamento?.observacao || '').startsWith('__agenda_origem:extra');
}

function detalhesAlteracaoAgendamento(dadosAntes, dadosDepois, escopo) {
    if (escopo !== 'somente') {
        return `Cronograma atualizado a partir de ${formatarDataBR(criarDataLocal(dadosDepois.data))}.`;
    }
    const antes = dadosAntes || {};
    const alteracoes = [];
    if (String(antes.data || '') !== String(dadosDepois.data || '')) {
        alteracoes.push(`Data: ${formatarDataBR(criarDataLocal(antes.data))} → ${formatarDataBR(criarDataLocal(dadosDepois.data))}`);
    }
    if (normalizarHorarioParaLog(antes.hora) !== normalizarHorarioParaLog(dadosDepois.hora)) {
        alteracoes.push(`Hora: ${normalizarHorarioParaLog(antes.hora) || '--:--'} → ${normalizarHorarioParaLog(dadosDepois.hora) || '--:--'}`);
    }
    if (String(antes.modalidade || '') !== String(dadosDepois.modalidade || '')) {
        alteracoes.push(`Modalidade: ${antes.modalidade || '—'} → ${dadosDepois.modalidade || '—'}`);
    }
    if (Number(antes.valor || 0) !== Number(dadosDepois.valor || 0)) {
        alteracoes.push(`Valor: ${formatarMoeda(antes.valor || 0)} → ${formatarMoeda(dadosDepois.valor || 0)}`);
    }
    if (String(antes.status || '') !== String(dadosDepois.status || '')) {
        alteracoes.push(`Status: ${antes.status || '—'} → ${dadosDepois.status || '—'}`);
    }
    const dataReferencia = dadosDepois.data || antes.data;
    return `Sessão de ${formatarDataBR(criarDataLocal(dataReferencia))}: ${alteracoes.join(' | ') || 'dados confirmados sem alteração de campos.'}.`;
}

async function executarSalvamentoPorEscopo(pacienteId, dataOriginalISO, novaDataISO, novaHora, novaMod, novoVal, statusSessao, escopo, novaFreq) {
    if (!bancoDados) return false;
    try {
        let dadosAntes = null;
        if (escopo === 'somente') {
            const { data } = await bancoDados.from('agendamentos').select('id, data, hora, modalidade, valor, status, observacao')
                .eq('paciente_id', pacienteId).eq('data', dataOriginalISO);
            dadosAntes = data?.[0] || { data: dataOriginalISO, origem: 'cronograma recorrente' };
        } else {
            const { data } = await bancoDados.from('planos_atendimento').select('id, data_inicio, dia_semana, frequencia, hora_padrao, modalidade, valor')
                .eq('paciente_id', pacienteId);
            dadosAntes = data?.[0] || null;
        }
        if (escopo === 'somente') {
            let precisaMarcadorDeReagendamento = false;
            let observacaoDestino = dadosAntes?.observacao || null;

            if (novaDataISO !== dataOriginalISO) {
                const { data: planosOrigem, error: erroPlanoOrigem } = await bancoDados
                    .from('planos_atendimento')
                    .select('data_inicio, dia_semana, frequencia, ativo')
                    .eq('paciente_id', pacienteId);
                if (erroPlanoOrigem) throw erroPlanoOrigem;
                precisaMarcadorDeReagendamento = (planosOrigem || []).some(plano =>
                    plano.ativo !== false && checarDataCorrespondeAoPlano(criarDataLocal(dataOriginalISO), plano.data_inicio, plano.dia_semana, plano.frequencia)
                );
                // A nova data mantém a frequência clínica de origem, sem ser
                // classificada como "Extra" no histórico.
                if (precisaMarcadorDeReagendamento) observacaoDestino = `__agenda_origem:reagendamento:${dataOriginalISO}`;
            }

            const payload = {
                paciente_id: pacienteId, data: novaDataISO, hora: novaHora,
                modalidade: novaMod, valor: novoVal, status: statusSessao,
                observacao: observacaoDestino
            };
            if (novaDataISO !== dataOriginalISO) {
                // Primeiro removemos qualquer registro anterior desse paciente nessa data;
                // assim uma alteração pontual nunca deixa a sessão antiga duplicada.
                const { error: erroLimparDataOriginal } = await bancoDados
                    .from('agendamentos')
                    .delete()
                    .eq('paciente_id', pacienteId)
                    .eq('data', dataOriginalISO);
                if (erroLimparDataOriginal) throw erroLimparDataOriginal;

                if (precisaMarcadorDeReagendamento) {
                    // Este marcador é técnico: bloqueia a recorrência original,
                    // porém não representa cancelamento, falta ou valor a cobrar.
                    // O status permanece Agendado porque o marcador é ocultado
                    // pelas telas; assim nunca grava um cancelamento indevido.
                    const { error: erroSalvarMarcador } = await bancoDados
                        .from('agendamentos')
                        .insert([{
                            paciente_id: pacienteId, data: dataOriginalISO, hora: novaHora,
                            status: 'Agendado', modalidade: novaMod, valor: 0,
                            observacao: `__agenda_marcador:reagendamento:${novaDataISO}`
                        }]);
                    if (erroSalvarMarcador) throw erroSalvarMarcador;
                }
            }

            // Há apenas uma ocorrência por paciente/data. Limpar antes de inserir também
            // corrige duplicações antigas que possam ter ficado salvas no banco.
            const { error: erroLimparNovaData } = await bancoDados
                .from('agendamentos')
                .delete()
                .eq('paciente_id', pacienteId)
                .eq('data', novaDataISO);
            if (erroLimparNovaData) throw erroLimparNovaData;

            const { error: erroSalvarNovaData } = await bancoDados.from('agendamentos').insert([payload]);
            if (erroSalvarNovaData) throw erroSalvarNovaData;
        } else {
            const objData = criarDataLocal(novaDataISO);
            const diasTexto = ['Domingo', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado'];
            const payloadPlano = { data_inicio: novaDataISO, dia_semana: diasTexto[objData.getDay()], hora_padrao: novaHora, valor: novoVal, modalidade: novaMod };
            if (novaFreq) payloadPlano.frequencia = novaFreq;
            await bancoDados.from('planos_atendimento').update(payloadPlano).eq('paciente_id', pacienteId);
            await bancoDados.from('agendamentos').delete().eq('paciente_id', pacienteId).gte('data', dataOriginalISO);
        }
        const pacienteNome = await obterNomePacienteParaLog(pacienteId);
        const dadosDepoisLog = { data: novaDataISO, hora: novaHora, modalidade: novaMod, valor: novoVal, status: statusSessao, frequencia: novaFreq, escopo };
        await registrarLogSistema({
            acao: escopo === 'somente' ? 'Agendamento alterado' : 'Cronograma do paciente alterado',
            entidade: escopo === 'somente' ? 'agendamento' : 'plano_atendimento',
            entidadeId: pacienteId,
            pacienteId,
            pacienteNome,
            detalhes: detalhesAlteracaoAgendamento(dadosAntes, dadosDepoisLog, escopo),
            dadosAntes,
            dadosDepois: dadosDepoisLog
        });
        alert('Modificações salvas com sucesso!');
        return true;
    } catch (e) {
        console.error(e);
        alert('Erro ao salvar modificações.');
        return false;
    }
}


async function buscarBaseFinanceira(inicio = null, fim = null) {
    if (!bancoDados) return null;
    const [pacientesResposta, planosResposta, agendamentos] = await Promise.all([
        bancoDados.from('pacientes').select('id, nome, status').order('nome'),
        bancoDados.from('planos_atendimento').select('*'),
        consultarAgendamentosPorPeriodo(inicio ? formatarDataISO(inicio) : '', fim ? formatarDataISO(fim) : '')
    ]);
    if (pacientesResposta.error) throw pacientesResposta.error;
    if (planosResposta.error) throw planosResposta.error;
    return { pacientes: pacientesResposta.data || [], planos: planosResposta.data || [], agendamentos };
}

function montarOcorrenciasFinanceiras(base, dataInicio, dataFim, pacienteFiltro = '', incluirHistoricoDeInativos = false) {
    if (!base || !dataInicio || !dataFim) return [];
    const mapaPacientes = {};
    base.pacientes.forEach(paciente => mapaPacientes[paciente.id] = paciente);
    const hojeISO = formatarDataISO(normalizarData(new Date()));
    const pacienteDisponivelNaData = (pacienteId, dataISO) => {
        const paciente = mapaPacientes[pacienteId];
        if (!paciente) return false;
        return !statusPacienteEhInativo(paciente) || (incluirHistoricoDeInativos && dataISO < hojeISO);
    };

    const ocorrencias = [];
    const totalDias = Math.round((normalizarData(dataFim).getTime() - normalizarData(dataInicio).getTime()) / (1000 * 60 * 60 * 24));

    for (let i = 0; i <= totalDias; i++) {
        const dataFoco = adicionarDias(dataInicio, i);
        const dataISO = formatarDataISO(dataFoco);
        const especificosDia = base.agendamentos.filter(a => a.data === dataISO);

        especificosDia.forEach(ag => {
            if (!pacienteDisponivelNaData(ag.paciente_id, dataISO)) return;
            if (pacienteFiltro && String(ag.paciente_id) !== String(pacienteFiltro)) return;
            if (ehMarcadorDeReagendamento(ag)) return;

            const planoOrigem = base.planos.find(pl => pl.paciente_id === ag.paciente_id) || {};
            const valor = Number(ag.valor ?? planoOrigem.valor ?? 0);
            // Uma sessão cancelada ou com falta pode ter taxa a cobrar. Por isso,
            // qualquer status com valor continua como lançamento financeiro.
            if (valor <= 0) return;
            const pago = obterPagamentoAtendimento(ag.paciente_id, dataISO);

            ocorrencias.push({
                pacienteId: ag.paciente_id,
                pacienteNome: mapaPacientes[ag.paciente_id].nome || 'Paciente sem nome',
                dataISO,
                dataObj: dataFoco,
                hora: ag.hora ? ag.hora.substring(0, 5) : (planoOrigem.hora_padrao ? planoOrigem.hora_padrao.substring(0, 5) : '--:--'),
                modalidade: ag.modalidade || planoOrigem.modalidade || 'Presencial',
                valor,
                status: ag.status || 'Agendado',
                pago
            });
        });

        base.planos.forEach(plano => {
            if (!pacienteDisponivelNaData(plano.paciente_id, dataISO)) return;
            // Um plano desativado não volta a criar sessões retroativamente: os
            // agendamentos históricos efetivamente salvos seguem consultáveis.
            if (plano.ativo === false) return;
            if (pacienteFiltro && String(plano.paciente_id) !== String(pacienteFiltro)) return;
            const possuiExcecao = especificosDia.some(e => e.paciente_id === plano.paciente_id);
            if (possuiExcecao) return;
            if (!checarDataCorrespondeAoPlano(new Date(dataFoco), plano.data_inicio, plano.dia_semana, plano.frequencia)) return;

            const pago = obterPagamentoAtendimento(plano.paciente_id, dataISO);
            const valor = Number(plano.valor || 0);
            if (valor <= 0) return;
            ocorrencias.push({
                pacienteId: plano.paciente_id,
                pacienteNome: mapaPacientes[plano.paciente_id].nome || 'Paciente sem nome',
                dataISO,
                dataObj: dataFoco,
                hora: plano.hora_padrao ? plano.hora_padrao.substring(0, 5) : '--:--',
                modalidade: plano.modalidade || 'Presencial',
                valor,
                status: 'Agendado',
                pago
            });
        });
    }

    return ocorrencias.sort((a, b) => a.dataISO.localeCompare(b.dataISO) || a.pacienteNome.localeCompare(b.pacienteNome));
}

function calcularTotaisFinanceiros(ocorrencias) {
    const previsto = ocorrencias.reduce((total, item) => total + Number(item.valor || 0), 0);
    const recebido = ocorrencias.filter(item => item.pago).reduce((total, item) => total + Number(item.valor || 0), 0);
    // Todo atendimento previsto e ainda nao marcado como pago compoe o valor a receber,
    // inclusive os que ainda ocorrerao dentro do periodo selecionado.
    const aReceber = ocorrencias
        .filter(item => !item.pago)
        .reduce((total, item) => total + Number(item.valor || 0), 0);
    return { previsto, recebido, aReceber };
}

function transformarContasReceberEmLinhas(contas) {
    return contas.map(conta => ({
        pacienteId: '', pacienteNome: conta.descricao || 'Conta manual', dataISO: conta.data,
        dataObj: criarDataLocal(conta.data), hora: '--:--', modalidade: 'Reg. Manual', valor: Number(conta.valor || 0),
        status: 'Conta a receber', pago: Boolean(conta.pago), tipoConta: 'receber', contaId: conta.id
    }));
}

function transformarContasPagarEmLinhas(contas) {
    return contas.map(conta => {
        const categoria = conta.categoria === 'Outro' || conta.categoria === 'Manual'
            ? 'Reg. Manual'
            : (conta.categoria === 'Sublocacao' ? 'Sublocação' : (conta.categoria || 'Reg. Manual'));
        return {
        pacienteId: conta.pacienteId || '', pacienteNome: conta.pacienteNome || conta.descricao || conta.categoria || 'Conta a pagar', dataISO: conta.data,
        dataObj: criarDataLocal(conta.data), hora: '--:--', modalidade: categoria, valor: Number(conta.valor || 0),
        status: 'Conta a pagar', pago: Boolean(conta.pago), tipoConta: 'pagar', contaId: conta.contaId || conta.id,
        recorrente: Boolean(conta.recorrente), chavePagamento: conta.chavePagamento || ''
    };
    });
}

function obterStatusAtendimentoDaLinhaFinanceira(linha, base) {
    if (!linha?.pacienteId || !linha?.dataISO || !base) return '—';

    const agendamento = (base.agendamentos || []).find(item =>
        String(item.paciente_id) === String(linha.pacienteId) && item.data === linha.dataISO
    );
    if (agendamento) return agendamento.status || 'Agendado';

    const plano = (base.planos || []).find(item =>
        String(item.paciente_id) === String(linha.pacienteId)
        && checarDataCorrespondeAoPlano(criarDataLocal(linha.dataISO), item.data_inicio, item.dia_semana, item.frequencia)
    );
    return plano ? 'Agendado' : '—';
}

function atualizarCardsFinanceiros(totais, pagarEmAberto, ids = {}, pagarConsideradoNoSaldo = pagarEmAberto) {
    // Uma despesa continua comprometendo o saldo depois de marcada como paga.
    // A marcação altera apenas a pendência, e não o custo financeiro do período.
    const saldo = totais.previsto - pagarConsideradoNoSaldo;
    if (document.getElementById(ids.previsto || 'previsaoMesAtual')) document.getElementById(ids.previsto || 'previsaoMesAtual').innerText = formatarMoeda(totais.previsto);
    if (document.getElementById(ids.recebido || 'recebidosMesAtual')) document.getElementById(ids.recebido || 'recebidosMesAtual').innerText = formatarMoeda(totais.recebido);
    if (document.getElementById(ids.aberto || 'aReceberMesAtual')) document.getElementById(ids.aberto || 'aReceberMesAtual').innerText = formatarMoeda(totais.aReceber);
    if (document.getElementById(ids.pagar || 'contasPagarMesAtual')) document.getElementById(ids.pagar || 'contasPagarMesAtual').innerText = formatarMoeda(pagarEmAberto);
    if (document.getElementById(ids.saldo || 'saldoMesAtual')) document.getElementById(ids.saldo || 'saldoMesAtual').innerText = formatarMoeda(saldo);
}

function atualizarTitulosDashboardPorPeriodo() {
    const titulosPadrao = {
        tituloPrevisaoDashboard: 'Previsão Mês Atual',
        tituloRecebidosDashboard: 'Pagamentos Recebidos',
        tituloReceberDashboard: 'R$ a Receber',
        tituloPagarDashboard: 'Contas a Pagar',
        tituloSaldoDashboard: 'R$ Saldo'
    };
    const titulosFiltrados = {
        tituloPrevisaoDashboard: 'Previsão no Período',
        tituloRecebidosDashboard: 'Recebidos no Período',
        tituloReceberDashboard: 'R$ a Receber no Período',
        tituloPagarDashboard: 'Contas a Pagar no Período',
        tituloSaldoDashboard: 'R$ Saldo do Período'
    };
    const titulos = filtroAgendaAtivo ? titulosFiltrados : titulosPadrao;
    Object.entries(titulos).forEach(([id, texto]) => {
        const elemento = document.getElementById(id);
        if (elemento) elemento.innerText = texto;
    });
}

async function atualizarIndicadoresFinanceirosDashboard() {
    try {
        await sincronizarFinanceiroComBanco();
        const periodo = obterPeriodoFinanceiroDashboard();
        const base = await buscarBaseFinanceira(periodo.inicio, periodo.fim);
        if (!base) return;
        const contasReceber = filtrarContasParaRelatorio(contasNoPeriodo('receber', periodo.inicio, periodo.fim, base), base);
        const contasPagar = filtrarContasDePacientesAtivos(contasNoPeriodo('pagar', periodo.inicio, periodo.fim, base), base);
        const ocorrencias = montarOcorrenciasFinanceiras(base, periodo.inicio, periodo.fim, '', true).concat(transformarContasReceberEmLinhas(contasReceber));
        const totais = calcularTotaisFinanceiros(ocorrencias);
        const pagarEmAberto = totalizarContas(contasPagar, true);
        const pagarConsideradoNoSaldo = totalizarContas(contasPagar);
        atualizarCardsFinanceiros(totais, pagarEmAberto, {}, pagarConsideradoNoSaldo);
        atualizarTitulosDashboardPorPeriodo();
    } catch (err) {
        console.error(err);
    }
}

function obterPeriodoIndicadoresEstrategicos() {
    const inicioInput = document.getElementById('indicadoresInicio');
    const fimInput = document.getElementById('indicadoresFim');
    const periodoPadrao = obterPeriodoMesAtual();

    if (inicioInput && !inicioInput.value) inicioInput.value = formatarDataISO(periodoPadrao.inicio);
    if (fimInput && !fimInput.value) fimInput.value = formatarDataISO(periodoPadrao.fim);

    const inicioInformado = criarDataLocal(inicioInput?.value) || periodoPadrao.inicio;
    const fimInformado = criarDataLocal(fimInput?.value) || periodoPadrao.fim;
    const periodo = inicioInformado <= fimInformado
        ? { inicio: inicioInformado, fim: fimInformado }
        : { inicio: fimInformado, fim: inicioInformado };

    if (inicioInput) inicioInput.value = formatarDataISO(periodo.inicio);
    if (fimInput) fimInput.value = formatarDataISO(periodo.fim);
    return periodo;
}

function definirPeriodoIndicadoresMesAtual() {
    const periodo = obterPeriodoMesAtual();
    const inicioInput = document.getElementById('indicadoresInicio');
    const fimInput = document.getElementById('indicadoresFim');
    if (inicioInput) inicioInput.value = formatarDataISO(periodo.inicio);
    if (fimInput) fimInput.value = formatarDataISO(periodo.fim);
    carregarIndicadoresEstrategicos();
}
window.definirPeriodoIndicadoresMesAtual = definirPeriodoIndicadoresMesAtual;

function percentualIndicador(parte, total) {
    if (!total) return 0;
    return Math.round((Number(parte || 0) / Number(total || 0)) * 100);
}

function formatarDiaMes(data) {
    return `${String(data.getDate()).padStart(2, '0')}/${String(data.getMonth() + 1).padStart(2, '0')}`;
}

function criarListaDistribuicaoIndicadores(itens, total, classeCor = 'azul') {
    const itensVisiveis = itens.filter(item => Number(item.valor || 0) > 0);
    if (!itensVisiveis.length) return '<p class="painel-sem-dados">Sem registros neste período.</p>';
    return `<div class="lista-distribuicao-indicadores">${itensVisiveis.map((item, indice) => {
        const porcentagem = percentualIndicador(item.valor, total);
        const sufixoClasse = item.classe || `${classeCor}-${indice % 4}`;
        return `<div class="linha-distribuicao-indicadores">
            <div class="linha-distribuicao-cabecalho"><span>${escaparHTML(item.rotulo)}</span><strong>${item.textoValor || `${item.valor} (${porcentagem}%)`}</strong></div>
            <div class="barra-distribuicao"><span class="barra-distribuicao-preenchimento ${sufixoClasse}" style="width:${porcentagem}%"></span></div>
        </div>`;
    }).join('')}</div>`;
}

function criarGraficoFinanceiroIndicadores(lancamentos, inicio, fim) {
    const totalDias = Math.max(0, Math.round((normalizarData(fim).getTime() - normalizarData(inicio).getTime()) / (1000 * 60 * 60 * 24)));
    // Em períodos maiores, aumentamos a faixa para manter o gráfico legível
    // sem esconder valores em uma rolagem horizontal extensa.
    const tamanhoFaixa = totalDias > 84 ? Math.ceil((totalDias + 1) / 12) : 7;
    const quantidadeFaixas = Math.max(1, Math.ceil((totalDias + 1) / tamanhoFaixa));
    const faixas = Array.from({ length: quantidadeFaixas }, (_, indice) => {
        const inicioFaixa = adicionarDias(inicio, indice * tamanhoFaixa);
        const fimCalculado = adicionarDias(inicioFaixa, tamanhoFaixa - 1);
        const fimFaixa = fimCalculado > fim ? fim : fimCalculado;
        return { inicio: inicioFaixa, fim: fimFaixa, previsto: 0, recebido: 0 };
    });

    lancamentos.forEach(lancamento => {
        if (!lancamento.dataObj) return;
        const diasDesdeInicio = Math.round((normalizarData(lancamento.dataObj).getTime() - normalizarData(inicio).getTime()) / (1000 * 60 * 60 * 24));
        const indice = Math.floor(diasDesdeInicio / tamanhoFaixa);
        if (!faixas[indice]) return;
        const valor = Number(lancamento.valor || 0);
        faixas[indice].previsto += valor;
        if (lancamento.pago) faixas[indice].recebido += valor;
    });

    const maiorValor = Math.max(1, ...faixas.flatMap(faixa => [faixa.previsto, faixa.recebido]));
    return `<div class="grafico-financeiro-estrategico">${faixas.map(faixa => {
        const previstoPct = Math.max(faixa.previsto ? 5 : 0, Math.round((faixa.previsto / maiorValor) * 100));
        const recebidoPct = Math.max(faixa.recebido ? 5 : 0, Math.round((faixa.recebido / maiorValor) * 100));
        return `<div class="grupo-grafico-financeiro">
            <div class="grupo-grafico-rotulo">${formatarDiaMes(faixa.inicio)}–${formatarDiaMes(faixa.fim)}</div>
            <div class="grupo-grafico-barras">
                <span class="barra-grafico barra-grafico-previsto" style="width:${previstoPct}%" title="Previsto: ${formatarMoeda(faixa.previsto)}"></span>
                <span class="barra-grafico barra-grafico-recebido" style="width:${recebidoPct}%" title="Recebido: ${formatarMoeda(faixa.recebido)}"></span>
            </div>
            <div class="grupo-grafico-valores"><span>${formatarMoeda(faixa.previsto)}</span><span>${formatarMoeda(faixa.recebido)}</span></div>
        </div>`;
    }).join('')}</div>`;
}

function criarEvolucaoFinanceiraIndicadores(lancamentos, contasPagar, inicio, fim) {
    const totalDias = Math.max(0, Math.round((normalizarData(fim).getTime() - normalizarData(inicio).getTime()) / (1000 * 60 * 60 * 24)));
    const tamanhoFaixa = totalDias > 184 ? 30 : (totalDias > 62 ? 14 : 7);
    const quantidadeFaixas = Math.max(1, Math.ceil((totalDias + 1) / tamanhoFaixa));
    const faixas = Array.from({ length: quantidadeFaixas }, (_, indice) => {
        const inicioFaixa = adicionarDias(inicio, indice * tamanhoFaixa);
        const fimCalculado = adicionarDias(inicioFaixa, tamanhoFaixa - 1);
        return {
            inicio: inicioFaixa,
            fim: fimCalculado > fim ? fim : fimCalculado,
            recebido: 0,
            emAberto: 0,
            despesas: 0,
            saldoAcumulado: 0
        };
    });

    const obterFaixa = dataReferencia => {
        const data = dataReferencia instanceof Date ? normalizarData(dataReferencia) : criarDataLocal(dataReferencia);
        if (!data) return null;
        const diasDesdeInicio = Math.round((data.getTime() - normalizarData(inicio).getTime()) / (1000 * 60 * 60 * 24));
        return faixas[Math.floor(diasDesdeInicio / tamanhoFaixa)] || null;
    };

    lancamentos.forEach(lancamento => {
        const faixa = obterFaixa(lancamento.dataObj || lancamento.dataISO);
        if (!faixa) return;
        const valor = Number(lancamento.valor || 0);
        if (lancamento.pago) faixa.recebido += valor;
        else faixa.emAberto += valor;
    });
    (contasPagar || []).forEach(conta => {
        const faixa = obterFaixa(conta.data || conta.dataISO || conta.dataObj);
        if (faixa) faixa.despesas += Number(conta.valor || 0);
    });

    let saldoAcumulado = 0;
    faixas.forEach(faixa => {
        saldoAcumulado += faixa.recebido - faixa.despesas;
        faixa.saldoAcumulado = saldoAcumulado;
    });
    const maiorValor = Math.max(1, ...faixas.flatMap(faixa => [faixa.recebido, faixa.emAberto, faixa.despesas]));

    return `<div class="evolucao-financeira-indicadores">${faixas.map(faixa => {
        const percentual = valor => Math.max(valor ? 5 : 0, Math.round((valor / maiorValor) * 100));
        const classeSaldo = faixa.saldoAcumulado >= 0 ? 'saldo-positivo' : 'saldo-negativo';
        return `<article class="faixa-evolucao-financeira">
            <div class="faixa-evolucao-cabecalho">
                <strong>${formatarDiaMes(faixa.inicio)}–${formatarDiaMes(faixa.fim)}</strong>
                <span>Saldo acumulado <b class="${classeSaldo}">${formatarMoeda(faixa.saldoAcumulado)}</b></span>
            </div>
            <div class="linhas-evolucao-financeira">
                <div><span>Recebido</span><i><b class="evolucao-recebido" style="width:${percentual(faixa.recebido)}%"></b></i><strong>${formatarMoeda(faixa.recebido)}</strong></div>
                <div><span>Em aberto</span><i><b class="evolucao-aberto" style="width:${percentual(faixa.emAberto)}%"></b></i><strong>${formatarMoeda(faixa.emAberto)}</strong></div>
                <div><span>Despesas</span><i><b class="evolucao-despesas" style="width:${percentual(faixa.despesas)}%"></b></i><strong>${formatarMoeda(faixa.despesas)}</strong></div>
            </div>
        </article>`;
    }).join('')}</div>`;
}

function criarFaturamentoMensalIndicadores(lancamentos, contasPagar, ano) {
    const nomesMeses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const meses = nomesMeses.map((nome, indice) => ({ nome, indice, faturado: 0, recebido: 0, despesas: 0 }));
    const registrar = (colecao, tipo) => (colecao || []).forEach(item => {
        const data = item.dataObj instanceof Date ? item.dataObj : criarDataLocal(item.dataISO || item.data);
        if (!data || data.getFullYear() !== ano) return;
        const mes = meses[data.getMonth()];
        const valor = Number(item.valor || 0);
        if (tipo === 'lancamento') {
            mes.faturado += valor;
            if (item.pago) mes.recebido += valor;
        } else {
            mes.despesas += valor;
        }
    });
    registrar(lancamentos, 'lancamento');
    registrar(contasPagar, 'despesa');

    return `<div class="faturamento-anual-indicadores">${meses.map(mes => {
        const emAberto = mes.faturado - mes.recebido;
        const saldo = mes.recebido - mes.despesas;
        const classeSaldo = saldo >= 0 ? 'saldo-positivo' : 'saldo-negativo';
        return `<article class="card-faturamento-mensal">
            <h5>${mes.nome}</h5>
            <div><span>Faturado</span><strong>${formatarMoeda(mes.faturado)}</strong></div>
            <div><span>Recebido</span><strong class="faturamento-recebido">${formatarMoeda(mes.recebido)}</strong></div>
            <div><span>Em aberto</span><strong class="faturamento-aberto">${formatarMoeda(emAberto)}</strong></div>
            <div class="faturamento-saldo"><span>Saldo</span><strong class="${classeSaldo}">${formatarMoeda(saldo)}</strong></div>
        </article>`;
    }).join('')}</div>`;
}

function resumoAtrasosPorMes(lancamentos) {
    const meses = new Map();
    lancamentos.forEach(lancamento => {
        const chave = String(lancamento.dataISO || '').slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(chave)) return;
        if (!meses.has(chave)) meses.set(chave, 0);
        meses.set(chave, meses.get(chave) + Number(lancamento.valor || 0));
    });
    const nomesMeses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    return Array.from(meses.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([chave, valor]) => {
            const [ano, mes] = chave.split('-');
            return `${nomesMeses[Number(mes) - 1]}/${ano}: ${formatarMoeda(valor)}`;
        });
}

function obterInicioHistoricoFinanceiro(base, dataLimite) {
    const limiteISO = formatarDataISO(dataLimite);
    const datas = [
        ...(base?.agendamentos || []).map(item => item.data),
        ...(base?.planos || []).map(item => item.data_inicio),
        ...obterContasManuais().map(item => item.data)
    ]
        .filter(data => /^\d{4}-\d{2}-\d{2}$/.test(String(data || '')) && data <= limiteISO)
        .sort();

    return criarDataLocal(datas[0]) || new Date(dataLimite.getFullYear(), 0, 1);
}

function criarRankingPacientesIndicadores(lancamentos) {
    const ranking = new Map();
    lancamentos.filter(item => item.pacienteId).forEach(item => {
        const chave = String(item.pacienteId);
        if (!ranking.has(chave)) ranking.set(chave, { nome: item.pacienteNome || 'Paciente sem nome', valor: 0, aberto: 0, sessoes: 0 });
        const paciente = ranking.get(chave);
        paciente.valor += Number(item.valor || 0);
        paciente.sessoes += 1;
        if (!item.pago) paciente.aberto += Number(item.valor || 0);
    });

    const pacientes = Array.from(ranking.values()).sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome)).slice(0, 5);
    if (!pacientes.length) return '<p class="painel-sem-dados">Sem valores de atendimentos registrados neste período.</p>';
    return `<ol class="ranking-pacientes-indicadores">${pacientes.map((paciente, indice) => `<li>
        <span class="ranking-posicao">${indice + 1}</span>
        <div><strong>${escaparHTML(paciente.nome)}</strong><small>${paciente.sessoes} atendimento${paciente.sessoes === 1 ? '' : 's'} · Em aberto: ${formatarMoeda(paciente.aberto)}</small></div>
        <b>${formatarMoeda(paciente.valor)}</b>
    </li>`).join('')}</ol>`;
}

function criarAlertasIndicadores({ emAtraso, atrasosPorMes, canceladosComValor, faltasComValor, taxaRecebimento }) {
    const alertas = [];
    if (emAtraso.quantidade) alertas.push({ tipo: 'critico', titulo: 'Valores em atraso', texto: `${emAtraso.quantidade} lançamento${emAtraso.quantidade === 1 ? '' : 's'} em aberto de meses anteriores: ${atrasosPorMes.join(' · ')}. Total: ${formatarMoeda(emAtraso.valor)}.` });
    if (faltasComValor.quantidade) alertas.push({ tipo: 'atencao', titulo: 'Faltas com valor', texto: `${faltasComValor.quantidade} falta${faltasComValor.quantidade === 1 ? '' : 's'} com valor financeiro no período: ${formatarMoeda(faltasComValor.valor)}.` });
    if (canceladosComValor.quantidade) alertas.push({ tipo: 'atencao', titulo: 'Cancelamentos com taxa', texto: `${canceladosComValor.quantidade} cancelamento${canceladosComValor.quantidade === 1 ? '' : 's'} com valor financeiro no período: ${formatarMoeda(canceladosComValor.valor)}.` });
    if (!alertas.length) alertas.push({ tipo: 'positivo', titulo: 'Acompanhamento em dia', texto: `Nenhum valor vencido foi identificado. Taxa de recebimento atual: ${taxaRecebimento}%.` });

    return `<div class="lista-alertas-indicadores">${alertas.map(alerta => `<article class="alerta-indicador alerta-${alerta.tipo}"><strong>${alerta.titulo}</strong><span>${alerta.texto}</span></article>`).join('')}</div>`;
}

async function carregarIndicadoresEstrategicos() {
    const conteudo = document.getElementById('conteudoIndicadores');
    const descricaoPeriodo = document.getElementById('periodoIndicadoresDescricao');
    if (!conteudo || !bancoDados) return;

    const periodo = obterPeriodoIndicadoresEstrategicos();
    const haviaConteudo = iniciarAtualizacaoSemApagar(conteudo, '<p class="painel-carregando">Atualizando visão estratégica...</p>');
    const textoPeriodo = `Período analisado: ${formatarDataBR(periodo.inicio)} a ${formatarDataBR(periodo.fim)}`;
    if (descricaoPeriodo) descricaoPeriodo.textContent = haviaConteudo ? `${textoPeriodo} · Atualizando em segundo plano...` : textoPeriodo;

    try {
        await sincronizarFinanceiroComBanco();
        const base = await buscarBaseFinanceira();
        if (!base) throw new Error('Base financeira indisponível.');

        const contasReceber = filtrarContasParaRelatorio(contasNoPeriodo('receber', periodo.inicio, periodo.fim, base), base);
        const contasPagar = filtrarContasDePacientesAtivos(contasNoPeriodo('pagar', periodo.inicio, periodo.fim, base), base);
        const atendimentosFinanceiros = montarOcorrenciasFinanceiras(base, periodo.inicio, periodo.fim, '', true);
        const lancamentos = atendimentosFinanceiros.concat(transformarContasReceberEmLinhas(contasReceber));
        const anoReferencia = periodo.fim.getFullYear();
        const inicioAno = new Date(anoReferencia, 0, 1);
        const fimAno = new Date(anoReferencia, 11, 31);
        const contasReceberAno = filtrarContasParaRelatorio(contasNoPeriodo('receber', inicioAno, fimAno, base), base);
        const contasPagarAno = filtrarContasDePacientesAtivos(contasNoPeriodo('pagar', inicioAno, fimAno, base), base);
        const atendimentosFinanceirosAno = montarOcorrenciasFinanceiras(base, inicioAno, fimAno, '', true);
        const lancamentosAno = atendimentosFinanceirosAno.concat(transformarContasReceberEmLinhas(contasReceberAno));
        const historico = montarOcorrenciasHistoricoAgendamentos(base, periodo.inicio, periodo.fim);
        const totais = calcularTotaisFinanceiros(lancamentos);
        const totalPagar = totalizarContas(contasPagar);
        const saldoProjetado = totais.previsto - totalPagar;
        const hoje = normalizarData(new Date());
        const primeiroDiaMesAtualISO = formatarDataISO(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
        // Valores do mês corrente aparecem nos totais do topo. Atraso é apenas
        // o que segue em aberto após o fechamento do respectivo mês.
        const ultimoDiaMesAnterior = new Date(hoje.getFullYear(), hoje.getMonth(), 0);
        const inicioHistoricoFinanceiro = obterInicioHistoricoFinanceiro(base, ultimoDiaMesAnterior);
        const contasReceberEmAtraso = filtrarContasParaRelatorio(
            contasNoPeriodo('receber', inicioHistoricoFinanceiro, ultimoDiaMesAnterior, base),
            base
        );
        const atendimentosEmAtraso = montarOcorrenciasFinanceiras(
            base,
            inicioHistoricoFinanceiro,
            ultimoDiaMesAnterior,
            '',
            true
        );
        const emAtrasoItens = atendimentosEmAtraso
            .concat(transformarContasReceberEmLinhas(contasReceberEmAtraso))
            .filter(item => !item.pago && item.dataISO < primeiroDiaMesAtualISO);
        const atrasosPorMes = resumoAtrasosPorMes(emAtrasoItens);
        const canceladosComValorItens = atendimentosFinanceiros.filter(item => item.status === 'Cancelado');
        const faltasComValorItens = atendimentosFinanceiros.filter(item => item.status === 'Falta');
        const totalEncerrados = historico.filter(item => ['Realizado', 'Falta', 'Cancelado'].includes(item.status)).length;
        const realizados = historico.filter(item => item.status === 'Realizado').length;
        const efetividade = percentualIndicador(realizados, totalEncerrados);
        const taxaRecebimento = percentualIndicador(totais.recebido, totais.previsto);
        const valorItens = itens => itens.reduce((total, item) => total + Number(item.valor || 0), 0);
        const statusOrdem = ['Agendado', 'Realizado', 'Falta', 'Cancelado'];
        const dadosStatus = statusOrdem.map(status => ({
            rotulo: status === 'Realizado' ? 'Realizado (Presença)' : status,
            valor: historico.filter(item => item.status === status).length,
            classe: `indicador-status-${status.toLowerCase()}`
        }));
        const modalidades = ['Presencial', 'Online'].map((modalidade, indice) => ({
            rotulo: modalidade,
            valor: historico.filter(item => item.modalidade === modalidade).length,
            classe: indice === 0 ? 'indicador-modalidade-presencial' : 'indicador-modalidade-online'
        }));
        const pacientesAtivos = (base.pacientes || []).filter(paciente => !statusPacienteEhInativo(paciente)).length;

        conteudo.innerHTML = `
            <div class="kpis-estrategicos">
                <article class="kpi-estrategico"><span>Receita prevista</span><strong>${formatarMoeda(totais.previsto)}</strong><small>Atendimentos e contas a receber</small></article>
                <article class="kpi-estrategico kpi-recebido"><span>Recebido</span><strong>${formatarMoeda(totais.recebido)}</strong><small>${taxaRecebimento}% da receita prevista</small></article>
                <article class="kpi-estrategico kpi-aberto"><span>Em aberto</span><strong>${formatarMoeda(totais.aReceber)}</strong><small>${emAtrasoItens.length} lançamento${emAtrasoItens.length === 1 ? '' : 's'} de meses anteriores em aberto</small></article>
                <article class="kpi-estrategico kpi-saldo"><span>Saldo projetado</span><strong>${formatarMoeda(saldoProjetado)}</strong><small>Receita prevista menos despesas</small></article>
                <article class="kpi-estrategico"><span>Atendimentos</span><strong>${historico.length}</strong><small>${realizados} realizado${realizados === 1 ? '' : 's'} no período</small></article>
                <article class="kpi-estrategico kpi-efetividade"><span>Efetividade clínica</span><strong>${efetividade}%</strong><small>Realizados entre sessões encerradas</small></article>
                <article class="kpi-estrategico"><span>Pacientes ativos</span><strong>${pacientesAtivos}</strong><small>Base ativa atual da clínica</small></article>
            </div>
            <div class="grade-analises-estrategicas">
                <article class="card-analise-estrategica card-analise-amplo">
                    <div class="card-analise-titulo"><div><h4>Faturamento mensal</h4><p>Visão de janeiro a dezembro de ${anoReferencia}: faturado, recebido, em aberto e saldo por mês.</p></div></div>
                    ${criarFaturamentoMensalIndicadores(lancamentosAno, contasPagarAno, anoReferencia)}
                </article>
                <article class="card-analise-estrategica">
                    <div class="card-analise-titulo"><div><h4>Atendimentos por status</h4><p>Distribuição clínica do período.</p></div></div>
                    ${criarListaDistribuicaoIndicadores(dadosStatus, historico.length)}
                </article>
                <article class="card-analise-estrategica">
                    <div class="card-analise-titulo"><div><h4>Modalidade de atendimento</h4><p>Presencial e online.</p></div></div>
                    ${criarListaDistribuicaoIndicadores(modalidades, historico.length, 'modalidade')}
                </article>
                <article class="card-analise-estrategica card-analise-amplo">
                    <div class="card-analise-titulo"><div><h4>Pacientes com maior volume financeiro</h4><p>Valor previsto no período e respectivos valores em aberto.</p></div></div>
                    ${criarRankingPacientesIndicadores(atendimentosFinanceiros)}
                </article>
                <article class="card-analise-estrategica">
                    <div class="card-analise-titulo"><div><h4>Pontos de atenção</h4><p>Sinais que merecem acompanhamento.</p></div></div>
                    ${criarAlertasIndicadores({
                        emAtraso: { quantidade: emAtrasoItens.length, valor: valorItens(emAtrasoItens) },
                        atrasosPorMes,
                        canceladosComValor: { quantidade: canceladosComValorItens.length, valor: valorItens(canceladosComValorItens) },
                        faltasComValor: { quantidade: faltasComValorItens.length, valor: valorItens(faltasComValorItens) },
                        taxaRecebimento
                    })}
                </article>
            </div>`;
        concluirAtualizacaoSemApagar(conteudo);
        if (descricaoPeriodo) {
            const horario = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            descricaoPeriodo.textContent = `${textoPeriodo} · Atualizado às ${horario}`;
        }
    } catch (erro) {
        console.error(erro);
        if (!haviaConteudo) {
            conteudo.innerHTML = '<p class="painel-sem-dados">Não foi possível carregar os indicadores. Verifique a conexão e tente novamente.</p>';
        }
        encerrarAtualizacaoSemApagar(conteudo);
        if (descricaoPeriodo && haviaConteudo) descricaoPeriodo.textContent = `${textoPeriodo} · Não foi possível atualizar agora.`;
    }
}
window.carregarIndicadoresEstrategicos = carregarIndicadoresEstrategicos;

async function carregarTelaRelatorios() {
    const inicioInput = document.getElementById('dataInicioRelatorio');
    const fimInput = document.getElementById('dataFimRelatorio');
    const selectPaciente = document.getElementById('filtroPacienteRelatorio');
    if (!inicioInput || !fimInput || !selectPaciente) return;

    const periodo = obterPeriodoMesAtual();
    if (!inicioInput.value) inicioInput.value = formatarDataISO(periodo.inicio);
    if (!fimInput.value) fimInput.value = formatarDataISO(periodo.fim);

    try {
        await sincronizarFinanceiroComBanco();
        const { data: pacientes } = await bancoDados.from('pacientes').select('id, nome, status').order('nome');
        const selecionado = selectPaciente.value;
        let htmlOptions = '<option value="">Todos os pacientes</option><option value="reg_manual">Reg. Manual</option>';
        (pacientes || []).forEach(p => {
            const sufixo = statusPacienteEhInativo(p) ? ' (Inativo)' : '';
            htmlOptions += `<option value="${p.id}">${escaparHTML((p.nome || 'Paciente sem nome') + sufixo)}</option>`;
        });
        selectPaciente.innerHTML = htmlOptions;
        selectPaciente.value = selecionado;
        gerarRelatorioFinanceiro();
    } catch (err) {
        console.error(err);
    }
}

async function gerarRelatorioFinanceiro() {
    const inicioInput = document.getElementById('dataInicioRelatorio');
    const fimInput = document.getElementById('dataFimRelatorio');
    const selectPaciente = document.getElementById('filtroPacienteRelatorio');
    const filtroStatusAtendimento = document.getElementById('filtroStatusAtendimentoRelatorio');
    const filtroPagamento = document.getElementById('filtroPagamentoRelatorio');
    const tipoInput = document.getElementById('tipoRelatorio');
    const resultado = document.getElementById('resultadoRelatorio');
    if (!inicioInput || !fimInput || !selectPaciente || !filtroStatusAtendimento || !filtroPagamento || !tipoInput || !resultado) return;

    const dataInicio = criarDataLocal(inicioInput.value);
    const dataFim = criarDataLocal(fimInput.value);
    if (!dataInicio || !dataFim) {
        resultado.innerHTML = 'Informe um período válido para gerar o relatório.';
        return;
    }

    const haviaConteudo = iniciarAtualizacaoSemApagar(resultado, 'Gerando relatório...');

    try {
        await sincronizarFinanceiroComBanco();
        const inicio = dataInicio <= dataFim ? dataInicio : dataFim;
        const fim = dataInicio <= dataFim ? dataFim : dataInicio;
        inicioInput.value = formatarDataISO(inicio);
        fimInput.value = formatarDataISO(fim);

        const base = await buscarBaseFinanceira(inicio, fim);
        const filtroRegistrosManuais = selectPaciente.value === 'reg_manual';
        const pacienteFiltro = filtroRegistrosManuais ? '' : selectPaciente.value;
        const statusFiltro = filtroStatusAtendimento.value;
        const contasReceber = filtrarContasParaRelatorio(contasNoPeriodo('receber', inicio, fim, base), base);
        const contasPagar = filtrarContasParaRelatorio(contasNoPeriodo('pagar', inicio, fim, base), base)
            .filter(conta => filtroRegistrosManuais || !pacienteFiltro || String(conta.pacienteId || '') === String(pacienteFiltro));
        const linhasReceberManual = transformarContasReceberEmLinhas(contasReceber);
        const linhasPagar = transformarContasPagarEmLinhas(contasPagar);
        const linhasPagarRegManual = linhasPagar.filter(linha => linha.modalidade === 'Reg. Manual');
        const ocorrenciasAtendimentos = montarOcorrenciasFinanceiras(base, inicio, fim, pacienteFiltro, true);
        const ocorrenciasComStatus = statusFiltro
            ? ocorrenciasAtendimentos.filter(item => item.status === statusFiltro)
            : ocorrenciasAtendimentos;
        // Contas manuais não possuem status clínico; quando há filtro de status,
        // a consulta fica restrita aos atendimentos que correspondem ao filtro.
        const linhasReceberFiltradas = statusFiltro ? [] : linhasReceberManual;
        const ocorrencias = ocorrenciasComStatus.concat(linhasReceberFiltradas);
        const totais = calcularTotaisFinanceiros(filtroRegistrosManuais ? linhasReceberManual : ocorrencias);
        const contasPagarDoIndicador = filtroRegistrosManuais
            ? contasPagar.filter(conta => ['Outro', 'Manual', 'Reg. Manual'].includes(conta.categoria || ''))
            : contasPagar;
        const totalContasPagar = totalizarContas(contasPagarDoIndicador, true);

        if (document.getElementById('relatorioTotalPrevisto')) document.getElementById('relatorioTotalPrevisto').innerText = formatarMoeda(totais.previsto);
        if (document.getElementById('relatorioTotalRecebido')) document.getElementById('relatorioTotalRecebido').innerText = formatarMoeda(totais.recebido);
        if (document.getElementById('relatorioTotalReceber')) document.getElementById('relatorioTotalReceber').innerText = formatarMoeda(totais.aReceber);
        if (document.getElementById('relatorioTotalPagar')) document.getElementById('relatorioTotalPagar').innerText = formatarMoeda(totalContasPagar);

        let linhas = filtroRegistrosManuais ? linhasReceberManual.concat(linhasPagarRegManual) : ocorrencias;
        if (tipoInput.value === 'contas_pagar') {
            linhas = filtroRegistrosManuais ? linhasPagarRegManual : linhasPagar;
        } else if (tipoInput.value === 'contas_receber' && filtroPagamento.value === 'todos') {
            linhas = ocorrencias.filter(item => !item.pago);
        } else if (tipoInput.value === 'recebidos' && filtroPagamento.value === 'todos') {
            linhas = ocorrencias.filter(item => item.pago);
        }
        if (filtroPagamento.value === 'pago') linhas = linhas.filter(item => item.pago);
        if (filtroPagamento.value === 'aberto') linhas = linhas.filter(item => !item.pago);

        if (linhas.length === 0) {
            resultado.innerHTML = 'Nenhuma ocorrência encontrada para os filtros selecionados.';
            concluirAtualizacaoSemApagar(resultado);
            return;
        }

        resultado.innerHTML = `
            <table class="tabela-relatorio">
                <thead>
                    <tr>
                        <th>Data</th>
                        <th>Paciente</th>
                        <th>Hora</th>
                        <th>Modalidade</th>
                        <th>Status</th>
                        <th>Pagamento</th>
                        <th>Valor</th>
                    </tr>
                </thead>
                <tbody>
                    ${linhas.map(item => `
                        <tr>
                            <td data-label="Data">${formatarDataBR(item.dataObj)}</td>
                            <td data-label="Paciente">${escaparHTML(item.pacienteNome)}</td>
                            <td data-label="Hora">${escaparHTML(item.hora)}</td>
                            <td data-label="Modalidade">${escaparHTML(item.modalidade)}</td>
                            <td data-label="Status">${escaparHTML(item.status)}</td>
                            <td data-label="Pagamento"><span class="${item.pago ? 'badge-pago' : 'badge-aberto'}">${item.pago ? 'Pago' : 'Em aberto'}</span></td>
                            <td data-label="Valor">${formatarMoeda(item.valor)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
        concluirAtualizacaoSemApagar(resultado);
    } catch (err) {
        console.error(err);
        if (!haviaConteudo) resultado.innerHTML = 'Erro ao gerar relatório financeiro.';
        encerrarAtualizacaoSemApagar(resultado);
    }
}

async function atualizarDashboard() {
    if (!bancoDados) return;
    try {
        const { data } = await bancoDados.from('pacientes').select('status');
        let ativos = 0;
        if (data) data.forEach(p => statusPacienteEhInativo(p) ? null : ativos++);
        document.querySelectorAll('[data-total-ativos]').forEach(campo => {
            campo.innerText = ativos;
        });
        atualizarIndicadoresFinanceirosDashboard();
    } catch (err) {
        console.error(err);
    }
}

function montarOcorrenciasHistoricoAgendamentos(base, dataInicio, dataFim, pacienteFiltro = '') {
    if (!base || !dataInicio || !dataFim) return [];
    const mapaPacientes = Object.fromEntries((base.pacientes || []).map(paciente => [String(paciente.id), paciente]));
    const ocorrencias = [];
    const hojeISO = formatarDataISO(normalizarData(new Date()));
    const totalDias = Math.round((normalizarData(dataFim).getTime() - normalizarData(dataInicio).getTime()) / (1000 * 60 * 60 * 24));

    for (let indice = 0; indice <= totalDias; indice++) {
        const dataFoco = adicionarDias(dataInicio, indice);
        const dataISO = formatarDataISO(dataFoco);
        const especificosDia = (base.agendamentos || []).filter(item => item.data === dataISO);
        especificosDia.forEach(agendamento => {
            if (pacienteFiltro && String(agendamento.paciente_id) !== String(pacienteFiltro)) return;
            if (ehMarcadorDeReagendamento(agendamento)) return;
            const plano = (base.planos || []).find(item => String(item.paciente_id) === String(agendamento.paciente_id));
            const pertenceAoCronograma = plano && checarDataCorrespondeAoPlano(dataFoco, plano.data_inicio, plano.dia_semana, plano.frequencia);
            const paciente = mapaPacientes[String(agendamento.paciente_id)] || {};
            // O histórico preserva as datas passadas de pacientes inativos,
            // mas não deve sugerir que ainda possuem sessões futuras.
            if (statusPacienteEhInativo(paciente) && dataISO >= hojeISO) return;
            // A palavra "Extra" só pode ser usada para uma sessão inserida pelo
            // botão próprio. Datas editadas/reagendadas mantêm a frequência do
            // plano clínico, inclusive nos registros mais antigos.
            const frequenciaExibida = ehAgendamentoExtraRegistrado(agendamento)
                ? 'Extra'
                : (plano?.frequencia || (pertenceAoCronograma ? 'Semanal' : 'Sem frequência'));
            ocorrencias.push({
                pacienteId: agendamento.paciente_id,
                pacienteNome: paciente.nome || 'Paciente sem nome',
                dataISO,
                dataObj: dataFoco,
                hora: agendamento.hora?.substring(0, 5) || plano?.hora_padrao?.substring(0, 5) || '--:--',
                modalidade: agendamento.modalidade || plano?.modalidade || 'Presencial',
                frequencia: frequenciaExibida,
                status: agendamento.status || 'Agendado'
            });
        });

        (base.planos || []).forEach(plano => {
            if (plano.ativo === false) return;
            if (pacienteFiltro && String(plano.paciente_id) !== String(pacienteFiltro)) return;
            const possuiAgendamentoEspecifico = especificosDia.some(item => String(item.paciente_id) === String(plano.paciente_id));
            if (possuiAgendamentoEspecifico || !checarDataCorrespondeAoPlano(dataFoco, plano.data_inicio, plano.dia_semana, plano.frequencia)) return;
            const paciente = mapaPacientes[String(plano.paciente_id)] || {};
            if (statusPacienteEhInativo(paciente) && dataISO >= hojeISO) return;
            ocorrencias.push({
                pacienteId: plano.paciente_id,
                pacienteNome: paciente.nome || 'Paciente sem nome',
                dataISO,
                dataObj: dataFoco,
                hora: plano.hora_padrao?.substring(0, 5) || '--:--',
                modalidade: plano.modalidade || 'Presencial',
                frequencia: plano.frequencia || 'Semanal',
                status: 'Agendado'
            });
        });
    }
    return ocorrencias.sort((a, b) => a.dataISO.localeCompare(b.dataISO) || a.hora.localeCompare(b.hora) || a.pacienteNome.localeCompare(b.pacienteNome));
}

async function carregarTelaHistoricoAgendamentos() {
    const inicioInput = document.getElementById('historicoAgendamentosInicio');
    const fimInput = document.getElementById('historicoAgendamentosFim');
    const pacienteInput = document.getElementById('historicoAgendamentosPaciente');
    if (!inicioInput || !fimInput || !pacienteInput || !bancoDados) return;
    const periodo = obterPeriodoMesAtual();
    if (!inicioInput.value) inicioInput.value = formatarDataISO(periodo.inicio);
    if (!fimInput.value) fimInput.value = formatarDataISO(periodo.fim);
    try {
        const selecionado = pacienteInput.value;
        const { data, error } = await bancoDados.from('pacientes').select('id, nome, status').order('nome');
        if (error) throw error;
        pacienteInput.innerHTML = '<option value="">Todos os pacientes</option>' + (data || []).map(paciente => {
            const sufixo = statusPacienteEhInativo(paciente) ? ' (Inativo)' : '';
            return `<option value="${paciente.id}">${escaparHTML((paciente.nome || 'Paciente sem nome') + sufixo)}</option>`;
        }).join('');
        pacienteInput.value = selecionado;
        await gerarHistoricoAgendamentos();
    } catch (erro) {
        console.error(erro);
        document.getElementById('resultadoHistoricoAgendamentos').innerHTML = 'Não foi possível carregar os filtros de agendamentos.';
    }
}

function criarDadosHistoricoAgendamentos(ocorrencias) {
    const inicio = document.getElementById('historicoAgendamentosInicio')?.value || '';
    const fim = document.getElementById('historicoAgendamentosFim')?.value || '';
    const paciente = document.getElementById('historicoAgendamentosPaciente')?.selectedOptions[0]?.text || 'Todos os pacientes';
    const registros = ocorrencias.map(item => ({
        colunas: [
            formatarDataBR(item.dataObj), item.pacienteNome,
            ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'][item.dataObj.getDay()],
            item.hora, item.modalidade, item.frequencia, item.status
        ]
    }));
    const inicioBR = inicio ? formatarDataBR(criarDataLocal(inicio)) : '--';
    const fimBR = fim ? formatarDataBR(criarDataLocal(fim)) : '--';
    return {
        titulo: 'Histórico de Agendamentos', paciente, inicioBR, fimBR, registros,
        cabecalhos: ['Data', 'Paciente', 'Dia', 'Hora', 'Modalidade', 'Frequência', 'Status'],
        colunaFinalMonetaria: false,
        rodape: `Total de agendamentos: ${registros.length}`,
        texto: `Histórico de Agendamentos\nPaciente: ${paciente}\nPeríodo: ${inicioBR} a ${fimBR}\n\n${registros.map(registro => registro.colunas.join(' | ')).join('\n')}\n\nTotal de agendamentos: ${registros.length}`
    };
}

async function gerarHistoricoAgendamentos() {
    const resultado = document.getElementById('resultadoHistoricoAgendamentos');
    const inicioInput = document.getElementById('historicoAgendamentosInicio');
    const fimInput = document.getElementById('historicoAgendamentosFim');
    if (!resultado || !inicioInput || !fimInput) return;
    const dataInicio = criarDataLocal(inicioInput.value);
    const dataFim = criarDataLocal(fimInput.value);
    if (!dataInicio || !dataFim) {
        resultado.innerHTML = 'Informe um período válido para consultar os agendamentos.';
        return;
    }
    const inicio = dataInicio <= dataFim ? dataInicio : dataFim;
    const fim = dataInicio <= dataFim ? dataFim : dataInicio;
    inicioInput.value = formatarDataISO(inicio);
    fimInput.value = formatarDataISO(fim);
    const haviaConteudo = iniciarAtualizacaoSemApagar(resultado, 'Consultando agendamentos...');
    try {
        const base = await buscarBaseFinanceira(inicio, fim);
        const paciente = document.getElementById('historicoAgendamentosPaciente')?.value || '';
        const status = document.getElementById('historicoAgendamentosStatus')?.value || '';
        const modalidade = document.getElementById('historicoAgendamentosModalidade')?.value || '';
        const frequencia = document.getElementById('historicoAgendamentosFrequencia')?.value || '';
        let ocorrencias = montarOcorrenciasHistoricoAgendamentos(base, inicio, fim, paciente);
        if (status) ocorrencias = ocorrencias.filter(item => item.status === status);
        if (modalidade) ocorrencias = ocorrencias.filter(item => item.modalidade === modalidade);
        if (frequencia) ocorrencias = ocorrencias.filter(item => item.frequencia === frequencia);
        ultimoHistoricoAgendamentos = criarDadosHistoricoAgendamentos(ocorrencias);
        if (!ocorrencias.length) {
            resultado.innerHTML = 'Nenhum agendamento encontrado para os filtros selecionados.';
            concluirAtualizacaoSemApagar(resultado);
            return;
        }
        resultado.innerHTML = `<table class="tabela-relatorio"><thead><tr><th>Data</th><th>Paciente</th><th>Dia</th><th>Hora</th><th>Modalidade</th><th>Frequência</th><th>Status</th></tr></thead><tbody>${ocorrencias.map(item => `
            <tr class="linha-status-${String(item.status || '').toLowerCase()}">
                <td data-label="Data">${formatarDataBR(item.dataObj)}</td>
                <td data-label="Paciente">${escaparHTML(item.pacienteNome)}</td>
                <td data-label="Dia">${['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'][item.dataObj.getDay()]}</td>
                <td data-label="Hora">${escaparHTML(item.hora)}</td>
                <td data-label="Modalidade">${escaparHTML(item.modalidade)}</td>
                <td data-label="Frequência">${escaparHTML(item.frequencia)}</td>
                <td data-label="Status">${escaparHTML(item.status)}</td>
            </tr>`).join('')}</tbody></table>`;
        concluirAtualizacaoSemApagar(resultado);
    } catch (erro) {
        console.error(erro);
        ultimoHistoricoAgendamentos = null;
        if (!haviaConteudo) resultado.innerHTML = 'Não foi possível consultar o histórico de agendamentos.';
        encerrarAtualizacaoSemApagar(resultado);
    }
}

async function criarPdfHistoricoAgendamentos() {
    if (!ultimoHistoricoAgendamentos?.registros?.length) return null;
    const logo = await converterLogoRelatorioEmJpeg(obterLogoRelatorioCompartilhavel());
    return { dados: ultimoHistoricoAgendamentos, pdf: criarPdfCompletoCompartilhavel(ultimoHistoricoAgendamentos, logo) };
}

async function exportarPdfHistoricoAgendamentos() {
    const relatorio = await criarPdfHistoricoAgendamentos();
    if (!relatorio) { alert('Faça uma consulta com resultados antes de exportar.'); return; }
    const arquivo = new File([relatorio.pdf], 'historico-de-agendamentos.pdf', { type: 'application/pdf' });
    if (estaEmModoMobile() && navigator.share && (!navigator.canShare || navigator.canShare({ files: [arquivo] }))) {
        try { await navigator.share({ title: relatorio.dados.titulo, text: relatorio.dados.texto, files: [arquivo] }); } catch (erro) { if (erro?.name !== 'AbortError') console.error(erro); }
        return;
    }
    baixarArquivoBlob(arquivo, 'historico-de-agendamentos.pdf');
}

function exportarExcelHistoricoAgendamentos() {
    if (!ultimoHistoricoAgendamentos?.registros?.length) { alert('Faça uma consulta com resultados antes de exportar.'); return; }
    baixarArquivoBlob(criarArquivoExcelXlsx(ultimoHistoricoAgendamentos), 'historico-de-agendamentos.xlsx');
}

async function enviarHistoricoAgendamentosViaWhatsApp() {
    const botao = document.getElementById('btnEnviarWhatsAppHistoricoAgendamentos');
    const rotulo = botao?.querySelector('span');
    const textoOriginal = rotulo?.textContent || 'Enviar Arquivo';
    const relatorio = await criarPdfHistoricoAgendamentos();
    if (!relatorio) { alert('Faça uma consulta com resultados antes de enviar.'); return; }
    const arquivo = new File([relatorio.pdf], 'historico-de-agendamentos.pdf', { type: 'application/pdf' });
    const mensagem = `Segue o Histórico de Agendamentos (${relatorio.dados.inicioBR} a ${relatorio.dados.fimBR}).`;
    if (botao) botao.disabled = true;
    if (rotulo) rotulo.textContent = 'Preparando...';
    try {
        if (estaEmModoMobile() && navigator.share && (!navigator.canShare || navigator.canShare({ files: [arquivo] }))) {
            await navigator.share({ title: 'Histórico de Agendamentos', text: mensagem, files: [arquivo] });
            return;
        }
        baixarArquivoBlob(arquivo, 'historico-de-agendamentos.pdf');
        window.open(`https://web.whatsapp.com/send?text=${encodeURIComponent(mensagem)}`, '_blank');
        alert('O PDF foi baixado. No WhatsApp, escolha o contato e anexe o arquivo baixado pelo ícone de clipe.');
    } catch (erro) {
        if (erro?.name !== 'AbortError') {
            console.error(erro);
            alert('Não foi possível preparar o arquivo para o WhatsApp.');
        }
    } finally {
        if (botao) botao.disabled = false;
        if (rotulo) rotulo.textContent = textoOriginal;
    }
}

function alternarFormularioConta(tipo) {
    const form = document.getElementById(tipo === 'pagar' ? 'formContaPagar' : 'formContaReceber');
    if (!form) return;
    form.style.display = form.style.display === 'none' ? 'block' : 'none';
    const data = document.getElementById(tipo === 'pagar' ? 'contaPagarData' : 'contaReceberData');
    if (data && !data.value) data.value = formatarDataISO(new Date());
}
window.alternarFormularioConta = alternarFormularioConta;

function cancelarFormularioConta(tipo) {
    if (tipo === 'pagar') { contaPagarEmEdicao = null; const titulo = document.querySelector('#formContaPagar h3'); if (titulo) titulo.textContent = 'Nova conta a pagar'; }
    const sufixo = tipo === 'pagar' ? 'Pagar' : 'Receber';
    const formulario = document.getElementById(`formConta${sufixo}`);
    if (formulario) formulario.style.display = 'none';
    const campoData = document.getElementById(`conta${sufixo}Data`);
    const campoValor = document.getElementById(`conta${sufixo}Valor`);
    const campoDescricao = document.getElementById(tipo === 'pagar' ? 'contaPagarDescricao' : 'contaReceberDescricao');
    const campoPago = document.getElementById(tipo === 'pagar' ? 'contaPagarPago' : 'contaReceberPago');
    if (campoData) campoData.value = '';
    if (campoValor) campoValor.value = '';
    if (campoDescricao) campoDescricao.value = '';
    if (campoPago) campoPago.checked = false;
    if (tipo === 'pagar') {
        const recorrencia = document.getElementById('contaPagarRecorrencia');
        if (recorrencia) recorrencia.value = 'mes';
        const categoria = document.getElementById('contaPagarCategoria');
        if (categoria) categoria.value = 'Sublocacao';
        alternarDescricaoContaPagar();
    }
}
window.cancelarFormularioConta = cancelarFormularioConta;

function alternarDescricaoContaPagar() {
    const grupo = document.getElementById('grupoDescricaoContaPagar');
    const categoria = document.getElementById('contaPagarCategoria')?.value;
    if (grupo) grupo.style.display = categoria === 'Outro' ? 'block' : 'none';
}
window.alternarDescricaoContaPagar = alternarDescricaoContaPagar;

async function salvarContaManual(tipo) {
    const sufixo = tipo === 'pagar' ? 'Pagar' : 'Receber';
    const data = document.getElementById(`conta${sufixo}Data`)?.value;
    const valor = Number(document.getElementById(`conta${sufixo}Valor`)?.value || 0);
    const categoriaSelecionada = tipo === 'pagar' ? document.getElementById('contaPagarCategoria')?.value : 'Reg. Manual';
    const categoria = tipo === 'pagar' && categoriaSelecionada !== 'Outro' ? categoriaSelecionada : 'Reg. Manual';
    const descricao = tipo === 'pagar'
        ? (categoriaSelecionada === 'Outro'
            ? document.getElementById('contaPagarDescricao')?.value
            : (categoriaSelecionada === 'Sublocacao' ? 'Sublocação' : categoriaSelecionada))
        : document.getElementById('contaReceberDescricao')?.value;
    if (!data || !valor || valor <= 0 || !descricao?.trim()) { alert('Preencha data, descrição e valor da conta.'); return; }
    if (tipo === 'pagar' && sublocacaoDescontinuada({ categoria, descricao }, data)) {
        alert('Sublocações não são permitidas a partir de 01/10/2026.');
        return;
    }
    const contas = obterContasManuais();
    const pago = Boolean(document.getElementById(tipo === 'pagar' ? 'contaPagarPago' : 'contaReceberPago')?.checked);
    const repetirMensalmente = tipo === 'pagar' && document.getElementById('contaPagarRecorrencia')?.value === 'proximos';
    const contaNova = { id: `${Date.now()}_${Math.random().toString(16).slice(2)}`, tipo, data, valor, categoria, descricao: descricao.trim(), pago: repetirMensalmente ? false : pago,
        recorrente: repetirMensalmente, frequencia: repetirMensalmente ? 'MensalCalendario' : '' };
    if (repetirMensalmente) contaNova.origem = 'recorrencia_manual_' + contaNova.id;
    if (tipo === 'pagar' && contaPagarEmEdicao) {
        const { id, dataISO } = contaPagarEmEdicao;
        const anterior = contas.find(c => String(c.id) === String(id));
        if (!anterior) { alert('Conta original não encontrada. Atualize a página.'); return; }
        if (anterior.recorrente) {
            // Uma nova regra substitui a anterior apenas a partir da ocorrência escolhida.
            const grupo = grupoRecorrenciaManual(anterior);
            anterior.origem = grupo;
            contaNova.origem = grupo;
            contaNova.data = data;
            if (data !== dataISO) {
                // A data editada não pode retroagir ao histórico anterior.
                if (data < dataISO) { alert('Escolha uma data igual ou posterior à ocorrência selecionada.'); return; }
            }
            // O corte vale na data da ocorrência selecionada, não na data de vencimento nova.
            // Se o dia do mês mudar, uma regra terminadora desativa o ciclo anterior.
            if (data !== dataISO || !repetirMensalmente) contas.push({ ...anterior, id: contaNova.id + '_corte', data: dataISO,
                recorrente: true, ativo: false, origem: grupo });
            contaNova.data = data;
            contas.push(contaNova);
        } else {
            Object.assign(anterior, { data, valor, categoria, descricao: descricao.trim(), pago, recorrente: repetirMensalmente,
                frequencia: repetirMensalmente ? 'MensalCalendario' : '', origem: repetirMensalmente ? 'recorrencia_manual_' + anterior.id : anterior.origem });
        }
    } else contas.push(contaNova);
    try {
        await salvarContasManuais(contas);
    } catch (erro) {
        alert('A conta foi mantida neste dispositivo, mas não foi possível enviá-la para a nuvem. Tente novamente.');
        return;
    }
    if (repetirMensalmente && pago && !contaPagarEmEdicao) await salvarPagamentoContaNoBanco(contaNova.id, data, true);
    await registrarLogSistema({
        acao: `Conta a ${tipo === 'pagar' ? 'pagar' : 'receber'} criada`, entidade: 'conta_financeira', entidadeId: contaNova.id,
        detalhes: `${contaNova.descricao} — ${formatarDataBR(criarDataLocal(data))} — ${formatarMoeda(valor)}.`,
        dadosDepois: { tipo, data, valor, categoria, pago }
    });
    document.getElementById(`conta${sufixo}Valor`).value = '';
    if (tipo === 'pagar') document.getElementById('contaPagarDescricao').value = '';
    else document.getElementById('contaReceberDescricao').value = '';
    const campoPago = document.getElementById(tipo === 'pagar' ? 'contaPagarPago' : 'contaReceberPago');
    if (campoPago) campoPago.checked = false;
    cancelarFormularioConta(tipo);
    carregarTelaContas(tipo);
    atualizarIndicadoresFinanceirosDashboard();
}
window.salvarContaManual = salvarContaManual;

function iniciarEdicaoContaPagar(id, dataISO) {
    const conta = obterContasManuais().find(item => String(item.id) === String(id) && item.tipo === 'pagar');
    if (!conta) return alert('Conta não encontrada.');
    contaPagarEmEdicao = { id: String(id), dataISO };
    const form = document.getElementById('formContaPagar');
    form.style.display = 'block';
    form.querySelector('h3').textContent = 'Editar conta a pagar';
    document.getElementById('contaPagarData').value = dataISO;
    document.getElementById('contaPagarValor').value = conta.valor;
    document.getElementById('contaPagarCategoria').value = conta.categoria === 'Sublocacao' ? 'Sublocacao' : 'Outro';
    document.getElementById('contaPagarDescricao').value = conta.descricao || '';
    document.getElementById('contaPagarPago').checked = conta.recorrente ? obterPagamentoConta(id, dataISO) : Boolean(conta.pago);
    document.getElementById('contaPagarRecorrencia').value = conta.recorrente ? 'proximos' : 'mes';
    alternarDescricaoContaPagar();
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
window.iniciarEdicaoContaPagar = iniciarEdicaoContaPagar;

async function excluirContaPagarNaData(id, dataISO) {
    const contas = obterContasManuais();
    const atual = contas.find(c => String(c.id) === String(id) && c.tipo === 'pagar');
    if (!atual || !confirm(atual.recorrente
        ? 'Excluir esta ocorrência e todas as próximas? O histórico anterior será mantido.'
        : 'Excluir esta conta a pagar?')) return;
    if (!atual.recorrente) return excluirContaManual(id, 'pagar');
    const grupo = grupoRecorrenciaManual(atual);
    atual.origem = grupo;
    const encerramento = { ...atual, id: String(Date.now()) + '_fim_' + Math.random().toString(16).slice(2),
        data: dataISO, origem: grupo, recorrente: true, ativo: false };
    contas.push(encerramento);
    try { await salvarContasManuais(contas); }
    catch (e) { alert('Não foi possível excluir as próximas ocorrências.'); return; }
    await registrarLogSistema({ acao: 'Recorrência de conta a pagar encerrada',
        entidade: 'conta_financeira', entidadeId: id,
        detalhes: 'Encerrada a partir de ' + dataISO + '; histórico anterior preservado.' });
    carregarTelaContas('pagar');
    atualizarIndicadoresFinanceirosDashboard();
}
window.excluirContaPagarNaData = excluirContaPagarNaData;

async function excluirContaManual(id, tipo) {
    const contasAnteriores = obterContasManuais();
    const contaExcluida = contasAnteriores.find(conta => conta.id === id && conta.tipo === tipo);
    const contasAtualizadas = contasAnteriores.filter(conta => conta.id !== id);
    contasManuaisCache = contasAtualizadas;
    salvarContasManuaisLocais(contasAtualizadas);
    emitirAlteracaoFinanceira();
    try {
        if (bancoDados) {
            const { error } = await bancoDados.from('contas_financeiras').delete().eq('id', String(id));
            if (error) throw error;
        }
    } catch (erro) {
        contasManuaisCache = contasAnteriores;
        salvarContasManuaisLocais(contasAnteriores);
        emitirAlteracaoFinanceira();
        alert('Não foi possível excluir a conta na nuvem. Tente novamente.');
        return;
    }
    await registrarLogSistema({
        acao: `Conta a ${tipo === 'pagar' ? 'pagar' : 'receber'} removida`, entidade: 'conta_financeira', entidadeId: id,
        detalhes: contaExcluida ? `${contaExcluida.descricao || contaExcluida.categoria || 'Conta'} removida.` : 'Conta removida.',
        dadosAntes: contaExcluida || null
    });
    carregarTelaContas(tipo);
    atualizarIndicadoresFinanceirosDashboard();
}
window.excluirContaManual = excluirContaManual;

async function alternarContaPaga(id, tipo, paga, chavePagamento = '') {
    if (chavePagamento) {
        const dataISO = chavePagamento.match(/(\d{4}-\d{2}-\d{2})$/)?.[1];
        try {
            if (!dataISO) throw new Error('Data de pagamento inválida.');
            await salvarPagamentoContaNoBanco(id, dataISO, paga);
        } catch (erro) {
            console.error(erro);
            alert('Não foi possível atualizar o pagamento na nuvem. Tente novamente.');
            return;
        }
        await registrarLogSistema({
            acao: `Conta a ${tipo === 'pagar' ? 'pagar' : 'receber'} ${paga ? 'marcada como paga' : 'marcada como em aberto'}`,
            entidade: 'pagamento_conta', entidadeId: id,
            detalhes: `Pagamento da data ${formatarDataBR(criarDataLocal(dataISO))} atualizado.`,
            dadosDepois: { pago: Boolean(paga), data: dataISO }
        });
        emitirAlteracaoFinanceira();
        carregarTelaContas(tipo);
        atualizarIndicadoresFinanceirosDashboard();
        return;
    }
    const contas = obterContasManuais();
    const conta = contas.find(item => item.id === id && item.tipo === tipo);
    if (!conta) return;
    conta.pago = paga;
    try {
        await salvarContasManuais(contas);
    } catch (erro) {
        alert('Não foi possível atualizar o pagamento na nuvem. Tente novamente.');
        return;
    }
    await registrarLogSistema({
        acao: `Conta a ${tipo === 'pagar' ? 'pagar' : 'receber'} ${paga ? 'marcada como paga' : 'marcada como em aberto'}`,
        entidade: 'conta_financeira', entidadeId: id,
        detalhes: `${conta.descricao || conta.categoria || 'Conta'}: pagamento atualizado.`,
        dadosDepois: { pago: Boolean(paga), data: conta.data }
    });
    carregarTelaContas(tipo);
    atualizarIndicadoresFinanceirosDashboard();
}
window.alternarContaPaga = alternarContaPaga;

async function alternarPagamentoAtendimento(pacienteId, dataISO, pago) {
    const chave = chavePagamentoOcorrencia(pacienteId, dataISO);
    const pagamentoAnterior = obterPagamentoAtendimento(pacienteId, dataISO);
    try {
        await salvarPagamentoAtendimentoNoBanco(pacienteId, dataISO, pago);
    } catch (erro) {
        // Restaura a tela e o cache caso a gravação remota não tenha sido aceita.
        pagamentosAtendimentosCache[chave] = pagamentoAnterior;
        localStorage.setItem(chave, pagamentoAnterior ? 'true' : 'false');
        console.error(erro);
        alert('Não foi possível atualizar o pagamento na nuvem. Tente novamente.');
        atualizarTelasFinanceirasAbertas();
        return;
    }
    await registrarLogSistema({
        acao: pago ? 'Pagamento de atendimento registrado' : 'Pagamento de atendimento reaberto',
        entidade: 'pagamento_atendimento', entidadeId: `${pacienteId}_${dataISO}`,
        pacienteId, pacienteNome: await obterNomePacienteParaLog(pacienteId),
        detalhes: `Pagamento da sessão de ${formatarDataBR(criarDataLocal(dataISO))} ${pago ? 'marcado como pago' : 'marcado como em aberto'}.`,
        dadosDepois: { pago: Boolean(pago), data: dataISO }
    });
    mostrarAvisoSistema(pago ? 'Pagamento registrado com sucesso.' : 'Pagamento marcado como em aberto.');
    emitirAlteracaoFinanceira();
}
window.alternarPagamentoAtendimento = alternarPagamentoAtendimento;

function obterPeriodoFiltrosContas(tipo) {
    const sufixo = tipo === 'pagar' ? 'Pagar' : 'Receber';
    const inicioInput = document.getElementById(`filtro${sufixo}Inicio`);
    const fimInput = document.getElementById(`filtro${sufixo}Fim`);
    const periodoPadrao = obterPeriodoMesAtual();
    if (inicioInput && !inicioInput.value) inicioInput.value = formatarDataISO(periodoPadrao.inicio);
    if (fimInput && !fimInput.value) fimInput.value = formatarDataISO(periodoPadrao.fim);
    const inicio = criarDataLocal(inicioInput?.value) || periodoPadrao.inicio;
    const fim = criarDataLocal(fimInput?.value) || periodoPadrao.fim;
    return inicio <= fim ? { inicio, fim } : { inicio: fim, fim: inicio };
}

function filtroStatusContas(tipo) {
    return document.getElementById(tipo === 'pagar' ? 'filtroPagarStatus' : 'filtroReceberStatus')?.value || 'todos';
}

function preencherFiltroPacienteContasReceber(pacientes = []) {
    const seletor = document.getElementById('filtroReceberPaciente');
    if (!seletor) return;

    const selecionado = seletor.value;
    const pacientesOrdenados = pacientes
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
    seletor.innerHTML = `<option value="">Todos os pacientes</option>${pacientesOrdenados
        .map(paciente => `<option value="${escaparHTML(paciente.id)}">${escaparHTML((paciente.nome || 'Paciente sem nome') + (statusPacienteEhInativo(paciente) ? ' (Inativo)' : ''))}</option>`)
        .join('')}`;
    if (pacientesOrdenados.some(paciente => String(paciente.id) === String(selecionado))) {
        seletor.value = selecionado;
    }
}

function filtroPacienteContasReceber() {
    return document.getElementById('filtroReceberPaciente')?.value || '';
}

function filtroStatusAtendimentoContasReceber() {
    return document.getElementById('filtroReceberStatusAtendimento')?.value || '';
}

function montarIndicadorPagamento(linha) {
    return `<span class="${linha.pago ? 'badge-pago' : 'badge-aberto'}">${linha.pago ? 'Pago' : 'Em aberto'}</span>`;
}

function montarControlePagamentoFinanceiro(linha, tipo, contaManual) {
    // As sessões da agenda guardam o pagamento por paciente e data. Essa mesma
    // informação é usada nos relatórios, nos indicadores e no prontuário.
    if (tipo === 'receber' && linha.pacienteId && linha.dataISO) {
        const pacienteId = String(linha.pacienteId).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        const dataISO = String(linha.dataISO).replace(/'/g, "\\'");
        return `<label class="checkbox-pagamento checkbox-tabela"><input type="checkbox" ${linha.pago ? 'checked' : ''} onchange="alternarPagamentoAtendimento('${pacienteId}', '${dataISO}', this.checked)"><span>Pago</span></label>`;
    }

    const permiteMarcar = Boolean(linha.contaId && (contaManual || tipo === 'pagar'));
    if (!permiteMarcar) {
        return montarIndicadorPagamento(linha);
    }

    const contaId = String(linha.contaId).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const chavePagamento = String(linha.chavePagamento || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `<label class="checkbox-pagamento checkbox-tabela"><input type="checkbox" ${linha.pago ? 'checked' : ''} onchange="alternarContaPaga('${contaId}', '${tipo}', this.checked, '${chavePagamento}')"><span>Pago</span></label>`;
}

function montarBotaoEditarOcorrenciaFinanceira(linha, tipo) {
    // Lançamentos manuais não representam uma sessão clínica. Para sessões da
    // agenda, o lápis abre exatamente o mesmo editor de ocorrência da Agenda.
    if (tipo !== 'receber' || !linha?.pacienteId || !linha?.dataISO || !linha?.hora || linha.hora === '--:--') return '';
    const pacienteId = String(linha.pacienteId).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const dataISO = String(linha.dataISO).replace(/'/g, "\\'");
    const hora = String(linha.hora).replace(/'/g, "\\'");
    const modalidade = String(linha.modalidade || 'Presencial').replace(/'/g, "\\'");
    const valor = Number(linha.valor || 0);
    const status = String(linha.status || 'Agendado').replace(/'/g, "\\'");
    return `<button type="button" class="btn-editar-ocorrencia-financeira" title="Editar ocorrência" aria-label="Editar ocorrência de ${escaparHTML(linha.pacienteNome || 'paciente')}" onclick="abrirEditorDiretoAgenda('${pacienteId}', '${dataISO}', '${hora}', '${modalidade}', '${valor}', '${status}')"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 16.75V20h3.25L17.4 9.85l-3.25-3.25L4 16.75Zm15.71-9.04a1 1 0 0 0 0-1.42l-2-2a1 1 0 0 0-1.42 0l-1.57 1.57 3.25 3.25 1.74-1.36Z"/></svg></button>`;
}

function montarCardsFinanceirosMobile(detalhes) {
    const grupos = new Map();
    detalhes.forEach(detalhe => {
        const nome = detalhe.linha.pacienteNome || 'Conta financeira';
        if (!grupos.has(nome)) grupos.set(nome, []);
        grupos.get(nome).push(detalhe);
    });

    return `<div class="lista-contas-mobile">${Array.from(grupos.entries()).map(([nome, itens]) => `
        <article class="card-conta-mobile">
            <h4>${escaparHTML(nome)}</h4>
            ${itens.map(({ linha, statusAtendimento, pagamento, controlePagamento, acao, editar }) => `
                <div class="item-conta-mobile">
                    <div class="item-conta-mobile-topo"><strong>${formatarDataBR(linha.dataObj)}</strong><strong>${formatarMoeda(linha.valor)}</strong></div>
                    <div class="item-conta-mobile-linha"><span>Categoria</span><span>${escaparHTML(linha.modalidade || '—')}</span></div>
                    ${linha.hora && linha.hora !== '--:--' ? `<div class="item-conta-mobile-linha"><span>Hora</span><span>${escaparHTML(linha.hora)}</span></div>` : ''}
                    <div class="item-conta-mobile-linha"><span>Status</span><span>${escaparHTML(statusAtendimento)}</span></div>
                    <div class="item-conta-mobile-linha"><span>Pagamento</span>${pagamento}</div>
                    ${controlePagamento ? `<div class="item-conta-mobile-linha"><span>Marcar como pago</span>${controlePagamento}</div>` : ''}
                    ${editar ? `<div class="item-conta-mobile-linha item-conta-mobile-acoes"><span>Editar ocorrência</span>${editar}</div>` : ''}
                    ${acao ? `<div class="item-conta-mobile-linha item-conta-mobile-acoes">${acao}</div>` : ''}
                </div>
            `).join('')}
        </article>
    `).join('')}</div>`;
}

async function carregarTelaContas(tipo) {
    await sincronizarFinanceiroComBanco();
    const periodo = obterPeriodoFiltrosContas(tipo);
    const contasTipo = contasNoPeriodo(tipo, periodo.inicio, periodo.fim);
    const lista = document.getElementById(tipo === 'pagar' ? 'listaContasPagar' : 'listaContasReceber');
    if (!lista) return;
    let totais = { previsto: 0, recebido: 0, aReceber: 0 };
    let pagarEmAberto = totalizarContas(contasNoPeriodo('pagar', periodo.inicio, periodo.fim), true);
    let pagarConsideradoNoSaldo = totalizarContas(contasNoPeriodo('pagar', periodo.inicio, periodo.fim));
    let linhas = [];
    let baseFinanceira = null;
    if (bancoDados) {
        baseFinanceira = await buscarBaseFinanceira(periodo.inicio, periodo.fim);
        if (tipo === 'receber') preencherFiltroPacienteContasReceber(baseFinanceira.pacientes || []);
        // Contas a Receber é uma consulta financeira histórica: conserva as
        // sessões e os saldos de pacientes inativos em datas já passadas.
        // Contas a Pagar mantém a regra anterior de considerar apenas pacientes ativos.
        const contasReceberDoPeriodo = tipo === 'receber'
            ? filtrarContasParaRelatorio(contasNoPeriodo('receber', periodo.inicio, periodo.fim, baseFinanceira), baseFinanceira)
            : filtrarContasDePacientesAtivos(contasNoPeriodo('receber', periodo.inicio, periodo.fim, baseFinanceira), baseFinanceira);
        // Despesas vinculadas a pacientes inativos não compõem o saldo atual.
        // A mesma regra é usada em Contas a Receber, Contas a Pagar e Agenda,
        // evitando cartões com totais divergentes para o mesmo período.
        const contasPagarDoPeriodo = filtrarContasDePacientesAtivos(
            contasNoPeriodo('pagar', periodo.inicio, periodo.fim, baseFinanceira),
            baseFinanceira
        );
        const contasTipoDoPeriodo = tipo === 'pagar' ? contasPagarDoPeriodo : contasReceberDoPeriodo;
        const ocorrencias = montarOcorrenciasFinanceiras(baseFinanceira, periodo.inicio, periodo.fim, '', tipo === 'receber')
            .concat(transformarContasReceberEmLinhas(contasReceberDoPeriodo));
        totais = calcularTotaisFinanceiros(ocorrencias);
        pagarEmAberto = totalizarContas(contasPagarDoPeriodo, true);
        pagarConsideradoNoSaldo = totalizarContas(contasPagarDoPeriodo);
        linhas = tipo === 'receber' ? ocorrencias : transformarContasPagarEmLinhas(contasTipoDoPeriodo);
    } else {
        linhas = tipo === 'receber' ? transformarContasReceberEmLinhas(contasTipo) : transformarContasPagarEmLinhas(contasTipo);
    }

    // O filtro de paciente afeta a lista e os valores exibidos em Contas a Receber.
    // Cada linha continua ligada à mesma sessão usada na Agenda e nos Relatórios.
    const pacienteFiltro = tipo === 'receber' ? filtroPacienteContasReceber() : '';
    if (pacienteFiltro) {
        linhas = linhas.filter(linha => String(linha.pacienteId || '') === String(pacienteFiltro));
    }
    const statusAtendimentoFiltro = tipo === 'receber' ? filtroStatusAtendimentoContasReceber() : '';
    if (statusAtendimentoFiltro) {
        linhas = linhas.filter(linha => linha.status === statusAtendimentoFiltro);
    }
    if (tipo === 'receber') totais = calcularTotaisFinanceiros(linhas);

    atualizarCardsFinanceiros(totais, pagarEmAberto, tipo === 'pagar' ? { pagar: 'pagarTotal', saldo: 'pagarSaldo' } : { previsto: 'receberPrevisto', recebido: 'receberRecebido', aberto: 'receberAberto', pagar: 'receberPagar', saldo: 'receberSaldo' }, pagarConsideradoNoSaldo);
    const filtro = filtroStatusContas(tipo);
    if (filtro === 'pago') linhas = linhas.filter(linha => linha.pago);
    if (filtro === 'aberto') linhas = linhas.filter(linha => !linha.pago);
    if (linhas.length === 0) { lista.innerHTML = 'Nenhuma conta encontrada para os filtros selecionados.'; return; }
    const detalhes = linhas.map(linha => {
        const contaManual = linha.contaId ? obterContasManuais().find(conta => conta.id === linha.contaId) : null;
        const statusAtendimento = linha.pacienteId
            ? (tipo === 'receber' ? (linha.status || 'Agendado') : obterStatusAtendimentoDaLinhaFinanceira(linha, baseFinanceira))
            : '—';
        const pagamento = tipo === 'receber'
            ? montarIndicadorPagamento(linha)
            : montarControlePagamentoFinanceiro(linha, tipo, contaManual);
        const controlePagamento = tipo === 'receber'
            ? montarControlePagamentoFinanceiro(linha, tipo, contaManual)
            : '';
        const acao = tipo === 'pagar' && contaManual
            ? `<button type="button" title="Editar conta" aria-label="Editar conta" onclick="iniciarEdicaoContaPagar('${linha.contaId}', '${linha.dataISO}')">✏️</button>
               <button type="button" title="Excluir conta" aria-label="Excluir conta" onclick="excluirContaPagarNaData('${linha.contaId}', '${linha.dataISO}')">🗑️</button>`
            : (contaManual && !linha.recorrente ? `<button class="btn-perigo btn-conta-excluir" onclick="excluirContaManual('${linha.contaId}', '${tipo}')">Excluir</button>` : '');
        const editar = montarBotaoEditarOcorrenciaFinanceira(linha, tipo);
        return { linha, statusAtendimento, pagamento, controlePagamento, acao, editar };
    });
    const tituloUltimaColuna = tipo === 'receber' ? 'Pago' : '';
    const colunaEditar = tipo === 'receber' ? '<th>Editar</th>' : '';
    lista.innerHTML = `${montarCardsFinanceirosMobile(detalhes)}<table class="tabela-relatorio"><thead><tr><th>Data</th><th>Paciente / Descrição</th><th>Categoria</th><th>Status do atendimento</th><th>Pagamento</th><th>Valor</th><th>${tituloUltimaColuna}</th>${colunaEditar}</tr></thead><tbody>${detalhes.map(({ linha, statusAtendimento, pagamento, controlePagamento, acao, editar }) => `<tr><td data-label="Data">${formatarDataBR(linha.dataObj)}</td><td data-label="Paciente / Descrição">${escaparHTML(linha.pacienteNome)}</td><td data-label="Categoria">${escaparHTML(linha.modalidade || '')}</td><td data-label="Status do atendimento">${escaparHTML(statusAtendimento)}</td><td data-label="Pagamento">${pagamento}</td><td data-label="Valor">${formatarMoeda(linha.valor)}</td><td data-label="Pago" class="celula-acoes-tabela">${controlePagamento}${acao}</td>${tipo === 'receber' ? `<td data-label="Editar" class="celula-acoes-tabela">${editar}</td>` : ''}</tr>`).join('')}</tbody></table>`;
}

function alternarDescricaoContaPagarOcorrencia() {
    const categoria = document.getElementById('contaPagarOcorrenciaCategoria')?.value || '';
    const grupoDescricao = document.getElementById('grupoDescricaoContaPagarOcorrencia');
    const grupoValor = document.getElementById('grupoValorContaPagarOcorrencia');
    const pago = document.getElementById('contaPagarOcorrenciaPagoBox');
    const escopo = document.getElementById('boxEscopoContaPagarOcorrencia');
    if (grupoDescricao) grupoDescricao.style.display = categoria === 'Outro' ? 'block' : 'none';
    if (grupoValor) grupoValor.style.display = categoria ? 'block' : 'none';
    if (pago) pago.style.display = categoria ? 'inline-flex' : 'none';
    if (escopo) escopo.style.display = categoria ? 'block' : 'none';
}
window.alternarDescricaoContaPagarOcorrencia = alternarDescricaoContaPagarOcorrencia;

function chaveOrigemContaPagar(pacienteId, dataISO) { return `ocorrencia_${pacienteId}_${dataISO}`; }

function obterContaPagarDaSessao(pacienteId, dataISO) {
    const data = criarDataLocal(dataISO);
    const contaDaData = contasNoPeriodo('pagar', data, data)
        .find(item => String(item.pacienteId) === String(pacienteId));
    if (contaDaData) return contaDaData;

    const contaPontual = obterContasManuais().find(item =>
        item.tipo === 'pagar'
        && !item.recorrente
        && item.origem === chaveOrigemContaPagar(pacienteId, dataISO)
    );
    if (contaPontual && !sublocacaoDescontinuada(contaPontual, dataISO)) return contaPontual;

    // O editor só é aberto a partir de uma sessão existente. Portanto, se houver
    // uma regra vigente para o paciente, ela deve ser mostrada também nessa sessão.
    const regra = obterContasManuais()
        .filter(item => item.tipo === 'pagar'
            && item.recorrente
            && item.ativo !== false
            && String(item.pacienteId) === String(pacienteId)
            && item.data <= dataISO)
        .sort((a, b) => b.data.localeCompare(a.data))[0];
    return regra && !sublocacaoDescontinuada(regra, dataISO) ? criarOcorrenciaDeContaRecorrente(regra, dataISO) : null;
}

function carregarContaPagarOcorrencia(pacienteId, dataISO) {
    const conta = obterContaPagarDaSessao(pacienteId, dataISO);
    const categoria = document.getElementById('contaPagarOcorrenciaCategoria');
    const descricao = document.getElementById('contaPagarOcorrenciaDescricao');
    const valor = document.getElementById('contaPagarOcorrenciaValor');
    const pago = document.getElementById('contaPagarOcorrenciaPago');
    const escopo = document.getElementById('escopoContaPagarOcorrencia');
    if (categoria) categoria.value = conta?.categoria || '';
    if (categoria) Array.from(categoria.options).forEach(opcao => { if (opcao.value === 'Sublocacao') opcao.disabled = dataISO >= '2026-10-01'; });
    if (descricao) descricao.value = conta?.categoria === 'Outro' ? (conta.descricao || '') : '';
    if (categoria && dataISO >= '2026-10-01' && (!conta || sublocacaoDescontinuada(conta, dataISO))) categoria.value = '';
    if (valor) valor.value = sublocacaoDescontinuada(conta, dataISO) ? '' : (conta?.valor || '');
    if (pago) pago.checked = Boolean(conta?.pago);
    if (escopo) escopo.value = conta?.recorrente && !sublocacaoDescontinuada(conta, dataISO) ? 'demais' : 'somente';
    alternarDescricaoContaPagarOcorrencia();
}

function validarContaPagarOcorrencia() {
    const categoria = document.getElementById('contaPagarOcorrenciaCategoria')?.value || '';
    const valor = Number(document.getElementById('contaPagarOcorrenciaValor')?.value || 0);
    const descricao = document.getElementById('contaPagarOcorrenciaDescricao')?.value || '';
    if (!categoria) return true;
    if (!valor || valor <= 0 || (categoria === 'Outro' && !descricao.trim())) { alert('Informe o valor e, para a categoria Outro, a descrição da conta a pagar.'); return false; }
    return true;
}

async function salvarContaPagarOcorrencia(pacienteId, dataOriginal, novaData, escopoContaPagar, frequencia) {
    const categoria = document.getElementById('contaPagarOcorrenciaCategoria')?.value || '';
    const valor = Number(document.getElementById('contaPagarOcorrenciaValor')?.value || 0);
    const descricaoOutro = document.getElementById('contaPagarOcorrenciaDescricao')?.value || '';
    const pago = Boolean(document.getElementById('contaPagarOcorrenciaPago')?.checked);
    if (sublocacaoDescontinuada({ categoria, descricao: categoria === 'Outro' ? descricaoOutro : categoria }, novaData)) {
        alert('Sublocações não são permitidas a partir de 01/10/2026. Selecione Nenhuma.');
        return;
    }
    const categoriaPermitida = document.getElementById('contaPagarOcorrenciaCategoria');
    if (categoriaPermitida && novaData >= '2026-10-01') categoriaPermitida.querySelectorAll('option').forEach(op => {
        if (op.value === 'Sublocacao') op.disabled = true;
    });
    const origemOriginal = chaveOrigemContaPagar(pacienteId, dataOriginal);
    const origemNova = chaveOrigemContaPagar(pacienteId, novaData);
    let contas = obterContasManuais();
    const recorrente = escopoContaPagar === 'demais';
    const origem = recorrente ? `recorrencia_pagar_${pacienteId}_${novaData}` : origemNova;

    // Quando uma sessão pontual muda de dia, a conta pontual acompanha a sessão.
    // Isso evita que um lançamento fique indevidamente também na data anterior.
    if (!recorrente && novaData !== dataOriginal) {
        contas = contas.filter(item => !(item.tipo === 'pagar' && !item.recorrente && item.origem === origemOriginal));
    }
    const indice = contas.findIndex(item => item.tipo === 'pagar' && item.origem === origem);
    let pacienteNome = 'Paciente';
    if (bancoDados) {
        const resposta = await bancoDados.from('pacientes').select('nome').eq('id', pacienteId);
        pacienteNome = resposta.data?.[0]?.nome || pacienteNome;
    }
    const dataObj = criarDataLocal(novaData);
    const diasTexto = ['Domingo', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado'];
    const conta = { id: indice >= 0 ? contas[indice].id : `${Date.now()}_${Math.random().toString(16).slice(2)}`, tipo: 'pagar', origem, pacienteId, pacienteNome, data: novaData, valor, categoria, descricao: categoria === 'Outro' ? descricaoOutro.trim() : categoria, pago: recorrente ? false : pago, recorrente, ativo: Boolean(categoria), frequencia, diaSemana: diasTexto[dataObj.getDay()] };
    if (indice >= 0) contas[indice] = conta; else contas.push(conta);
    try {
        await salvarContasManuais(contas);
        if (recorrente) await salvarPagamentoContaNoBanco(conta.id, novaData, pago);
    } catch (erro) {
        console.error(erro);
        alert('Não foi possível salvar a conta a pagar na nuvem. Tente novamente.');
    }
}

function montarTextoParaCompartilharRelatorio() {
    const tabela = document.querySelector('#resultadoRelatorio table');
    if (!tabela) return '';
    const paciente = document.getElementById('filtroPacienteRelatorio')?.selectedOptions[0]?.text || 'Todos os pacientes';
    const inicio = document.getElementById('dataInicioRelatorio')?.value;
    const fim = document.getElementById('dataFimRelatorio')?.value;
    const inicioBR = inicio ? formatarDataBR(criarDataLocal(inicio)) : '--';
    const fimBR = fim ? formatarDataBR(criarDataLocal(fim)) : '--';
    const linhas = Array.from(tabela.querySelectorAll('tbody tr')).map(linha => Array.from(linha.cells).slice(0, 7).map(celula => celula.innerText.trim()).join(' | '));
    const total = Array.from(tabela.querySelectorAll('tbody tr')).reduce((soma, linha) => {
        const textoValor = linha.cells[6]?.innerText || '0';
        return soma + converterTextoMoedaParaNumero(textoValor);
    }, 0);
    return `Demonstrativo Financeiro de Atendimentos\nPaciente: ${paciente}\nPeríodo: ${inicioBR} a ${fimBR}\n\n${linhas.join('\n')}\n\nTotal: ${formatarMoeda(total)}`;
}

function criarPdfCompartilhavelRelatorio(textoRelatorio) {
    const paraAscii = valor => String(valor || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\x20-\x7E\n]/g, ' ');
    const escaparPdf = valor => paraAscii(valor).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const linhas = paraAscii(textoRelatorio).split('\n').flatMap(linha => {
        if (!linha) return [' '];
        const partes = [];
        let restante = linha;
        while (restante.length > 88) {
            const posicao = restante.lastIndexOf(' ', 88);
            partes.push(restante.slice(0, posicao > 0 ? posicao : 88));
            restante = restante.slice(posicao > 0 ? posicao + 1 : 88);
        }
        partes.push(restante);
        return partes;
    });
    const paginas = [];
    while (linhas.length) paginas.push(linhas.splice(0, 44));
    const objetos = [];
    const idsPaginas = paginas.map((_, indice) => 3 + indice * 2);
    objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objetos[2] = `<< /Type /Pages /Kids [${idsPaginas.map(id => `${id} 0 R`).join(' ')}] /Count ${paginas.length} >>`;
    paginas.forEach((pagina, indice) => {
        const idPagina = 3 + indice * 2;
        const idConteudo = idPagina + 1;
        const titulo = indice === 0 ? 'Demonstrativo Financeiro de Atendimentos' : 'Demonstrativo Financeiro de Atendimentos - Continuação';
        const comandos = ['BT', '/F1 15 Tf', '50 792 Td', `(${escaparPdf(titulo)}) Tj`, '0 -24 Td', '/F1 9 Tf', '14 TL'];
        pagina.forEach(linha => {
            comandos.push(`(${escaparPdf(linha)}) Tj`, 'T*');
        });
        comandos.push('ET');
        const fluxo = comandos.join('\n');
        objetos[idPagina] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents ${idConteudo} 0 R >>`;
        objetos[idConteudo] = `<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`;
    });
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (let indice = 1; indice < objetos.length; indice++) {
        offsets[indice] = pdf.length;
        pdf += `${indice} 0 obj\n${objetos[indice]}\nendobj\n`;
    }
    const inicioXref = pdf.length;
    pdf += `xref\n0 ${objetos.length}\n0000000000 65535 f \n`;
    for (let indice = 1; indice < objetos.length; indice++) pdf += `${String(offsets[indice]).padStart(10, '0')} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objetos.length} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF`;
    return new Blob([pdf], { type: 'application/pdf' });
}

function coletarDadosPdfCompartilhavel() {
    const tabela = document.querySelector('#resultadoRelatorio table');
    if (!tabela) return null;
    const paciente = document.getElementById('filtroPacienteRelatorio')?.selectedOptions[0]?.text || 'Todos os pacientes';
    const inicio = document.getElementById('dataInicioRelatorio')?.value;
    const fim = document.getElementById('dataFimRelatorio')?.value;
    const inicioBR = inicio ? formatarDataBR(criarDataLocal(inicio)) : '--';
    const fimBR = fim ? formatarDataBR(criarDataLocal(fim)) : '--';
    const registros = Array.from(tabela.querySelectorAll('tbody tr')).map(linha => {
        const celulas = Array.from(linha.cells).slice(0, 7).map(celula => celula.innerText.trim());
        return { data: celulas[0] || '', paciente: celulas[1] || '', hora: celulas[2] || '', modalidade: celulas[3] || '', status: celulas[4] || '', pagamento: celulas[5] || '', valor: celulas[6] || '' };
    });
    const total = registros.reduce((soma, registro) => soma + converterTextoMoedaParaNumero(registro.valor), 0);
    const texto = `Demonstrativo Financeiro de Atendimentos\nPaciente: ${paciente}\nPeríodo: ${inicioBR} a ${fimBR}\n\n${registros.map(registro => [registro.data, registro.paciente, registro.hora, registro.modalidade, registro.status, registro.pagamento, registro.valor].join(' | ')).join('\n')}\n\nTotal: ${formatarMoeda(total)}`;
    return { paciente, inicioBR, fimBR, registros, total, texto };
}

function obterLogoRelatorioCompartilhavel() {
    return gerarPdfRelatorio.toString().match(/const logoRelatorio = '([^']+)';/)?.[1] || '';
}

async function converterLogoRelatorioEmJpeg(dataUrl) {
    if (!dataUrl) return null;
    return new Promise(resolve => {
        const imagem = new Image();
        imagem.onload = () => {
            const largura = Math.min(520, imagem.naturalWidth || 520);
            const altura = Math.max(1, Math.round(largura * ((imagem.naturalHeight || 180) / (imagem.naturalWidth || largura))));
            const canvas = document.createElement('canvas');
            canvas.width = largura;
            canvas.height = altura;
            const contexto = canvas.getContext('2d');
            contexto.fillStyle = '#ffffff';
            contexto.fillRect(0, 0, largura, altura);
            contexto.drawImage(imagem, 0, 0, largura, altura);
            const binario = atob(canvas.toDataURL('image/jpeg', 0.9).split(',')[1] || '');
            const bytes = new Uint8Array(binario.length);
            for (let indice = 0; indice < binario.length; indice++) bytes[indice] = binario.charCodeAt(indice);
            resolve({ bytes, largura, altura });
        };
        imagem.onerror = () => resolve(null);
        imagem.src = dataUrl;
    });
}

function criarPdfCompletoCompartilhavel(dados, logo) {
    const codificador = new TextEncoder();
    const tituloRelatorio = dados.titulo || 'Demonstrativo Financeiro de Atendimentos';
    const cabecalhos = dados.cabecalhos || ['Data', 'Paciente', 'Hora', 'Modalidade', 'Status', 'Pagamento', 'Valor'];
    const colunasRegistro = registro => registro.colunas || [registro.data, registro.paciente, registro.hora, registro.modalidade, registro.status, registro.pagamento, registro.valor];
    const rodape = dados.rodape || `Total: ${formatarMoeda(dados.total || 0)}`;
    const paraPdf = valor => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const limitar = (valor, limite) => {
        const texto = paraPdf(valor);
        return texto.length > limite ? `${texto.slice(0, limite - 3)}...` : texto;
    };
    const linhasPorPagina = 16;
    const paginas = [];
    for (let indice = 0; indice < dados.registros.length; indice += linhasPorPagina) paginas.push(dados.registros.slice(indice, indice + linhasPorPagina));
    if (!paginas.length) paginas.push([]);

    const objetos = [];
    const idLogo = logo ? 3 : 0;
    let proximoId = logo ? 4 : 3;
    const paginasIds = paginas.map(registros => ({ registros, pagina: proximoId++, conteudo: proximoId++ }));
    objetos[1] = { texto: '<< /Type /Catalog /Pages 2 0 R >>' };
    objetos[2] = { texto: `<< /Type /Pages /Kids [${paginasIds.map(pagina => `${pagina.pagina} 0 R`).join(' ')}] /Count ${paginasIds.length} >>` };
    if (logo) objetos[idLogo] = { dicionario: `<< /Type /XObject /Subtype /Image /Width ${logo.largura} /Height ${logo.altura} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.bytes.length} >>`, bytes: logo.bytes };

    const larguras = [72, 166, 68, 110, 86, 125, 135];
    paginasIds.forEach((pagina, indicePagina) => {
        const comandos = [];
        const escrever = (fonte, tamanho, x, y, texto) => comandos.push(`BT /${fonte} ${tamanho} Tf 1 0 0 1 ${x} ${y} Tm (${paraPdf(texto)}) Tj ET`);
        const definirCorTexto = () => comandos.push('0.09 0.13 0.20 rg');
        if (logo) {
            const larguraLogo = 170;
            const alturaLogo = Math.min(76, larguraLogo * (logo.altura / logo.largura));
            comandos.push('q', `${larguraLogo} 0 0 ${alturaLogo} 40 ${540 - alturaLogo} cm`, '/Logo Do', 'Q');
        }
        definirCorTexto();
        escrever('F2', 17, 250, 540, tituloRelatorio);
        escrever('F1', 9, 250, 520, `Paciente: ${dados.paciente}`);
        escrever('F1', 9, 250, 506, `Período: ${dados.inicioBR} a ${dados.fimBR}`);
        comandos.push('0.25 0.45 0.46 RG', '1.1 w', '40 486 m 802 486 l S', '0.91 0.94 0.96 rg', '40 452 762 18 re f');
        let xCabecalho = 40;
        definirCorTexto();
        cabecalhos.forEach((rotulo, indice) => {
            escrever('F2', 7, xCabecalho + 5, 458, rotulo);
            xCabecalho += larguras[indice];
        });
        pagina.registros.forEach((registro, indiceLinha) => {
            const y = 437 - (indiceLinha * 22);
            const campos = colunasRegistro(registro).map((campo, indiceCampo) => limitar(campo, [12, 31, 18, 12, 18, 18, 18][indiceCampo] || 18));
            let x = 40;
            definirCorTexto();
            campos.forEach((campo, indiceCampo) => {
                escrever('F1', 7.5, x + 5, y, campo);
                x += larguras[indiceCampo];
            });
            comandos.push('0.78 0.82 0.87 RG', '0.4 w', `40 ${y - 7} m 802 ${y - 7} l S`);
        });
        definirCorTexto();
        if (indicePagina === paginasIds.length - 1) {
            // Mantém o total logo após a última linha da tabela, como no relatório web.
            const yTotal = Math.max(54, 437 - (pagina.registros.length * 22) - 16);
            escrever('F2', 11, 590, yTotal, rodape);
        }
        escrever('F1', 7, 745, 24, `Página ${indicePagina + 1} de ${paginasIds.length}`);
        const bytesFluxo = codificador.encode(comandos.join('\n'));
        const recursoLogo = logo ? `/XObject << /Logo ${idLogo} 0 R >>` : '';
        objetos[pagina.pagina] = { texto: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> /F2 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> >> ${recursoLogo} >> /Contents ${pagina.conteudo} 0 R >>` };
        objetos[pagina.conteudo] = { dicionario: `<< /Length ${bytesFluxo.length} >>`, bytes: bytesFluxo };
    });

    const partes = [];
    const deslocamentos = [0];
    let tamanho = 0;
    const adicionarTexto = texto => { const bytes = codificador.encode(texto); partes.push(bytes); tamanho += bytes.length; };
    const adicionarBytes = bytes => { partes.push(bytes); tamanho += bytes.length; };
    adicionarTexto('%PDF-1.4\n');
    for (let indice = 1; indice < objetos.length; indice++) {
        deslocamentos[indice] = tamanho;
        const objeto = objetos[indice];
        adicionarTexto(`${indice} 0 obj\n`);
        if (objeto.bytes) {
            adicionarTexto(`${objeto.dicionario}\nstream\n`);
            adicionarBytes(objeto.bytes);
            adicionarTexto('\nendstream\nendobj\n');
        } else {
            adicionarTexto(`${objeto.texto}\nendobj\n`);
        }
    }
    const inicioXref = tamanho;
    adicionarTexto(`xref\n0 ${objetos.length}\n0000000000 65535 f \n`);
    for (let indice = 1; indice < objetos.length; indice++) adicionarTexto(`${String(deslocamentos[indice]).padStart(10, '0')} 00000 n \n`);
    adicionarTexto(`trailer\n<< /Size ${objetos.length} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF`);
    const arquivo = new Uint8Array(partes.reduce((soma, parte) => soma + parte.length, 0));
    let posicao = 0;
    partes.forEach(parte => { arquivo.set(parte, posicao); posicao += parte.length; });
    return new Blob([arquivo], { type: 'application/pdf' });
}

async function criarPdfCompartilhavelCompleto() {
    const dados = coletarDadosPdfCompartilhavel();
    const logo = await converterLogoRelatorioEmJpeg(obterLogoRelatorioCompartilhavel());
    return { dados, pdf: criarPdfCompletoCompartilhavel(dados, logo) };
}

function baixarArquivoBlob(arquivo, nomeArquivo) {
    const url = URL.createObjectURL(arquivo);
    const link = document.createElement('a');
    link.href = url;
    link.download = nomeArquivo;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function enviarRelatorioViaWhatsApp() {
    const resultado = document.getElementById('resultadoRelatorio');
    if (!resultado?.querySelector('table')) {
        alert('Aguarde a atualização do relatório antes de enviá-lo.');
        return;
    }

    const botao = document.getElementById('btnEnviarWhatsAppRelatorio');
    const rotulo = botao?.querySelector('span');
    const textoOriginal = rotulo?.textContent || 'Enviar Arquivo';
    const telaMobile = window.matchMedia?.('(max-width: 760px)').matches;
    // No computador, a aba é aberta durante o clique para evitar bloqueio de pop-up
    // enquanto o PDF está sendo preparado.
    const abaWhatsApp = telaMobile ? null : window.open('', '_blank');
    if (abaWhatsApp) {
        abaWhatsApp.document.title = 'Preparando relatório';
        abaWhatsApp.document.body.innerHTML = '<p style="font-family:Arial;padding:24px">Preparando o relatório para o WhatsApp...</p>';
    }

    if (botao) {
        botao.disabled = true;
        botao.setAttribute('aria-busy', 'true');
    }
    if (rotulo) rotulo.textContent = 'Preparando...';

    try {
        const relatorioPdf = await criarPdfCompartilhavelCompleto();
        if (!relatorioPdf?.dados) throw new Error('Dados do relatório não disponíveis.');

        const nomeArquivo = 'demonstrativo-financeiro-atendimentos.pdf';
        const arquivoPdf = new File([relatorioPdf.pdf], nomeArquivo, { type: 'application/pdf' });
        const mensagem = `Segue o Demonstrativo Financeiro de Atendimentos (${relatorioPdf.dados.inicioBR} a ${relatorioPdf.dados.fimBR}).`;

        // No celular, o compartilhamento nativo leva o PDF diretamente ao WhatsApp:
        // basta escolher WhatsApp, o contato e tocar em enviar.
        const podeCompartilharArquivo = telaMobile && typeof navigator.share === 'function'
            && (!navigator.canShare || navigator.canShare({ files: [arquivoPdf] }));
        if (podeCompartilharArquivo) {
            try {
                await navigator.share({
                    title: 'Demonstrativo Financeiro de Atendimentos',
                    text: mensagem,
                    files: [arquivoPdf]
                });
                return;
            } catch (erro) {
                if (erro?.name === 'AbortError') return;
                console.warn('Compartilhamento de arquivo indisponível; usando alternativa do WhatsApp.', erro);
            }
        }

        // O WhatsApp Web não permite que um site anexe arquivos automaticamente.
        // Por isso no PC o PDF é baixado e o WhatsApp Web já abre para o contato.
        baixarArquivoBlob(arquivoPdf, nomeArquivo);
        const urlWhatsApp = `https://web.whatsapp.com/send?text=${encodeURIComponent(mensagem)}`;
        if (telaMobile) {
            window.location.assign(`https://api.whatsapp.com/send?text=${encodeURIComponent(mensagem)}`);
        } else if (abaWhatsApp) {
            abaWhatsApp.location.replace(urlWhatsApp);
        } else {
            window.open(urlWhatsApp, '_blank');
        }
        alert('O PDF foi baixado. No WhatsApp aberto, escolha o contato e anexe o arquivo baixado pelo ícone de clipe.');
    } catch (erro) {
        console.error('Não foi possível preparar o relatório para o WhatsApp.', erro);
        if (abaWhatsApp && !abaWhatsApp.closed) abaWhatsApp.close();
        alert('Não foi possível preparar o relatório PDF. Atualize o relatório e tente novamente.');
    } finally {
        if (botao) {
            botao.disabled = false;
            botao.removeAttribute('aria-busy');
        }
        if (rotulo) rotulo.textContent = textoOriginal;
    }
}

async function exportarRelatorioFinanceiro() {
    const resultado = document.getElementById('resultadoRelatorio');
    if (!resultado?.querySelector('table')) {
        alert('Aguarde a atualização do relatório antes de exportar.');
        return;
    }
    const telaMobile = window.matchMedia?.('(max-width: 760px)').matches;
    if (telaMobile && navigator.share) {
        try {
            const relatorioPdf = await criarPdfCompartilhavelCompleto();
            const arquivoPdf = new File([relatorioPdf.pdf], 'demonstrativo-financeiro-atendimentos.pdf', { type: 'application/pdf' });
            if (!navigator.canShare?.({ files: [arquivoPdf] })) {
                alert('Este navegador não permite compartilhar arquivos PDF. Atualize o navegador do celular e tente novamente.');
                return;
            }
            await navigator.share({
                title: 'Demonstrativo Financeiro de Atendimentos',
                text: relatorioPdf.dados.texto,
                files: [arquivoPdf]
            });
        } catch (erro) {
            if (erro?.name !== 'AbortError') console.error('Não foi possível compartilhar o relatório.', erro);
        }
        return;
    }
    gerarPdfRelatorio();
}

function escaparXmlExcel(valor) {
    return String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function calcularCrc32(bytes) {
    let crc = 0xffffffff;
    for (let indice = 0; indice < bytes.length; indice++) {
        crc ^= bytes[indice];
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function escreverNumeroZip(bytes, posicao, valor, tamanho) {
    for (let indice = 0; indice < tamanho; indice++) bytes[posicao + indice] = (valor >>> (indice * 8)) & 0xff;
}

function criarZipSimples(arquivos) {
    const codificador = new TextEncoder();
    const locais = [];
    const diretorio = [];
    let deslocamento = 0;

    arquivos.forEach(arquivo => {
        const nome = codificador.encode(arquivo.nome);
        const conteudo = typeof arquivo.conteudo === 'string' ? codificador.encode(arquivo.conteudo) : arquivo.conteudo;
        const crc = calcularCrc32(conteudo);
        const local = new Uint8Array(30 + nome.length + conteudo.length);
        escreverNumeroZip(local, 0, 0x04034b50, 4);
        escreverNumeroZip(local, 4, 20, 2);
        escreverNumeroZip(local, 8, 0, 2);
        escreverNumeroZip(local, 14, crc, 4);
        escreverNumeroZip(local, 18, conteudo.length, 4);
        escreverNumeroZip(local, 22, conteudo.length, 4);
        escreverNumeroZip(local, 26, nome.length, 2);
        local.set(nome, 30);
        local.set(conteudo, 30 + nome.length);
        locais.push(local);

        const central = new Uint8Array(46 + nome.length);
        escreverNumeroZip(central, 0, 0x02014b50, 4);
        escreverNumeroZip(central, 4, 20, 2);
        escreverNumeroZip(central, 6, 20, 2);
        escreverNumeroZip(central, 10, 0, 2);
        escreverNumeroZip(central, 16, crc, 4);
        escreverNumeroZip(central, 20, conteudo.length, 4);
        escreverNumeroZip(central, 24, conteudo.length, 4);
        escreverNumeroZip(central, 28, nome.length, 2);
        escreverNumeroZip(central, 42, deslocamento, 4);
        central.set(nome, 46);
        diretorio.push(central);
        deslocamento += local.length;
    });

    const tamanhoDiretorio = diretorio.reduce((total, item) => total + item.length, 0);
    const finalizacao = new Uint8Array(22);
    escreverNumeroZip(finalizacao, 0, 0x06054b50, 4);
    escreverNumeroZip(finalizacao, 8, arquivos.length, 2);
    escreverNumeroZip(finalizacao, 10, arquivos.length, 2);
    escreverNumeroZip(finalizacao, 12, tamanhoDiretorio, 4);
    escreverNumeroZip(finalizacao, 16, deslocamento, 4);
    const resultado = new Uint8Array(deslocamento + tamanhoDiretorio + finalizacao.length);
    let posicao = 0;
    locais.concat(diretorio, [finalizacao]).forEach(item => {
        resultado.set(item, posicao);
        posicao += item.length;
    });
    return resultado;
}

function colunaExcel(indice) {
    let numero = indice;
    let resultado = '';
    while (numero > 0) {
        const resto = (numero - 1) % 26;
        resultado = String.fromCharCode(65 + resto) + resultado;
        numero = Math.floor((numero - 1) / 26);
    }
    return resultado;
}

function criarArquivoExcelXlsx(dados) {
    const cabecalhos = dados.cabecalhos || ['Data', 'Paciente', 'Hora', 'Modalidade', 'Status', 'Pagamento', 'Valor'];
    const colunaFinalMonetaria = dados.colunaFinalMonetaria !== false;
    const colunasRegistro = registro => registro.colunas || [registro.data, registro.paciente, registro.hora, registro.modalidade, registro.status, registro.pagamento, registro.valor];
    const celulaTexto = (referencia, valor, estilo = 0) => `<c r="${referencia}" t="inlineStr" s="${estilo}"><is><t xml:space="preserve">${escaparXmlExcel(valor)}</t></is></c>`;
    const celulaNumero = (referencia, valor, estilo = 3) => `<c r="${referencia}" s="${estilo}"><v>${Number(valor || 0).toFixed(2)}</v></c>`;
    const linhas = [];
    linhas.push(`<row r="1" ht="28" customHeight="1">${celulaTexto('A1', dados.titulo || 'Demonstrativo Financeiro de Atendimentos', 1)}</row>`);
    linhas.push(`<row r="2">${celulaTexto('A2', `Paciente: ${dados.paciente}`)}</row>`);
    linhas.push(`<row r="3">${celulaTexto('A3', `Período: ${dados.inicioBR} a ${dados.fimBR}`)}</row>`);
    linhas.push('<row r="4"/>');
    linhas.push(`<row r="5">${cabecalhos.map((cabecalho, indice) => celulaTexto(`${colunaExcel(indice + 1)}5`, cabecalho, 2)).join('')}</row>`);
    dados.registros.forEach((registro, indice) => {
        const linha = indice + 6;
        const celulas = colunasRegistro(registro).map((valor, indiceColuna) => {
            const referencia = `${colunaExcel(indiceColuna + 1)}${linha}`;
            return colunaFinalMonetaria && indiceColuna === cabecalhos.length - 1
                ? celulaNumero(referencia, converterTextoMoedaParaNumero(valor))
                : celulaTexto(referencia, valor);
        }).join('');
        linhas.push(`<row r="${linha}">${celulas}</row>`);
    });
    const linhaTotal = dados.registros.length + 6;
    if (colunaFinalMonetaria) {
        linhas.push(`<row r="${linhaTotal}">${celulaTexto(`F${linhaTotal}`, 'Total', 4)}${celulaNumero(`G${linhaTotal}`, dados.total, 4)}</row>`);
    } else {
        linhas.push(`<row r="${linhaTotal}">${celulaTexto(`A${linhaTotal}`, dados.rodape || `Total de registros: ${dados.registros.length}`, 4)}</row>`);
    }

    const planilha = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="13" customWidth="1"/><col min="2" max="2" width="28" customWidth="1"/><col min="3" max="3" width="10" customWidth="1"/><col min="4" max="4" width="17" customWidth="1"/><col min="5" max="5" width="16" customWidth="1"/><col min="6" max="6" width="18" customWidth="1"/><col min="7" max="7" width="14" customWidth="1"/></cols><sheetData>${linhas.join('')}</sheetData><mergeCells count="3"><mergeCell ref="A1:G1"/><mergeCell ref="A2:G2"/><mergeCell ref="A3:G3"/></mergeCells></worksheet>`;
    const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF172033"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF172033"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF0F8"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center"/></xf><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`;
    const arquivos = [
        { nome: '[Content_Types].xml', conteudo: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
        { nome: '_rels/.rels', conteudo: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
        { nome: 'xl/workbook.xml', conteudo: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Relatório financeiro" sheetId="1" r:id="rId1"/></sheets></workbook>' },
        { nome: 'xl/_rels/workbook.xml.rels', conteudo: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
        { nome: 'xl/styles.xml', conteudo: estilos },
        { nome: 'xl/worksheets/sheet1.xml', conteudo: planilha }
    ];
    return new Blob([criarZipSimples(arquivos)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function exportarRelatorioExcel() {
    const dados = coletarDadosPdfCompartilhavel();
    if (!dados) {
        alert('Gere o relatório antes de exportar para Excel.');
        return;
    }

    const arquivo = criarArquivoExcelXlsx(dados);
    const url = URL.createObjectURL(arquivo);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'demonstrativo-financeiro-atendimentos.xlsx';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function gerarPdfRelatorio() {
    const resultado = document.getElementById('resultadoRelatorio');
    const inicio = document.getElementById('dataInicioRelatorio')?.value;
    const fim = document.getElementById('dataFimRelatorio')?.value;
    const paciente = document.getElementById('filtroPacienteRelatorio')?.selectedOptions[0]?.text || 'Todos os pacientes';
    const tipo = document.getElementById('tipoRelatorio')?.selectedOptions[0]?.text || 'Resumo Completo';

    if (!resultado || !resultado.querySelector('table')) {
        alert('Gere o relatório antes de criar o PDF.');
        return;
    }

    const janela = window.open('', '_blank', 'width=1100,height=800');
    if (!janela) {
        alert('O navegador bloqueou a nova janela. Permita pop-ups para gerar o PDF.');
        return;
    }

    const tabela = resultado.querySelector('table');
    const total = Array.from(tabela.querySelectorAll('tbody tr')).reduce((soma, linha) => {
        const textoValor = linha.cells[6]?.innerText || '0';
        return soma + converterTextoMoedaParaNumero(textoValor);
    }, 0);
    const inicioBR = inicio ? formatarDataBR(criarDataLocal(inicio)) : '--';
    const fimBR = fim ? formatarDataBR(criarDataLocal(fim)) : '--';
    const logoRelatorio = 'data:image/png;base64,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';
    janela.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title></title><style>
        @page { margin: 12mm; } body { font-family: Arial, sans-serif; color: #172033; margin: 28px; } .cabecalho { position: relative; min-height: 75px; display: flex; align-items: center; justify-content: center; margin-bottom: 18px; } .logo { position: absolute; left: 0; width: 195px; height: auto; object-fit: contain; } h1 { margin: 0; padding: 0 205px; font-size: 24px; text-align: center; } .filtros { color: #4b5563; margin-bottom: 20px; line-height: 1.6; } table { width: 100%; border-collapse: collapse; font-size: 12px; } th, td { padding: 8px; text-align: left; border-bottom: 1px solid #cbd5e1; } th { background: #eaf0f8; } .total-final { margin-top: 12px; text-align: right; font-size: 15px; font-weight: 700; } @media print { body { margin: 0; } }
    </style></head><body><div class="cabecalho"><img class="logo" src="${logoRelatorio}" alt="Logo"><h1>Demonstrativo Financeiro de Atendimentos</h1></div><div class="filtros"><b>Paciente:</b> ${escaparHTML(paciente)}<br><b>Período:</b> ${escaparHTML(inicioBR)} a ${escaparHTML(fimBR)}</div>${resultado.innerHTML}<div class="total-final">Total: ${formatarMoeda(total)}</div><script>window.onload = () => window.print();<\/script></body></html>`);
    janela.document.close();
}

function normalizarTextoPesquisa(valor) {
    return String(valor || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR')
        .trim();
}

function atualizarBotaoLimparPesquisaPacientes() {
    const campo = document.getElementById('pesquisaPacientes');
    const botao = document.getElementById('btnLimparPesquisaPacientes');
    if (botao) botao.hidden = !campo?.value.trim();
}

function renderizarListaPacientes() {
    const lista = document.getElementById('listaPacientes');
    if (!lista) return;

    const pesquisa = normalizarTextoPesquisa(document.getElementById('pesquisaPacientes')?.value);
    const filtroStatus = document.getElementById('filtroStatusPacientes')?.value || 'Ativo';
    const pacientesOrdenados = [...pacientesListagemCache]
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
    const pacientesFiltrados = pacientesOrdenados.filter(paciente => {
        const statusCompativel = filtroStatus === 'Todos' || (paciente.status || 'Ativo') === filtroStatus;
        const pesquisaCompativel = !pesquisa || normalizarTextoPesquisa(paciente.nome).includes(pesquisa);
        return statusCompativel && pesquisaCompativel;
    });

    if (pacientesFiltrados.length === 0) {
        lista.innerHTML = pesquisa
            ? '<div>Nenhum paciente encontrado para esta pesquisa.</div>'
            : `<div>Nenhum paciente ${filtroStatus === 'Todos' ? '' : filtroStatus.toLowerCase()} localizado.</div>`;
        return;
    }

    lista.innerHTML = pacientesFiltrados.map(paciente => `
        <div class="cardPaciente" style="${statusPacienteEhInativo(paciente) ? 'opacity:0.65;' : ''}">
            <strong>${escaparHTML(paciente.nome || '')}</strong><br>
            <small>WhatsApp: ${escaparHTML(paciente.telefone || 'Não informado')}</small><br>
            <span class="paciente-modalidade"><span>Modalidade:</span> <strong>${escaparHTML(paciente.modalidade || 'Não definida')}</strong></span>
            <button class="btn-editar" style="margin-top:10px;" onclick="prepararEdicaoPaciente('${paciente.id}')">Ver perfil / calendário</button>
        </div>
    `).join('');
}

async function carregarPacientes() {
    if (!bancoDados) return;
    const lista = document.getElementById('listaPacientes');
    if (!lista) return;
    lista.innerHTML = '<div>Buscando listagem...</div>';
    try {
        const [respostaPacientes, respostaPlanos] = await Promise.all([
            bancoDados.from('pacientes').select('*').order('nome'),
            bancoDados.from('planos_atendimento').select('paciente_id, modalidade').eq('ativo', true)
        ]);
        if (respostaPacientes.error) throw respostaPacientes.error;

        const modalidadePorPaciente = new Map();
        (respostaPlanos.data || []).forEach(plano => {
            if (!modalidadePorPaciente.has(String(plano.paciente_id))) {
                modalidadePorPaciente.set(String(plano.paciente_id), plano.modalidade || 'Não definida');
            }
        });
        pacientesListagemCache = (respostaPacientes.data || []).map(paciente => ({
            ...paciente,
            modalidade: modalidadePorPaciente.get(String(paciente.id)) || 'Não definida'
        }));
        atualizarBotaoLimparPesquisaPacientes();
        renderizarListaPacientes();
    } catch (err) {
        console.error(err);
        lista.innerHTML = '<div>Não foi possível carregar os pacientes.</div>';
    }
}

function limparPesquisaPacientes() {
    const campo = document.getElementById('pesquisaPacientes');
    if (campo) {
        campo.value = '';
        campo.focus();
    }
    atualizarBotaoLimparPesquisaPacientes();
    renderizarListaPacientes();
}
window.limparPesquisaPacientes = limparPesquisaPacientes;

window.prepararEdicaoPaciente = async function(id) {
    idPacienteEditando = id;
    try {
        const { data } = await bancoDados.from('pacientes').select('*').eq('id', id);
        const p = data[0];
        mostrarTela('novoPaciente');
        if (document.getElementById('nome')) document.getElementById('nome').value = p.nome || '';
        if (document.getElementById('cpf')) document.getElementById('cpf').value = p.cpf || '';
        if (document.getElementById('telefone')) document.getElementById('telefone').value = p.telefone || '';
        if (document.getElementById('email')) document.getElementById('email').value = p.email || '';
        if (document.getElementById('dataNascimento')) document.getElementById('dataNascimento').value = p.data_nascimento || '';
        if (document.getElementById('endereco')) document.getElementById('endereco').value = p.endereco || '';
        if (document.getElementById('responsavel')) document.getElementById('responsavel').value = p.responsavel || '';
        if (document.getElementById('observacoes')) document.getElementById('observacoes').value = p.observacoes || '';
        if (document.getElementById('statusVinculo')) document.getElementById('statusVinculo').value = p.status || 'Ativo';

        const planoRes = await bancoDados.from('planos_atendimento').select('*').eq('paciente_id', id);
        if (planoRes.data && planoRes.data.length > 0) {
            const pl = planoRes.data[0];
            if (document.getElementById('dataInicial')) document.getElementById('dataInicial').value = pl.data_inicio || '';
            if (document.getElementById('diaSemana')) document.getElementById('diaSemana').value = pl.dia_semana || 'Segunda';
            if (document.getElementById('frequencia')) document.getElementById('frequencia').value = pl.frequencia || 'Semanal';
            if (document.getElementById('horario')) document.getElementById('horario').value = pl.hora_padrao || '';
            if (document.getElementById('modalidade')) document.getElementById('modalidade').value = pl.modalidade || 'Presencial';
            if (document.getElementById('valor')) document.getElementById('valor').value = pl.valor || '';
            if (document.getElementById('formaCobranca')) document.getElementById('formaCobranca').value = pl.forma_cobranca || 'Mensal';
        }
        configurarPeriodoPadraoSidebar();
        renderizarSidebarCalendarioPaciente(id);
    } catch (err) {
        console.error(err);
        alert('Erro ao carregar prontuário.');
    }
};

async function salvarPaciente() {
    if (!bancoDados) return;
    const nome = document.getElementById('nome')?.value;
    if (!nome) {
        alert('O nome é obrigatório.');
        return;
    }
    const payloadPaciente = {
        nome: nome,
        cpf: document.getElementById('cpf')?.value || '',
        telefone: document.getElementById('telefone')?.value || '',
        email: document.getElementById('email')?.value || '',
        data_nascimento: document.getElementById('dataNascimento')?.value || null,
        endereco: document.getElementById('endereco')?.value || '',
        responsavel: document.getElementById('responsavel')?.value || '',
        observacoes: document.getElementById('observacoes')?.value || '',
        status: document.getElementById('statusVinculo')?.value || 'Ativo'
    };

    try {
        let pacienteId = idPacienteEditando;
        let pacienteAnterior = null;
        if (idPacienteEditando) {
            const { data: dadosAnteriores } = await bancoDados.from('pacientes').select('nome, status').eq('id', idPacienteEditando);
            pacienteAnterior = dadosAnteriores?.[0] || null;
            await bancoDados.from('pacientes').update(payloadPaciente).eq('id', idPacienteEditando);
        } else {
            const { data } = await bancoDados.from('pacientes').insert([payloadPaciente]).select();
            pacienteId = data[0].id;
            idPacienteEditando = pacienteId;
        }

        const payloadPlano = {
            paciente_id: pacienteId,
            data_inicio: document.getElementById('dataInicial')?.value || null,
            dia_semana: document.getElementById('diaSemana')?.value || 'Segunda',
            frequencia: document.getElementById('frequencia')?.value || 'Semanal',
            hora_padrao: document.getElementById('horario')?.value || '',
        modalidade: document.getElementById('modalidade')?.value || 'Presencial',
        valor: Number(document.getElementById('valor')?.value || 0),
        forma_cobranca: document.getElementById('formaCobranca')?.value || 'Mensal',
        ativo: !statusPacienteEhInativo(payloadPaciente)
        };

        const { data: planoExistente } = await bancoDados.from('planos_atendimento').select('id').eq('paciente_id', pacienteId);
        if (planoExistente && planoExistente.length > 0) {
            await bancoDados.from('planos_atendimento').update(payloadPlano).eq('paciente_id', pacienteId);
        } else {
            await bancoDados.from('planos_atendimento').insert([payloadPlano]);
        }

        // Ao inativar, exclui apenas agendamentos futuros. Não altera débitos nem sessões passadas.
        if (statusPacienteEhInativo(payloadPaciente) && pacienteId) {
            const hojeISO = formatarDataISO(normalizarData(new Date()));
            const { error: erroLimpeza } = await bancoDados.from('agendamentos')
                .delete().eq('paciente_id', pacienteId).gt('data', hojeISO);
            if (erroLimpeza) throw erroLimpeza;
        }

        await registrarLogSistema({
            acao: pacienteAnterior ? 'Paciente atualizado' : 'Paciente cadastrado',
            entidade: 'paciente',
            entidadeId: pacienteId,
            pacienteId,
            pacienteNome: payloadPaciente.nome,
            detalhes: statusPacienteEhInativo(payloadPaciente)
                ? 'Paciente marcado como inativo; as projeções futuras foram ocultadas sem alterar o histórico de status.'
                : (pacienteAnterior ? 'Dados do perfil e do plano clínico atualizados.' : 'Novo paciente e plano clínico cadastrados.'),
            dadosAntes: pacienteAnterior ? { status: pacienteAnterior.status } : null,
            dadosDepois: { status: payloadPaciente.status, frequencia: payloadPlano.frequencia, horario: payloadPlano.hora_padrao, modalidade: payloadPlano.modalidade, valor: payloadPlano.valor }
        });
        alert('Prontuário salvo com sucesso!');
        mostrarTela('pacientes');
    } catch (err) {
        console.error(err);
        alert('Erro ao salvar.');
    }
}

window.excluirPacienteAtual = async function() {
    if (!idPacienteEditando || !confirm("Remover permanentemente este registro?")) return;
    try {
        const pacienteId = idPacienteEditando;
        const nomePaciente = document.getElementById('nome')?.value || await obterNomePacienteParaLog(pacienteId);
        await registrarLogSistema({
            acao: 'Paciente removido', entidade: 'paciente', entidadeId: pacienteId,
            pacienteId, pacienteNome: nomePaciente,
            detalhes: 'Registro, plano clínico e agendamentos foram removidos permanentemente.'
        });
        await bancoDados.from('planos_atendimento').delete().eq('paciente_id', idPacienteEditando);
        await bancoDados.from('agendamentos').delete().eq('paciente_id', idPacienteEditando);
        await bancoDados.from('pacientes').delete().eq('id', idPacienteEditando);
        idPacienteEditando = null;
        mostrarTela('pacientes');
    } catch (err) {
        console.error(err);
    }
};

function carregarConfiguracoesCampos() {
    if (document.getElementById('cfgTituloClinica')) document.getElementById('cfgTituloClinica').value = obterTituloClinicaConfigurado();
    if (document.getElementById('cfgSubtituloClinica')) document.getElementById('cfgSubtituloClinica').value = obterSubtituloClinicaConfigurado();
    const temaSalvo = localStorage.getItem('cfg_tema_sistema') || 'claro';
    if (document.getElementById('cfgTemaSistema')) document.getElementById('cfgTemaSistema').value = temaSalvo;
    if (document.getElementById('cfgCorSidebar')) document.getElementById('cfgCorSidebar').value = localStorage.getItem('cfg_cor_sidebar') || '#1e293b';
    if (document.getElementById('cfgCorPrincipal')) document.getElementById('cfgCorPrincipal').value = localStorage.getItem('cfg_cor_principal') || '#2563eb';
    if (document.getElementById('cfgCorFonte')) document.getElementById('cfgCorFonte').value = localStorage.getItem('cfg_cor_fonte') || (temaSalvo === 'escuro' ? '#cbd5e1' : '#334155');
    if (document.getElementById('cfgCorFundoAbertura')) document.getElementById('cfgCorFundoAbertura').value = localStorage.getItem('cfg_cor_fundo_abertura') || '#000000';

    const urlLogoSalva = localStorage.getItem('cfg_logo_url') || '';
    if (document.getElementById('cfgLogoUrl')) {
        document.getElementById('cfgLogoUrl').value = urlLogoSalva.startsWith('data:image') ? '(Arquivo local anexado)' : urlLogoSalva;
    }
    const imagemAberturaSalva = localStorage.getItem('cfg_imagem_abertura_url') || '';
    if (document.getElementById('cfgImagemAberturaUrl')) {
        document.getElementById('cfgImagemAberturaUrl').value = imagemAberturaSalva.startsWith('data:image') ? '(Arquivo local anexado)' : imagemAberturaSalva;
    }
}

function corDeFundoEhClara(cor) {
    const hexadecimal = String(cor || '').replace('#', '').trim();
    if (!/^[0-9a-f]{6}$/i.test(hexadecimal)) return false;
    const vermelho = parseInt(hexadecimal.slice(0, 2), 16);
    const verde = parseInt(hexadecimal.slice(2, 4), 16);
    const azul = parseInt(hexadecimal.slice(4, 6), 16);
    return ((vermelho * 0.299) + (verde * 0.587) + (azul * 0.114)) > 165;
}

function aplicarConfiguracoesVisuais() {
    const titulo = obterTituloClinicaConfigurado();
    const subtitulo = obterSubtituloClinicaConfigurado();
    const logoUrl = localStorage.getItem('cfg_logo_url') || '';
    const tema = localStorage.getItem('cfg_tema_sistema') || 'claro';
    const corSidebar = localStorage.getItem('cfg_cor_sidebar') || '#1e293b';
    const corPrincipal = localStorage.getItem('cfg_cor_principal') || '#2563eb';
    const corFonte = localStorage.getItem('cfg_cor_fonte') || (tema === 'escuro' ? '#cbd5e1' : '#334155');
    const imagemAberturaUrl = localStorage.getItem('cfg_imagem_abertura_url') || '';
    const corFundoAbertura = localStorage.getItem('cfg_cor_fundo_abertura') || '#000000';
    const fundoAberturaClaro = corDeFundoEhClara(corFundoAbertura);

    if (document.getElementById('nomeClinicaTexto')) document.getElementById('nomeClinicaTexto').innerText = titulo;
    if (document.getElementById('subtituloClinicaTexto')) document.getElementById('subtituloClinicaTexto').innerText = subtitulo;
    if (document.getElementById('mobileTituloClinica')) document.getElementById('mobileTituloClinica').innerText = titulo;
    if (document.getElementById('mobileSubtituloClinica')) document.getElementById('mobileSubtituloClinica').innerText = subtitulo;
    if (document.getElementById('tituloAbertura')) document.getElementById('tituloAbertura').innerText = titulo;
    if (document.getElementById('subtituloAbertura')) document.getElementById('subtituloAbertura').innerText = subtitulo;

    const imgLogo = document.getElementById('logoClinicaDisplay');
    if (imgLogo) {
        if (logoUrl) {
            imgLogo.src = logoUrl;
            imgLogo.style.display = 'block';
        } else {
            imgLogo.style.display = 'none';
        }
    }

    const telaAbertura = document.getElementById('telaAbertura');
    const logoAbertura = document.getElementById('logoAbertura');
    const simboloAbertura = document.getElementById('simboloAbertura');
    const imagemExibidaNaAbertura = imagemAberturaUrl || IMAGEM_PADRAO_ABERTURA;
    if (telaAbertura) {
        telaAbertura.classList.toggle('tela-abertura-com-imagem', Boolean(imagemExibidaNaAbertura));
        telaAbertura.dataset.imagemAberturaPadrao = imagemAberturaUrl ? 'false' : 'true';
    }
    if (logoAbertura) {
        if (imagemExibidaNaAbertura) {
            const usarImagemPadraoDeAbertura = () => {
                logoAbertura.dataset.imagemPadrao = 'true';
                logoAbertura.src = IMAGEM_PADRAO_ABERTURA;
                logoAbertura.alt = 'Imagem padrão de abertura da clínica';
                logoAbertura.style.display = 'block';
                if (simboloAbertura) simboloAbertura.style.display = 'none';
                if (telaAbertura) {
                    telaAbertura.classList.add('tela-abertura-com-imagem');
                    telaAbertura.dataset.imagemAberturaPadrao = 'true';
                }
            };

            logoAbertura.dataset.imagemPadrao = imagemAberturaUrl ? 'false' : 'true';
            logoAbertura.src = imagemExibidaNaAbertura;
            logoAbertura.alt = imagemAberturaUrl ? 'Imagem da tela de abertura' : 'Imagem padrão de abertura da clínica';
            logoAbertura.style.display = 'block';
            if (simboloAbertura) simboloAbertura.style.display = 'none';
            logoAbertura.onerror = () => {
                // Uma configuração antiga ou inválida não pode ocultar a imagem padrão no celular.
                if (logoAbertura.dataset.imagemPadrao !== 'true') {
                    usarImagemPadraoDeAbertura();
                    return;
                }
                logoAbertura.style.display = 'none';
                if (simboloAbertura) simboloAbertura.style.display = 'grid';
                if (telaAbertura) telaAbertura.classList.remove('tela-abertura-com-imagem');
            };
        } else {
            logoAbertura.removeAttribute('src');
            logoAbertura.style.display = 'none';
            if (simboloAbertura) simboloAbertura.style.display = 'grid';
        }
    }

    if (tema === 'escuro') {
        document.body.classList.add('dark-theme');
    } else {
        document.body.classList.remove('dark-theme');
    }

    document.documentElement.style.setProperty('--sidebar-bg', corSidebar);
    document.documentElement.style.setProperty('--primary-color', corPrincipal);
    document.documentElement.style.setProperty('--text-main', corFonte);
    document.documentElement.style.setProperty('--text-dark', corFonte);
    document.documentElement.style.setProperty('--splash-bg', corFundoAbertura);
    document.documentElement.style.setProperty('--splash-text', fundoAberturaClaro ? '#172033' : '#ffffff');
    document.documentElement.style.setProperty('--splash-muted', fundoAberturaClaro ? 'rgba(23, 32, 51, 0.76)' : 'rgba(255, 255, 255, 0.88)');
    document.documentElement.style.setProperty('--splash-card-bg', fundoAberturaClaro ? 'rgba(255, 255, 255, 0.58)' : 'rgba(255, 255, 255, 0.10)');
    document.documentElement.style.setProperty('--splash-card-border', fundoAberturaClaro ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.28)');
    document.documentElement.style.setProperty('--splash-indicator-bg', fundoAberturaClaro ? 'rgba(15, 23, 42, 0.18)' : 'rgba(255, 255, 255, 0.24)');
}

function iniciarTelaAbertura() {
    const telaAbertura = document.getElementById('telaAbertura');
    if (!telaAbertura) return;

    if (temporizadorTelaAbertura) window.clearTimeout(temporizadorTelaAbertura);
    telaAbertura.hidden = false;
    telaAbertura.classList.remove('tela-abertura-saindo');
    document.body.classList.add('tela-abertura-ativa');
    document.documentElement.classList.add('tela-abertura-ativa');

    temporizadorTelaAbertura = window.setTimeout(() => {
        telaAbertura.classList.add('tela-abertura-saindo');
        document.body.classList.remove('tela-abertura-ativa');
        document.documentElement.classList.remove('tela-abertura-ativa');
        window.setTimeout(() => { telaAbertura.hidden = true; }, 450);
    }, 3000);
}

function salvarConfiguracoes() {
    const titulo = document.getElementById('cfgTituloClinica')?.value || TITULO_PADRAO_CLINICA;
    const subtitulo = document.getElementById('cfgSubtituloClinica')?.value || SUBTITULO_PADRAO_CLINICA;
    const tema = document.getElementById('cfgTemaSistema')?.value || 'claro';
    const corSidebar = document.getElementById('cfgCorSidebar')?.value || '#1e293b';
    const corPrincipal = document.getElementById('cfgCorPrincipal')?.value || '#2563eb';
    const corFonte = document.getElementById('cfgCorFonte')?.value || '#334155';
    const corFundoAbertura = document.getElementById('cfgCorFundoAbertura')?.value || '#000000';

    localStorage.setItem('cfg_titulo_clinica', titulo);
    localStorage.setItem('cfg_subtitulo_clinica', subtitulo);
    localStorage.setItem('cfg_tema_sistema', tema);
    localStorage.setItem('cfg_cor_sidebar', corSidebar);
    localStorage.setItem('cfg_cor_principal', corPrincipal);
    localStorage.setItem('cfg_cor_fonte', corFonte);
    localStorage.setItem('cfg_cor_fundo_abertura', corFundoAbertura);

    if (uploadLogoBase64) {
        localStorage.setItem('cfg_logo_url', uploadLogoBase64);
        uploadLogoBase64 = "";
    } else {
        const urlInput = document.getElementById('cfgLogoUrl')?.value || '';
        if (urlInput && urlInput !== '(Arquivo local anexado)') {
            localStorage.setItem('cfg_logo_url', urlInput);
        }
    }
    if (uploadImagemAberturaBase64) {
        localStorage.setItem('cfg_imagem_abertura_url', uploadImagemAberturaBase64);
        uploadImagemAberturaBase64 = "";
    } else {
        const urlImagemAbertura = document.getElementById('cfgImagemAberturaUrl')?.value || '';
        if (urlImagemAbertura && urlImagemAbertura !== '(Arquivo local anexado)') {
            localStorage.setItem('cfg_imagem_abertura_url', urlImagemAbertura);
        }
    }
    aplicarConfiguracoesVisuais();
    void registrarLogSistema({
        acao: 'Configurações atualizadas', entidade: 'configuracoes',
        detalhes: 'Preferências visuais e identificação da clínica atualizadas.',
        dadosDepois: { titulo, subtitulo, tema, corSidebar, corPrincipal }
    });
    mostrarAvisoSistema('Configurações salvas com sucesso!');
}


