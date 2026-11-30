import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import authRoutes from './routes/auth.routes';
import usersRoutes from './routes/users.routes';
import catalogsRoutes from './routes/catalogs.routes';
import patientsRoutes from './routes/patients.routes';
import treatmentsRoutes from './routes/treatments.routes';
import dashboardRoutes from './routes/dashboard.routes';
import agendaRoutes from './routes/agenda.routes';
import reportsRoutes from './routes/reports.routes';
import auditRoutes from './routes/audit.routes';
import accessRequestsRoutes from './routes/access-requests.routes';
import extravasamentoRoutes from './routes/extravasamento.routes';
import reacaoInfusionalRoutes from './routes/reacao-infusional.routes';
import extCatalogsRoutes from './routes/ext-catalogs.routes';
import derramamentoRoutes from './routes/derramamento.routes';
import monitoramentoPacienteRoutes from './routes/monitoramento-paciente.routes';
import monitoramentoOralRoutes from './routes/monitoramento-oral.routes';
import confirmacaoOncologicaRoutes from './routes/confirmacao-oncologica.routes';
import outrasEspecialidadesRoutes from './routes/outras-especialidades.routes';
import pesquisaClinicaRoutes from './routes/pesquisa-clinica.routes';
import eproRoutes from './routes/epro.routes';
import { db } from './db/connection';

export function buildApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas tentativas. Tente novamente em alguns minutos.' },
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      await db.raw('SELECT 1');
      res.json({ status: 'ok', db: 'up', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'degraded', db: 'down' });
    }
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/catalogs', catalogsRoutes);
  app.use('/api/patients', patientsRoutes);
  app.use('/api/treatments', treatmentsRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/agenda', agendaRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/audit', auditRoutes);
  app.use('/api/access-requests', accessRequestsRoutes);
  app.use('/api/extravasamentos', extravasamentoRoutes);
  app.use('/api/reacoes-infusionais', reacaoInfusionalRoutes);
  app.use('/api/ext-catalogs', extCatalogsRoutes);
  app.use('/api/derramamentos', derramamentoRoutes);
  app.use('/api/monitoramento-paciente', monitoramentoPacienteRoutes);
  app.use('/api/monitoramento-oral', monitoramentoOralRoutes);
  app.use('/api/confirmacao-oncologica', confirmacaoOncologicaRoutes);
  app.use('/api/outras-especialidades', outrasEspecialidadesRoutes);
  app.use('/api/pesquisa-clinica', pesquisaClinicaRoutes);
  app.use('/api/epro', eproRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
