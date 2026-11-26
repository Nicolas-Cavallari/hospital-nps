const csrfHeader = {
  name: 'X-CSRF-Protection',
  in: 'header',
  required: true,
  description: 'Obrigatório nas operações que alteram dados em /auth e /admin. Use o valor 1.',
  schema: { type: 'string', enum: ['1'] },
};

const idParam = {
  name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' },
};
const tokenHeader = {
  name: 'X-Evaluation-Token', in: 'header', required: true,
  description: 'Token entregue ao iniciar a própria avaliação. Não é o token de login.',
  schema: { type: 'string' },
};

const errorResponse = (description) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});

const jsonBody = (schema, required = true) => ({
  required,
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${schema}` } } },
});

function operation(tag, summary, { description, body, bodyRequired, params = [], success = '200', successDescription = 'Operação concluída.', responseSchema, secure = false, csrf = false, multipart = false } = {}) {
  const responses = {
    [success]: {
      description: successDescription,
      ...(responseSchema ? { content: { 'application/json': { schema: { $ref: `#/components/schemas/${responseSchema}` } } } } : {}),
    },
    400: errorResponse('Dados inválidos.'),
    500: errorResponse('Erro interno do servidor.'),
  };
  if (secure) {
    responses[401] = errorResponse('Sessão ausente ou inválida. Faça login pelo endpoint /auth/login.');
    responses[403] = errorResponse('Perfil sem permissão ou senha temporária pendente.');
  }
  const result = {
    tags: [tag], summary,
    ...(description ? { description } : {}),
    ...(secure ? { security: [{ sessionCookie: [] }] } : {}),
    ...(params.length || csrf ? { parameters: [...params, ...(csrf ? [csrfHeader] : [])] } : {}),
    ...(body ? { requestBody: multipart ? {
      required: true,
      content: { 'multipart/form-data': { schema: { $ref: `#/components/schemas/${body}` } } },
    } : jsonBody(body, bodyRequired !== false) } : {}),
    responses,
  };
  return result;
}

const uuidPath = (name) => ({ name, in: 'path', required: true, schema: { type: 'string', format: 'uuid' } });
const slugPath = { name: 'slug', in: 'path', required: true, schema: { type: 'string', example: 'enfermagem' } };
const questionPath = uuidPath('questionId');
const tokenOnly = [idParam, tokenHeader];
const idAndToken = (name) => [uuidPath(name), tokenHeader];
const admin = (tag, summary, options = {}) => operation(tag, summary, { ...options, secure: true });
const adminChange = (tag, summary, options = {}) => operation(tag, summary, { ...options, secure: true, csrf: true });

