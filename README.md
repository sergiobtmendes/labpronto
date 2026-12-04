# LabPronto

Site estático para transformar resultados laboratoriais em linhas por coleta, prontas para conferência e cópia para o prontuário. Entrada por texto ou PDF com texto selecionável. Todo o conteúdo é processado no navegador, sem IA, servidor de processamento, banco, telemetria ou persistência dos exames.

## Usar localmente

Com Node.js 24 ou superior, execute `node serve.mjs` e abra http://127.0.0.1:4173. Mantenha esse terminal aberto. A abertura direta do HTML por `file://` não permite carregar os módulos/PDF de maneira confiável; use o servidor local ou publique no GitHub Pages.

1. Cole o texto ou selecione um PDF (até 20 MB / 80 páginas).
2. Informe uma data para trechos sem data, se necessário.
3. Gere e confira o resumo, a tabela de origem e os trechos não extraídos.
4. Ajuste o texto editável e copie.

## Publicar no GitHub Pages

Crie um repositório e envie os arquivos desta pasta para a raiz da branch `main`, incluindo `vendor/`, `.nojekyll` e `.github/workflows/pages.yml`.

Em **Settings → Pages → Build and deployment → Source**, selecione **GitHub Actions**. Rode novamente o workflow **Publicar LabPronto** se a primeira execução ocorreu antes da configuração. O workflow publica somente os arquivos estáticos necessários. Não exige chave de API.

GitHub Pages suporta domínio próprio; configure-o depois que o endereço padrão estiver funcionando. Não inclua PDFs reais, dados de pacientes, senhas ou chaves de API no repositório.

Documentação: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site

## Formato e limites desta versão

- Mais recente primeiro, uma linha por coleta. Reconhece datas antes dos resultados e carimbos `Coletado em(...)` no rodapé de cada bloco. O horário aparece quando há mais de uma coleta no mesmo dia.
- O resumo principal usa os resultados atuais. Se houver `LAUDO EVOLUTIVO`, o quadro comparativo é omitido e a interface informa isso. Datas de referência, emissão e números de página não viram coletas.
- Reconhece títulos separados do `RESULTADO:` por material e método; palavras do hemograma espaçadas pelo PDF; percentuais seguidos de contagem absoluta; e valores deslocados, associados somente quando há um único exame pendente compatível com a unidade.
- Hemograma → renal/eletrólitos → hepático → coagulação → outros → marcadores → gasometria.
- Ponto decimal; unidades e referências omitidas no resumo, preservadas nos trechos originais.
- Plaquetas em milhares (`243000` → `243k`); contagens explícitas em `x10^3`, `x10^9` ou `mil` são normalizadas para contagem absoluta. Não calcula neutrófilos a partir de percentual, eTFG ou outros exames derivados.
- Na ausência de ano explícito, utiliza o ano corrente somente para ordenar as datas. O ano só aparece quando solicitado ou necessário para distinguir anos diferentes.
- Resultados repetidos idênticos são deduplicados. Valores diferentes do mesmo exame na mesma coleta são retirados do resumo e sinalizados.
- Datas inválidas bloqueiam a associação dos resultados seguintes até um novo cabeçalho de coleta válido. Sem data identificada, a saída mostra `Sem data`.
- O texto extraído de um PDF pode perder a relação entre colunas. Se mais de um exame pendente for compatível com um valor deslocado, a associação fica para revisão. A detecção não garante cobertura de todos os exames nem de todos os modelos de laudo.
- Preserva eletrólitos séricos e da gasometria separadamente. Quando há apenas um cálcio ionizado de gasometria, ele aparece no grupo renal/eletrólitos, conforme o formato compacto. Glicose e CO2 total da gasometria não entram nesse formato; a conferência original permanece disponível.
- PDFs escaneados não têm OCR. Páginas sem texto são sinalizadas. Laudos de imagem, culturas narrativas, nomes de exames não cadastrados e formatos não reconhecidos não são resumidos automaticamente.
- As abreviações pressupõem conferência das unidades originais. Não converte unidades bioquímicas (por exemplo, creatinina em µmol/L), não interpreta valores e não sugere condutas.
- Sem armazenamento local ou envio dos exames. O site e seus arquivos são baixados do host; o conteúdo dos exames permanece em memória nesta aba. “Limpar tudo” remove fonte e resultado da interface. O texto copiado fica na área de transferência do dispositivo.

## Verificação

`node --test tests/*.test.mjs`

Em ambientes que bloqueiam subprocessos: `node --test --test-isolation=none tests/*.test.mjs`.

O botão de exemplo usa um laudo completo de 12 páginas com dados fictícios de `examples/report.mjs`, também usado nos testes de regressão. Nenhum laudo real é incluído no repositório.

Biblioteca PDF: Mozilla PDF.js / pdfjs-dist 6.5.438, distribuída em `vendor/`, licença Apache-2.0 em `vendor/LICENSE`. Arquivos locais, sem CDN em tempo de uso. Documentação: https://mozilla.github.io/pdf.js/

Para adicionar exames/aliases, edite `engine.mjs` e acrescente exemplos representativos aos testes. Para oferecer interpretação de layouts arbitrários por IA/OCR, use um backend separado e avalie o tratamento dos dados antes de integrá-lo. Chaves de API nunca devem ir no JavaScript público.
