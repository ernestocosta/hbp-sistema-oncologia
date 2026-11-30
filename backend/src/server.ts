import { buildApp } from './app';
import { env } from './config/env';
import { logger } from './utils/logger';
import { db } from './db/connection';
import { closeOraclePool, getOraclePool } from './services/oracle-mv.service';

async function start() {
  const app = buildApp();
  const server = app.listen(env.port, async () => {
    logger.info(`Backend Sistema Oncologia ouvindo em :${env.port} [${env.nodeEnv}]`);

    // Quando o provider for SoulMV, pré-aquece o pool Oracle DBAMV.
    // Falha aqui não derruba o backend — apenas avisa no log.
    if (env.auth.provider === 'soulmv') {
      try {
        await getOraclePool();
        logger.info(
          `[ORACLE] Pool pronto — DSN ${env.oracle.host}:${env.oracle.port}/${env.oracle.service}`,
        );
      } catch (err) {
        logger.warn(
          '[ORACLE] Pool indisponível na inicialização (será validado no primeiro login)',
          { msg: (err as Error).message },
        );
      }
    }
  });

  const shutdown = (signal: string) => async () => {
    logger.info(`Recebido ${signal}, encerrando...`);
    server.close(async () => {
      try {
        await closeOraclePool();
      } catch {
        /* ignore */
      }
      try {
        await db.destroy();
      } catch {
        /* ignore */
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 15_000).unref();
  };
  process.on('SIGTERM', shutdown('SIGTERM'));
  process.on('SIGINT', shutdown('SIGINT'));
}

start().catch((err) => {
  logger.error('Falha ao iniciar', { msg: (err as Error).message, stack: (err as Error).stack });
  process.exit(1);
});