const paths = {
  '/health': {
    get: operation('Sistema', 'Verificar API', { responseSchema: 'Health' }),
  },
  '/health/db': {
    get: operation('Sistema', 'Verificar conexão com o banco', { responseSchema: 'DatabaseHealth' }),
  },
  '/auth/login': {
    post: operation('Autenticação', 'Entrar', {
      description: 'Na resposta, a API define o cookie HttpOnly hnps_session. Como esta documentação é servida pela mesma origem, o navegador enviará esse cookie nas chamadas seguintes.',
      body: 'LoginInput', success: '200', successDescription: 'Login aceito; sessão criada em cookie HttpOnly.', responseSchema: 'UserEnvelope', csrf: true,
    }),
  },
  '/auth/logout': {
    post: operation('Autenticação', 'Sair', { success: '204', successDescription: 'Cookie de sessão removido.', csrf: true }),
  },
  '/auth/me': {
    get: operation('Autenticação', 'Consultar usuário da sessão', { secure: true, responseSchema: 'UserEnvelope' }),
  },
  '/auth/change-password': {
    post: operation('Autenticação', 'Alterar senha', { secure: true, csrf: true, body: 'ChangePasswordInput', responseSchema: 'UserEnvelope' }),
  },
  '/public/surveys/{slug}': {
    get: operation('Pesquisa pública', 'Carregar pesquisa do setor', { params: [slugPath], responseSchema: 'Survey' }),
  },
  '/public/surveys/{slug}/evaluations': {
    post: operation('Pesquisa pública', 'Iniciar avaliação', { params: [slugPath], body: 'VisitInput', success: '201', successDescription: 'Avaliação iniciada. Guarde o accessToken para as próximas chamadas.', responseSchema: 'EvaluationCreated' }),
  },
  '/public/evaluations/{id}/visit': {
    put: operation('Pesquisa pública', 'Atualizar data, hora ou turno', { params: tokenOnly, body: 'VisitInput', responseSchema: 'EvaluationEnvelope' }),
  },
  '/public/evaluations/{id}/answers/{questionId}': {
    put: operation('Pesquisa pública', 'Salvar resposta', { params: [idParam, questionPath, tokenHeader], body: 'AnswerInput', responseSchema: 'AnswerEnvelope' }),
  },
  '/public/evaluations/{id}/finish': {
    post: operation('Pesquisa pública', 'Finalizar avaliação', { params: idAndToken('id'), body: 'FinishInput', bodyRequired: false, responseSchema: 'FinishResult' }),
  },
  '/admin/dashboard': {
    get: admin('Dashboards', 'Consultar indicadores', { description: 'O gestor recebe somente os dados do setor vinculado à sua conta. Filtros opcionais: mês no formato AAAA-MM, setor, turno e equipe.', params: [
      { name: 'month', in: 'query', schema: { type: 'string', pattern: '^\\d{4}-\\d{2}$' } },
      { name: 'sectorId', in: 'query', schema: { type: 'string', format: 'uuid' } },
      { name: 'shiftId', in: 'query', schema: { type: 'string', format: 'uuid' } },
      { name: 'teamId', in: 'query', schema: { type: 'string', format: 'uuid' } },
    ], responseSchema: 'Dashboard' }),
  },
  '/admin/shifts': {
    get: admin('Cadastros', 'Listar turnos', { responseSchema: 'ShiftsEnvelope' }),
    post: adminChange('Cadastros', 'Criar turno', { body: 'ShiftInput', success: '201', responseSchema: 'ShiftEnvelope' }),
  },
  '/admin/shifts/{id}': {
    patch: adminChange('Cadastros', 'Atualizar turno', { params: [idParam], body: 'ShiftUpdateInput', responseSchema: 'ShiftEnvelope' }),
  },
  '/admin/teams': {
    get: admin('Cadastros', 'Listar equipes', { responseSchema: 'TeamsEnvelope' }),
    post: adminChange('Cadastros', 'Criar equipe', { body: 'TeamInput', success: '201', responseSchema: 'TeamEnvelope' }),
  },
  '/admin/teams/{id}': {
    patch: adminChange('Cadastros', 'Atualizar equipe', { params: [idParam], body: 'TeamUpdateInput', responseSchema: 'TeamEnvelope' }),
  },
  '/admin/schedule-imports': {
    get: admin('Escalas', 'Listar histórico de importações', { params: [
      { name: 'sectorId', in: 'query', schema: { type: 'string', format: 'uuid' } },
      { name: 'referenceMonth', in: 'query', schema: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' } },
    ], responseSchema: 'ScheduleImportsEnvelope' }),
    post: adminChange('Escalas', 'Importar escala mensal', { description: 'Envie .xlsx com até 1.500 linhas e 5 MB, usando as colunas Data, Turno e Equipe.', body: 'ScheduleImportInput', multipart: true, success: '201', responseSchema: 'ScheduleImportResult' }),
  },
  '/admin/schedule-imports/template': {
    get: admin('Escalas', 'Baixar modelo de planilha', { successDescription: 'Arquivo .xlsx para preencher e importar.' }),
  },
  '/admin/questions': {
    get: admin('Perguntas', 'Listar perguntas', { responseSchema: 'QuestionsEnvelope' }),
    post: adminChange('Perguntas', 'Criar pergunta', { body: 'QuestionCreateInput', success: '201', responseSchema: 'QuestionEnvelope' }),
  },
  '/admin/questions/{id}': {
    patch: adminChange('Perguntas', 'Atualizar pergunta', { params: [idParam], body: 'QuestionUpdateInput', responseSchema: 'QuestionEnvelope' }),
  },
  '/admin/users': {
    get: admin('Usuários', 'Listar usuários', { description: 'Somente Super Admin.', responseSchema: 'UsersEnvelope' }),
    post: adminChange('Usuários', 'Criar usuário', { description: 'Somente Super Admin. A senha temporária é retornada uma única vez.', body: 'CreateUserInput', success: '201', responseSchema: 'TemporaryPasswordResult' }),
  },
  '/admin/users/{id}': {
    get: admin('Usuários', 'Consultar usuário', { params: [idParam], responseSchema: 'UserEnvelope' }),
    patch: adminChange('Usuários', 'Atualizar usuário', { params: [idParam], body: 'UpdateUserInput', responseSchema: 'UserEnvelope' }),
  },
  '/admin/users/{id}/reset-password': {
    post: adminChange('Usuários', 'Redefinir senha', { params: [idParam], successDescription: 'Senha temporária criada; aparece somente nesta resposta.', responseSchema: 'TemporaryPasswordResult' }),
  },
  '/admin/sectors': {
    get: admin('Setores', 'Listar setores autorizados', { responseSchema: 'SectorsEnvelope' }),
    post: adminChange('Setores', 'Criar setor', { description: 'Somente Super Admin.', body: 'CreateSectorInput', success: '201', responseSchema: 'SectorEnvelope' }),
  },
  '/admin/sectors/{id}': {
    get: admin('Setores', 'Consultar setor autorizado', { params: [idParam], responseSchema: 'SectorEnvelope' }),
    patch: adminChange('Setores', 'Atualizar setor', { description: 'Somente Super Admin.', params: [idParam], body: 'UpdateSectorInput', responseSchema: 'SectorEnvelope' }),
  },
  '/admin/settings': {
    get: admin('Configurações', 'Consultar configurações', { responseSchema: 'SettingsEnvelope' }),
  },
  '/admin/settings/privacy-policy-url': {
    put: adminChange('Configurações', 'Atualizar link do texto legal', { body: 'PrivacyUrlInput', responseSchema: 'SettingsEnvelope' }),
  },
  '/admin/ouvidoria': {
    get: admin('Ouvidoria', 'Listar manifestações', { description: 'Super Admin ou Ouvidoria.', params: [{ name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } }], responseSchema: 'CasesEnvelope' }),
  },
  '/admin/ouvidoria/{id}': {
    get: admin('Ouvidoria', 'Consultar manifestação', { description: 'Super Admin ou Ouvidoria.', params: [idParam], responseSchema: 'CaseEnvelope' }),
  },
  '/admin/ouvidoria/{id}/attempts': {
    post: adminChange('Ouvidoria', 'Registrar tentativa de contato', { description: 'Somente Ouvidoria.', params: [idParam], body: 'AttemptInput', success: '201', responseSchema: 'CaseEnvelope' }),
  },
  '/admin/ouvidoria/{id}/actions': {
    post: adminChange('Ouvidoria', 'Registrar providência', { description: 'Somente Ouvidoria.', params: [idParam], body: 'ActionInput', success: '201', responseSchema: 'CaseEnvelope' }),
  },
  '/admin/ouvidoria/{id}/close': {
    post: adminChange('Ouvidoria', 'Encerrar manifestação', { description: 'Somente Ouvidoria. O corpo JSON é vazio: {}.', params: [idParam], body: 'EmptyInput', responseSchema: 'CaseEnvelope' }),
  },
  '/tv-wall': {
    get: operation('TV Wall', 'Consultar indicadores agregados', { description: 'Somente perfil TV Wall; não retorna avaliações individuais.', secure: true, responseSchema: 'GenericObject' }),
  },
};

