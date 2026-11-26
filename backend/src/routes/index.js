import { Router } from 'express';
import adminRoutes from './admin.routes.js';
import authRoutes from './auth.routes.js';
import healthRoutes from './health.routes.js';
import publicRoutes from './public.routes.js';
import * as tvwall from '../controllers/tvwall.controller.js';
import { authenticate, requirePasswordChanged } from '../middlewares/authenticate.js';
import { requirePermission } from '../middlewares/authorize.js';
import swaggerUi from 'swagger-ui-express';
import openapi from '../openapi.js';
import { env } from '../config/env.js';

const router = Router();

// Swagger disponível por padrão no desenvolvimento; produção exige habilitação explícita.
if (!env.isProduction || env.swaggerEnabled) {
  router.get('/docs/openapi.json', (_req, res) => res.json(openapi));
  router.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi, {
    swaggerOptions: {
      tryItOutEnabled: true,
      persistAuthorization: true,
      requestInterceptor: (request) => {
        request.credentials = 'same-origin';
        return request;
      },
    },
  }));
}

// Verificação de funcionamento (sem dados sensíveis).
router.use('/health', healthRoutes);

// Login, sessão e troca de senha.
router.use('/auth', authRoutes);

// Área privada: autenticação + autorização verificadas no backend em toda operação.
router.use('/admin', adminRoutes);
router.get('/tv-wall', authenticate, requirePasswordChanged, requirePermission('tvwall:read'), tvwall.get);

// Pesquisa pública (sem login): só as operações necessárias para responder.
router.use('/public', publicRoutes);

export default router;
