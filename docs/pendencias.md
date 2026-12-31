# Decisões pendentes e débitos técnicos

O que foi deixado para depois de propósito, por quê, e o sinal de que chegou a hora. Ao resolver um item, apague-o daqui. A parte do banco e da API (lista por usuário ou perfis) fica em `docs/pendencias.md` do repositório `ordin-backend-node`.

## Débito: telas e permissões declaradas em vários lugares

**Registrado em:** 2026-12-31

Uma tela com permissão nova exige mexer em:

1. `src/types/user.ts`: o tipo `Permission`
2. `src/App.tsx`: a rota com `<RequirePermission>`
3. `src/components/shared/Sidebar.tsx`: item de menu
4. `src/components/shared/BottomNav.tsx`: item de menu
5. `src/lib/access.ts`: `homePath`, a tela inicial de quem não tem `basic`
6. `src/pages/NoAccess/index.tsx`: o nome da tela no botão "Ir para…"
7. `src/pages/Users/index.tsx`: a lista de permissões exibida

Esquecer um deles não abre acesso indevido (a API barra), mas deixa a tela fora do menu, sem opção na tela de usuários ou inacessível para quem só tem aquela permissão.

**Solução:** uma lista única de telas (rota, nome, ícone, permissão), usada por rotas, menus e tela inicial.

**Fazer:** antes de criar a próxima permissão.

## Débito: a tela Usuários não comporta muitas permissões

**Registrado em:** 2026-12-31

No desktop e no tablet, cada permissão é uma coluna de largura fixa. No celular, cada uma é uma linha dentro de cada usuário, então a lista fica longa.

**Solução:** lista só com as pessoas, abrindo as permissões ao selecionar uma. Se houver perfis, o seletor de perfil entra aqui.

**Fazer:** ao chegar a 5 permissões, ou antes se o tablet ficar apertado.

## Débito: a barra inferior do celular está no limite

**Registrado em:** 2026-12-31

Um usuário master vê 5 itens na `BottomNav`. Em 375 px, um sexto não cabe com texto legível e área de toque confortável.

**Solução:** manter os 4 principais e agrupar o resto em "Mais".

**Fazer:** junto com a próxima tela que entrar no menu.