export default {
  openapi: '3.0.3',
  info: {
    title: 'Hospital NPS API',
    version: '1.0.0',
    description: [
      'Documentação interativa da API do sistema hospitalar.',
      '',
      '**Teste de sessão:** execute `POST /auth/login` primeiro. O login define o cookie HttpOnly `hnps_session`; como o Swagger está na mesma origem da API, o navegador o enviará nas chamadas seguintes. Não copie nem compartilhe o cookie.',
      '',
      '**CSRF:** chamadas que alteram dados em `/auth` e `/admin` exigem `X-CSRF-Protection: 1`. Preencha esse cabeçalho no Swagger quando aparecer nos parâmetros da operação.',
      '',
      '**Dados de teste:** operações da pesquisa e da administração podem gravar dados. Use uma base de desenvolvimento ou teste, nunca uma base com dados reais de pacientes.',
    ].join('\n'),
  },
  servers: [{ url: '/api', description: 'API no mesmo host da documentação' }],
  tags: [
    { name: 'Sistema' }, { name: 'Autenticação' }, { name: 'Pesquisa pública' },
    { name: 'Dashboards' }, { name: 'Cadastros' }, { name: 'Escalas' },
    { name: 'Perguntas' }, { name: 'Usuários' }, { name: 'Setores' },
    { name: 'Configurações' }, { name: 'Ouvidoria' }, { name: 'TV Wall' },
  ],
  paths,
  components: {
    securitySchemes: {
      sessionCookie: { type: 'apiKey', in: 'cookie', name: 'hnps_session', description: 'Cookie HttpOnly criado por POST /auth/login. A UI usa o cookie do navegador; não é necessário copiá-lo.' },
    },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'string' }, code: { type: 'string' }, details: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } } } },
      GenericObject: { type: 'object', additionalProperties: true },
      Health: { type: 'object', properties: { status: { type: 'string', example: 'ok' } } },
      DatabaseHealth: { type: 'object', properties: { status: { type: 'string' }, database: { type: 'string' } } },
      LoginInput: { type: 'object', required: ['username', 'password'], properties: { username: { type: 'string', example: 'admin' }, password: { type: 'string', format: 'password' }, remember: { type: 'boolean', default: false } } },
      ChangePasswordInput: { type: 'object', required: ['newPassword'], properties: { currentPassword: { type: 'string', format: 'password' }, newPassword: { type: 'string', format: 'password', description: 'Deve atender às regras de senha exibidas pela aplicação.' } } },
      VisitInput: { type: 'object', required: ['visitDate'], properties: { visitDate: { type: 'string', format: 'date', example: '2026-11-25' }, visitTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '14:30' }, shiftId: { type: 'string', format: 'uuid', description: 'Informe visitTime ou shiftId.' } } },
      AnswerInput: { oneOf: [{ type: 'object', required: ['value'], properties: { value: { type: 'integer', minimum: 0, maximum: 10 } } }, { type: 'object', required: ['skipped'], properties: { skipped: { type: 'boolean', enum: [true] } } }] },
      Feedback: { type: 'object', required: ['message', 'contactRequested'], properties: { type: { type: 'string', enum: ['elogio', 'reclamacao', 'sugestao', 'outro'] }, message: { type: 'string', maxLength: 1000 }, contactRequested: { type: 'boolean' }, phone: { type: 'string', pattern: '^[1-9]{2}9\\d{8}$', description: 'Obrigatório quando contactRequested=true.' }, consent: { type: 'boolean', description: 'Deve ser true quando contactRequested=true.' } } },
      FinishInput: { type: 'object', properties: { feedback: { $ref: '#/components/schemas/Feedback' } } },
      EvaluationCreated: { type: 'object', properties: { evaluation: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, shiftId: { type: 'string', format: 'uuid', nullable: true } } }, accessToken: { type: 'string', description: 'Envie nas próximas chamadas no cabeçalho X-Evaluation-Token.' } } },
      EvaluationEnvelope: { type: 'object', properties: { evaluation: { type: 'object', additionalProperties: true } } },
      AnswerEnvelope: { type: 'object', properties: { answer: { type: 'object', properties: { questionId: { type: 'string', format: 'uuid' }, value: { type: 'integer', nullable: true }, skipped: { type: 'boolean' } } } } },
      FinishResult: { type: 'object', properties: { completed: { type: 'boolean' }, feedbackSent: { type: 'boolean' } } },
      Survey: { type: 'object', properties: { sector: { type: 'object', properties: { name: { type: 'string' }, slug: { type: 'string' } } }, shifts: { type: 'array', items: { $ref: '#/components/schemas/Shift' } }, questions: { type: 'array', items: { $ref: '#/components/schemas/Question' } }, nps: { $ref: '#/components/schemas/Question' }, privacyPolicyUrl: { type: 'string', nullable: true } } },
      LoginUser: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, username: { type: 'string' }, fullName: { type: 'string' }, role: { type: 'string', enum: ['super_admin', 'gestor', 'ouvidoria', 'tv_wall'] }, sectorId: { type: 'string', format: 'uuid', nullable: true }, mustChangePassword: { type: 'boolean' } } },
      UserEnvelope: { type: 'object', properties: { user: { $ref: '#/components/schemas/LoginUser' } } },
      User: { allOf: [{ $ref: '#/components/schemas/LoginUser' }, { type: 'object', properties: { isActive: { type: 'boolean' } } }] },
      UsersEnvelope: { type: 'object', properties: { users: { type: 'array', items: { $ref: '#/components/schemas/User' } } } },
      TemporaryPasswordResult: { type: 'object', properties: { user: { $ref: '#/components/schemas/User' }, temporaryPassword: { type: 'string' } } },
      CreateUserInput: { type: 'object', required: ['username', 'fullName', 'role'], properties: { username: { type: 'string', minLength: 3, maxLength: 50 }, fullName: { type: 'string', minLength: 1, maxLength: 150 }, role: { type: 'string', enum: ['super_admin', 'gestor', 'ouvidoria', 'tv_wall'] }, sectorId: { type: 'string', format: 'uuid', description: 'Obrigatório apenas para gestor.' } } },
      UpdateUserInput: { type: 'object', properties: { fullName: { type: 'string', minLength: 1, maxLength: 150 }, sectorId: { type: 'string', format: 'uuid' }, isActive: { type: 'boolean' } } },
      Sector: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, slug: { type: 'string' }, isActive: { type: 'boolean' } } },
      SectorsEnvelope: { type: 'object', properties: { sectors: { type: 'array', items: { $ref: '#/components/schemas/Sector' } } } },
      SectorEnvelope: { type: 'object', properties: { sector: { $ref: '#/components/schemas/Sector' } } },
      CreateSectorInput: { type: 'object', required: ['name', 'slug'], properties: { name: { type: 'string', minLength: 1, maxLength: 100 }, slug: { type: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$' } } },
      UpdateSectorInput: { type: 'object', required: ['name', 'isActive'], properties: { name: { type: 'string', minLength: 1, maxLength: 100 }, isActive: { type: 'boolean' } } },
      Shift: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, startTime: { type: 'string', example: '07:00' }, endTime: { type: 'string', example: '13:00' }, isActive: { type: 'boolean' } } },
      ShiftInput: { type: 'object', required: ['name', 'startTime', 'endTime'], properties: { name: { type: 'string', maxLength: 50 }, startTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }, endTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' } } },
      ShiftUpdateInput: { allOf: [{ $ref: '#/components/schemas/ShiftInput' }, { type: 'object', required: ['isActive'], properties: { isActive: { type: 'boolean' } } }] },
      ShiftEnvelope: { type: 'object', properties: { shift: { $ref: '#/components/schemas/Shift' } } },
      ShiftsEnvelope: { type: 'object', properties: { shifts: { type: 'array', items: { $ref: '#/components/schemas/Shift' } } } },
      Team: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, sectorId: { type: 'string', format: 'uuid' }, shiftId: { type: 'string', format: 'uuid' }, sectorName: { type: 'string' }, shiftName: { type: 'string' }, isActive: { type: 'boolean' } } },
      TeamInput: { type: 'object', required: ['sectorId', 'shiftId', 'name'], properties: { sectorId: { type: 'string', format: 'uuid' }, shiftId: { type: 'string', format: 'uuid' }, name: { type: 'string', maxLength: 100 } } },
      TeamUpdateInput: { type: 'object', required: ['name', 'isActive'], properties: { name: { type: 'string', maxLength: 100 }, isActive: { type: 'boolean' } } },
      TeamEnvelope: { type: 'object', properties: { team: { $ref: '#/components/schemas/Team' } } },
      TeamsEnvelope: { type: 'object', properties: { teams: { type: 'array', items: { $ref: '#/components/schemas/Team' } } } },
      Option: { type: 'object', properties: { value: { type: 'integer', minimum: 0, maximum: 10 }, label: { type: 'string', nullable: true } } },
      Question: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, text: { type: 'string' }, sectorId: { type: 'string', format: 'uuid', nullable: true }, isNps: { type: 'boolean' }, description: { type: 'string', nullable: true }, isRequired: { type: 'boolean' }, isActive: { type: 'boolean' }, position: { type: 'integer' }, options: { type: 'array', items: { $ref: '#/components/schemas/Option' } } } },
      QuestionInputFields: { type: 'object', required: ['text', 'isRequired', 'options'], properties: { text: { type: 'string', minLength: 1, maxLength: 300 }, description: { type: 'string', nullable: true }, isRequired: { type: 'boolean' }, position: { type: 'integer', minimum: 0, default: 1 }, options: { type: 'array', items: { $ref: '#/components/schemas/Option' } } } },
      QuestionCreateInput: { allOf: [{ $ref: '#/components/schemas/QuestionInputFields' }, { type: 'object', properties: { isNps: { type: 'boolean', default: false }, sectorId: { type: 'string', format: 'uuid', description: 'Obrigatório para perguntas que não são NPS.' } } }] },
      QuestionUpdateInput: { allOf: [{ $ref: '#/components/schemas/QuestionInputFields' }, { type: 'object', required: ['isNps', 'isActive'], properties: { isNps: { type: 'boolean' }, isActive: { type: 'boolean' } } }] },
      QuestionEnvelope: { type: 'object', properties: { question: { $ref: '#/components/schemas/Question' } } },
      QuestionsEnvelope: { type: 'object', properties: { questions: { type: 'array', items: { $ref: '#/components/schemas/Question' } } } },
      ScheduleImportInput: { type: 'object', required: ['sectorId', 'referenceMonth', 'file'], properties: { sectorId: { type: 'string', format: 'uuid' }, referenceMonth: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' }, file: { type: 'string', format: 'binary' } } },
      ScheduleImportResult: { type: 'object', properties: { imported: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, recordCount: { type: 'integer' } } } } },
      ScheduleImportsEnvelope: { type: 'object', properties: { imports: { type: 'array', items: { type: 'object', additionalProperties: true } } } },
      PrivacyUrlInput: { type: 'object', required: ['url'], properties: { url: { type: 'string', format: 'uri', nullable: true } } },
      SettingsEnvelope: { type: 'object', properties: { settings: { type: 'object', additionalProperties: true } } },
      Dashboard: { type: 'object', properties: { refreshedAt: { type: 'string', format: 'date-time' }, rows: { type: 'array', items: { type: 'object', additionalProperties: true } }, trendRows: { type: 'array', items: { type: 'object', additionalProperties: true } }, scopeSectorId: { type: 'string', format: 'uuid', nullable: true }, availableMonths: { type: 'array', items: { type: 'string' } }, sectors: { type: 'array', items: { type: 'object' } }, shifts: { type: 'array', items: { type: 'object' } }, teams: { type: 'array', items: { type: 'object' } } } },
      AttemptInput: { type: 'object', required: ['outcome'], properties: { outcome: { type: 'string', enum: ['no_answer', 'answered'] }, wantsToContinue: { type: 'boolean', description: 'Obrigatório quando outcome=answered.' }, notes: { type: 'string', maxLength: 2000 } } },
      ActionInput: { type: 'object', required: ['description'], properties: { description: { type: 'string', minLength: 1, maxLength: 2000 } } },
      EmptyInput: { type: 'object', additionalProperties: false },
      CasesEnvelope: { type: 'object', properties: { cases: { type: 'array', items: { type: 'object', additionalProperties: true } }, page: { type: 'integer' } } },
      CaseEnvelope: { type: 'object', properties: { case: { type: 'object', additionalProperties: true } } },
    },
  },
};
