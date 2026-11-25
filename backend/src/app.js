import cookieParser from 'cookie-parser';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import routes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Rotas da API
  app.use('/api', routes);

  // Impede que rotas inexistentes da API retornem o frontend
  app.use('/api', notFoundHandler);

  // Disponibiliza o frontend em produção
  if (process.env.NODE_ENV === 'production') {
    const frontendPath = path.resolve(
      __dirname,
      '../../frontend/dist'
    );

    app.use(express.static(frontendPath));

    app.get('/{*splat}', (req, res) => {
      res.sendFile(path.join(frontendPath, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
