# Sistema de Acompanhamento Oncológico

Sistema web da Oncologia para acompanhar o paciente do cadastro ao fim do tratamento: protocolos, ciclos, agenda terapêutica, eventos adversos e indicadores, integrado ao prontuário eletrônico (Soul MV).

> Sistema em produção no Hospital Beneficente Portuguesa do Pará (HBP). Código publicado como portfólio, com autorização da instituição. Dados de pacientes, credenciais e endereços internos foram removidos; os valores de configuração são exemplos.

## O problema

O acompanhamento dos pacientes oncológicos ficava espalhado em planilhas e anotações: quem está em tratamento, em que ciclo, quais eventos adversos aconteceram, quem é paciente de pesquisa clínica. Consolidar isso para a coordenação era manual e sujeito a erro, e não havia trilha de quem alterou cada informação.

## O que o sistema faz

- **Pacientes e tratamentos.** A enfermagem digita o número do atendimento e o sistema puxa paciente e prontuário do Soul MV. Protocolo, ciclos e situação do tratamento ficam registrados no sistema.
- **Agenda terapêutica** das sessões.
- **Eventos adversos:** reação infusional, extravasamento e derramamento de quimioterápico, cada um com seu formulário e histórico.
- **Monitoramento** do paciente e da quimioterapia oral.
- **Outras especialidades e Pesquisa clínica:** abas separadas para pacientes não oncológicos atendidos pela equipe e para participantes de estudos clínicos.
- **ePRO embutido:** o módulo de monitoramento remoto de reações adversas ([bp-epro-oncologia](https://github.com/ernestocosta/bp-epro-oncologia)) abre dentro do menu, com o mesmo login.
- **Dashboard** com contagem de pacientes por situação e filtro por período.
- **Relatórios** com exportação para PDF e Excel.
- **Auditoria** de todas as alterações.

## Perfis de acesso

O primeiro login entra **sem perfil**: o usuário aparece em Solicitações de acesso e um administrador atribui o papel em Usuários e permissões. Assim ninguém acessa dado clínico só por ter credencial no MV.

## Arquitetura

```mermaid
flowchart LR
    U[Navegador] --> F[Nginx<br/>frontend React]
    F -- /api --> B[API Node/Express]
    B --> P[(PostgreSQL<br/>pacientes, tratamentos, eventos, auditoria)]
    B -- leitura --> O[(Oracle Soul MV)]
    E[ePRO] -. login único .-> B
```

## Stack

| Camada | Tecnologia |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, jsPDF, SheetJS |
| Backend | Node.js 20, Express, TypeScript, Knex, Zod |
| Banco | PostgreSQL 16 |
| Integração | Oracle (Soul MV) via `oracledb` |
| Autenticação | JWT com refresh token; login local ou pelo MV |
| Infra | Docker Compose, CI/CD no GitLab |

## Decisões técnicas

- **Autenticação plugável.** A autenticação fica isolada em um serviço com dois adaptadores, trocados pela variável `AUTH_PROVIDER`: `local` (bcrypt no PostgreSQL, para homologação) e `soulmv` (valida no MV). Trocar de modo não exige rebuild.
- **Usuário do MV espelhado localmente.** No login pelo MV o usuário é espelhado na tabela `users`, preservando chaves estrangeiras, auditoria e perfis mesmo com a credencial vindo de fora.
- **Contagens corretas no dashboard.** A deduplicação usa `ROW_NUMBER()` em CTE, para que pacientes com mais de um registro no período (inclusive óbito) sejam contados uma vez só.
- **Escopo por aba.** Outras especialidades e Pesquisa clínica têm regras próprias de cadastro; mudanças em uma aba não afetam a lista principal de pacientes oncológicos.

## Como rodar

Pré-requisitos: Docker e Docker Compose.

```bash
cp .env.example .env          # troque todas as senhas; comece com AUTH_PROVIDER=local
docker compose up -d --build
docker compose ps             # aguarde os três serviços ficarem healthy
```

- Frontend: http://localhost:87
- API: http://localhost:8000

O admin inicial é criado a partir de `ADMIN_EMAIL` e `ADMIN_PASSWORD`.

## Variáveis de ambiente principais

| Variável | Descrição |
| --- | --- |
| `AUTH_PROVIDER` | `local` ou `soulmv` |
| `POSTGRES_*` | Banco do sistema |
| `ORACLE_MV_HOST`, `ORACLE_MV_PORT`, `ORACLE_MV_SERVICE`, `ORACLE_MV_USER`, `ORACLE_MV_PASSWORD` | Conexão de leitura com o MV |
| `JWT_SECRET`, `REFRESH_SECRET` e expirações | Sessão |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Admin inicial |
| `CORS_ORIGIN`, `VITE_API_URL` | Origem do frontend e URL da API |

## Estrutura

```
backend/
  src/
    routes/       pacientes, tratamentos, agenda, eventos adversos, ePRO, relatórios, usuários
    services/     autenticação (local e Soul MV), auditoria
    db/           migrations e seeds (papéis, admin, catálogos)
frontend/
  src/pages/      uma página por módulo
```

## Autor

**Ernesto Brito Costa** — Desenvolvedor Full Stack no HBP
[LinkedIn](https://www.linkedin.com/in/ernestobritocosta) · [Portfólio](https://ernestocosta.com)
