# Smoke — roteiro do quickstart §5 (T168)

**Data**: 2026-12-02 | **Branch**: `feature/fase-11-polish` | **API**: perfil `https` (`https://localhost:7154`), Postgres local.

**Como foi executado**: cada passo foi verificado pelo teste E2E correspondente, rodando contra a **API real** (`npm run e2e`). Ninguém fez o roteiro clicando à mão. O passo com o navegador em outro fuso foi rodado com `timezoneId: 'Europe/Lisbon'` (config temporária, não versionada).

| # | Passo | Coberto por (`src/e2e/`) | Resultado |
|---|---|---|---|
| 1 | Prestador: cadastro em 3 etapas → checklist → serviço "Corte" 30 min/R$ 50 → expediente seg–sex com almoço → o checklist some | `provider-setup.e2e.ts` cenário 8; `form-validation.e2e.ts` "cadastro de prestador completo" | ✅ passou |
| 2 | Faixa 11:00–14:00 sobreposta numa segunda → erro na faixa, sem requisição | `provider-setup.e2e.ts` cenário 9 (confere que nenhum `PUT` sai) | ✅ passou |
| 3 | Visitante filtra, abre o prestador, vê horários sem 12:00–13:00 e com o fuso indicado | `catalog.e2e.ts` cenário 1 (prestador em `America/Manaus`) e US1 #2; `provider-setup.e2e.ts` cenário 8 | ✅ passou |
| 4 | Reserva com login: cadastro volta ao resumo; duplo clique → **um** agendamento Pendente | `booking.e2e.ts` cenários 2 e 4 | ✅ passou |
| 5 | Recarregar a data: o horário reservado e os sobrepostos somem | `booking.e2e.ts` cenário 3 | ✅ passou |
| 6 | Prestador confirma na agenda; "Concluir" só após o início | `provider-agenda.e2e.ts` cenário 11 | ✅ passou |
| 7 | Duas abas: cancela numa, confirmar na outra avisa "alterado por outra pessoa" | `provider-agenda.e2e.ts` cenário 12 | ✅ passou |
| 8 | Cliente vê o aviso de antecedência e cancela com motivo → Cancelado pelo cliente | `customer-appointments.e2e.ts` cenário 7 | ✅ passou |
| 9 | Férias cobrindo um agendamento → painel de afetados; disponibilidade vazia sem erro | `provider-setup.e2e.ts` cenário 10; `catalog.e2e.ts` cenário 6 | ✅ passou |
| 10 | Admin desativa prestador (some da busca, própria linha bloqueada) e cancela "em nome do cliente" pela auditoria | `admin.e2e.ts` cenários 15 e 16 | ✅ passou |
| 11 | Sessão: aviso aos 55 min, expiração aos 60 min, volta à página após entrar | `session-and-access.e2e.ts` cenário 13 (`page.clock`) | ✅ passou |
| 12 | Cliente em `/prestador/agenda` → `/sem-permissao` | `session-and-access.e2e.ts` cenário 14 | ✅ passou |
| 13 | 400 real da API (CEP alterado via `page.route`) aparece no campo CEP | `form-validation.e2e.ts` cenário 17 | ✅ passou |

## Fuso diferente de `America/Sao_Paulo`

Com o navegador em `Europe/Lisbon`, rodaram `catalog`, `booking`, `customer-appointments` e `provider-setup`, e os 19 passaram. Os horários continuam no fuso do prestador (`America/Sao_Paulo` ou `America/Manaus`), com a indicação de fuso diferente do navegador.

## Observações

- Suíte completa (`npm run e2e`, fuso padrão): **57 passaram, nenhuma falha**.
- O "US1 #2" do catálogo, intermitente nas PRs #3, #5 e #6, era defeito do teste. Depois do clique no prestador, o teste esperava por um `h1`, que a busca também tem. Assim o `goBack` acontecia antes do `pushState` e voltava para `/`. Agora o teste espera a URL e o título do prestador: 10 de 10 execuções repetidas passaram.
