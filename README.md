<p align="center">
  <img src="client/almoco192.png" width="96" alt="Ícone Meu Almoço">
</p>

<h1 align="center">Meu Almoço</h1>

<p align="center">Uma ferramenta simples para calcular o horário de volta do intervalo e lembrar de bater o ponto.</p>

<p align="center">
  <a href="https://meu-almoco.acuteburr3.chatgpt.site/">Acessar aplicativo</a>
</p>

## Sobre o projeto

O Meu Almoço é uma ferramenta para facilitar o acompanhamento de um intervalo de 1 hora e 36 minutos. Informe o horário de saída para calcular a hora de retorno e acompanhar o tempo restante.

## Funcionalidades

- Cálculo automático do intervalo de 96 minutos e contagem regressiva em tempo real.
- Horário de retorno em destaque e barra de progresso com cores de atenção.
- Lembretes de 10 e 5 minutos e no horário de retorno, conforme permissões e compatibilidade do navegador.
- Alarme sonoro, vibração, aviso antecipado personalizado e recomendação do despertador do celular.
- Testes separados de notificações e de som/vibração.
- Correção do horário de saída e confirmação de finalização.
- Histórico individual dos últimos sete dias e tratamento de intervalos não finalizados.
- Tema claro e escuro, tamanho de texto ajustável, modo relógio ampliado e instalação como PWA.
- Persistência local, uso offline após o carregamento inicial e interface responsiva.

## Como usar

1. Informe a hora em que bateu o ponto de saída.
2. Consulte o horário calculado de retorno.
3. Ative os lembretes conforme sua preferência e programe o despertador do celular.
4. Bata o ponto no equipamento da empresa e finalize o almoço no aplicativo.

**Exemplo:** saída às 12:00 → retorno às **13:36**.

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Interface | HTML, CSS e JavaScript |
| Aplicativo instalável | PWA, Web App Manifest e Service Worker |
| Alertas | Web Push, Notifications API, Web Audio API e Vibration API |
| Persistência local | LocalStorage e IndexedDB |
| Avisos em segundo plano | Cloudflare Workers, D1 (SQLite), VAPID e agendamento periódico |
| Testes automatizados | Node.js, módulos nativos e SQLite em memória |

O relógio usa o fuso horário `America/Fortaleza` e timestamps para manter a contagem correta depois de recarregar a página.

## Executar localmente

Requisitos para o ambiente de desenvolvimento: Node.js 22.13+ (com o módulo `node:sqlite`), Bash e Python 3 para a prévia estática.

```bash
python3 -m http.server 8080 --directory client
```

Abra **http://localhost:8080**. A prévia permite testar a interface, o cálculo, o armazenamento e os recursos locais compatíveis. Os avisos remotos requerem a integração do servidor descrita abaixo.

### Testes e build

```bash
npm test
npm run validate
```

O build gera `dist/server/index.js`, um Worker ESM com os arquivos do frontend incorporados. Os testes cobrem agendamentos, cálculos, criptografia Web Push, cancelamento, deduplicação, falhas de envio simuladas e a recomendação do despertador.

### Implantação dos avisos remotos em ambiente próprio

- Configure um Worker HTTPS com um banco D1 próprio vinculado como `DB`.
- Aplique as migrações SQL de `drizzle/` em ordem.
- Configure `PUSH_VAPID` como segredo do Worker, contendo uma chave privada ECDSA P-256 no formato JWK. Nunca inclua essa chave no repositório.
- Opcionalmente, configure `VAPID_SUBJECT` como o endereço HTTPS de contato do responsável.
- Configure um agendador de um minuto para chamar `GET /api/despertar` do seu próprio Worker.
- Ao publicar em outro domínio, substitua `client/qr.png` por um QR Code do novo endereço e gere novamente o build.
- Antes de expor uma implantação própria, revise os limites de requisições, proteção contra abuso, monitoramento e políticas de armazenamento.

Esta cópia contém apenas o código e os recursos visuais. As credenciais, configurações privadas de hospedagem, históricos e dados do ambiente de produção não estão incluídos.

## Arquitetura

```
client/           Interface, recursos PWA e alertas locais
worker/           API de agendamento e entrega Web Push
drizzle/          Migrações SQL
scripts/          Build e validação do artefato
test.mjs          Testes automatizados
```

Com autorização, os lembretes em segundo plano são agendados no servidor. O navegador cifra marcadores de envio usando as chaves da inscrição Web Push. O histórico e as preferências ficam no dispositivo.

## Limitações e privacidade

- Não há cadastro, login ou informações pessoais solicitadas aos funcionários.
- Avisos remotos usam o endereço de inscrição do navegador e os horários dos avisos, mantidos temporariamente no servidor.
- A entrega depende da conectividade, permissões, navegador e políticas de bateria do sistema operacional. Os testes automatizados simulam o envio, mas não garantem o recebimento em todos os dispositivos físicos.
- O aplicativo recomenda programar o despertador do celular como reforço.
- O aplicativo é uma ferramenta auxiliar. O registro oficial de ponto continua sendo feito no equipamento da empresa.

## Desenvolvimento

Projeto pessoal de desenvolvimento web, implementado e aprimorado com auxílio de inteligência artificial.
