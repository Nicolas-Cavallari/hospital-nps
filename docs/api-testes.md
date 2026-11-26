# Testar a API pelo Swagger

## Abrir a documentação

Com o backend iniciado, acesse:

```text
http://localhost:3001/api/docs
```

O arquivo OpenAPI em JSON fica em `http://localhost:3001/api/docs/openapi.json`. Em `development`, o Swagger fica disponível por padrão. Em produção, fica desligado; para uma demonstração hospedada, defina `SWAGGER_ENABLED=true` no ambiente do backend e reinicie o serviço.

## Testar rotas autenticadas

1. Abra `POST /auth/login`, informe seu usuário e senha de teste e execute a chamada.
2. O backend cria o cookie de sessão `hnps_session` como HttpOnly. Como o Swagger e a API estão no mesmo host, o navegador guarda e envia o cookie automaticamente nas próximas chamadas. Não tente copiar o cookie nem o token.
3. Para operações `POST`, `PUT` ou `PATCH` em `/auth` e `/admin`, informe o cabeçalho `X-CSRF-Protection` com o valor `1` quando ele aparecer na operação.
4. Execute as rotas permitidas ao perfil da conta. A documentação mostra os endpoints, mas o backend continua aplicando permissões por perfil e setor.
5. Para sair, execute `POST /auth/logout`.

## Testar pesquisa pública

1. Execute `GET /public/surveys/{slug}` usando o slug de um setor ativo.
2. Execute `POST /public/surveys/{slug}/evaluations` com data válida e `visitTime` ou `shiftId`.
3. Guarde o campo `accessToken` retornado somente durante o teste. Nas operações seguintes da mesma avaliação, informe esse valor em `X-Evaluation-Token`.
4. Salve respostas e finalize a avaliação. O token permite acessar somente essa avaliação; não o publique nem compartilhe.

## Use uma base isolada

Algumas chamadas alteram o banco: criar/encerrar sessão, cadastrar dados, importar escalas, responder ou finalizar avaliações e registrar atendimentos. Teste em uma base de desenvolvimento/teste com dados fictícios. Evite usar a base de produção ou dados reais de pacientes.

