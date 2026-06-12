# SGG V4 - Sistema de Gestão de Gado Bovino

Sistema Web/PWA para gestão de fazenda bovinas usando HTML, CSS, JavaScript e Firebase.

## Recursos iniciais

- Login com Firebase Authentication
- Recuperação de senha
- Dashboard
- Gestão de fazenda
- Cadastro de animais
- Árvore genealógica básica por pai/mãe
- Agendamento de vacinas
- Estoque
- Financeiro
- Funcionários e permissões
- Exportação CSV
- Impressão/PDF pelo navegador
- PWA instalável
- Atualização automática via service worker

## Estrutura do Firebase esperada

Coleções principais:

```txt
users
fazenda
fazenda/{fazendaId}/animais
fazenda/{fazendaId}/funcionarios
fazenda/{fazendaId}/vacinas
fazenda/{fazendaId}/tratamentos
fazenda/{fazendaId}/procedimentos
fazenda/{fazendaId}/estoque
fazenda/{fazendaId}/financeiro
fazenda/{fazendaId}/relatorios
fazenda/{fazendaId}/notificacoes
```

## Atenção

A coleção principal da fazenda está configurada como `fazenda`, no singular.

No documento do usuário:

```txt
ativo: boolean true
fazenda: array ["ID_DA_FAZENDA"]
fazendaAtualId: "ID_DA_FAZENDA"
role: "admin"
```

Não use `"true"` como texto. Use o booleano `true`.

## Como rodar localmente

Abra com uma extensão tipo Live Server ou hospede no GitHub Pages.

Evite abrir apenas clicando no `index.html`, porque módulos JavaScript precisam de servidor local.
