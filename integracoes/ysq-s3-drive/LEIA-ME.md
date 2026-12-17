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