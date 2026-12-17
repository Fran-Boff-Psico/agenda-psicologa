# Integração automática YSQ-S3 ↔ Google Drive

## Instalação no projeto Google Apps Script já criado

1. Acesse o projeto com a conta Google proprietária da pasta YSQ-S3 da clínica.
2. Abra o arquivo `Código.gs`, apague o conteúdo inicial e cole **todo o conteúdo** de `Code.gs` deste diretório.
3. Clique em **Configurações do projeto (⚙) → Propriedades do script → Adicionar propriedade**.
4. Nome da propriedade: `YSQ_BRIDGE_TOKEN`. Valor: copie a chave do arquivo privado fornecido separadamente na conversa. **Jamais coloque a chave no GitHub ou no código-fonte público.**
5. Salve as propriedades e o código.
6. No seletor de funções, selecione `instalarIntegracaoYSQ` e clique em **Executar**.
7. Conceda acesso ao **Google Drive**, **Google Docs**, **serviços externos** e **gatilhos**, com a conta correta.
8. Se a execução concluir sem erro, a rotina `sincronizarYSQ` funcionará automaticamente a cada minuto, inclusive com a agenda fechada.
9. Para conferir a conexão, execute a função `testarIntegracaoYSQ` e examine o **Registro de execução**.

**Não é necessário publicar o Apps Script como Web App.**

## Arquivos

- Pasta raiz: a pasta YSQ-S3 já existente no Google Drive da clínica.
- Cada paciente: uma pasta com o nome que preencheu no questionário.
- Cada avaliação: subpasta `YSQ-S3_<ID completo>`.
- Dentro dela: PDF de correção e CSV das 90 perguntas, respostas e correção ao final.
- Se a conclusão ocorrer com o Apps Script indisponível, a avaliação permanece no Supabase e será processada em nova tentativa.
- Exclusões confirmadas no painel são processadas pelo Apps Script: o serviço confirma a identidade da pasta e remove apenas a avaliação correspondente. Em caso de falha, o registro permanece para evitar divergências.

## Segurança

A chave fica exclusivamente nas **Propriedades do script**; o servidor armazena somente seu hash SHA-256. O arquivo de chave não está neste repositório. O gatilho roda sob a conta que instalou a automação; nenhuma autorização do Google é exigida dos pacientes.

## Observações

O processamento normalmente inicia no próximo acionamento do gatilho, em aproximadamente um minuto (podendo variar conforme a execução do Google). Não é instantâneo. A rotina requer a permissão continuada da conta Google e sua disponibilidade; falhas podem ser examinadas nos registros de execução do Apps Script.
## Atualização visual do PDF — versão 2

A partir desta atualização, a correção mostra **Soma → Média**, nesta ordem. O PDF recebe o mesmo símbolo de `assets/logo Prontuário.png` usado nos documentos da clínica, no canto superior esquerdo, tipografia Arial e uma tabela de 18 esquemas.

**Para ativar na conta Google da clínica:** substitua todo o conteúdo de `Código.gs` pelo `Code.gs` atualizado deste diretório e clique em Salvar. O acionador existente `sincronizarYSQ` continuará ativo; não é necessário instalar outro nem conceder autorização novamente, exceto se o Google solicitar novas permissões.

O serviço identifica PDFs antigos pela coluna `drive_pdf_versao` e os atualiza automaticamente após o novo código ser salvo. A nova versão do PDF é criada primeiro e a anterior só então é movida para a lixeira da mesma conta, preservando a possibilidade de recuperação. **Respostas, CSVs, históricos e demais documentos não são alterados.**

No Apps Script, use `testarIntegracaoYSQ` e consulte as execuções de `sincronizarYSQ` para confirmar que o Google Drive está acessível. Se houver erro ao buscar a imagem, o PDF antigo é mantido e a automação tentará novamente.


## Atualização visual do PDF — versão 3

A tela da Agenda e o PDF agora apresentam as quatro colunas **Esquema | Soma | Média | Questão**. A referência de Questão usa os números armazenados na correção, separados por hífen. O PDF tem logotipo proporcional ampliado e títulos maiores no cabeçalho. O CSV novo usa a mesma identificação de coluna; os CSVs já arquivados permanecem intactos, pois já contêm a referência.

Para atualizar o arquivamento automático, substitua integralmente o Código.gs pelo Code.gs atual e salve. O acionador existente solicita a versão 3 e os PDFs antigos serão atualizados conforme a sincronização. Não é necessário recriar o gatilho nem alterar a chave.
