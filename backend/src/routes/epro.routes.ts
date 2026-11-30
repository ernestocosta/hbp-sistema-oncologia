import { Router } from 'express';
import crypto from 'crypto';
import { env } from '../config/env';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';

/**
 * Login único no BP ePRO (aba "Monitoramento ePRO").
 *
 * Gera um ticket curto (60 s, uso único) assinado com EPRO_SSO_SECRET (HMAC-SHA256) — o mesmo
 * segredo do .env do ePRO — e devolve a URL que o front abre no iframe: <EPRO_URL>/login#sso=<ticket>.
 * O ticket vai no "#" (não chega a logs de proxy). Perfis: admin → ADMIN (coordenação);
 * editor → ENFERMAGEM; visualizador e acesso pendente não entram.
 */
const router = Router();

type PerfilEpro = 'ADMIN' | 'ENFERMAGEM';

function perfilEpro(roles: readonly string[]): PerfilEpro | null {
  if (roles.includes('admin')) return 'ADMIN';
  if (roles.includes('editor')) return 'ENFERMAGEM';
  return null;
}

router.get(
  '/sso',
  authenticate,
  asyncHandler(async (req, res) => {
    if (!env.epro.url || env.epro.ssoSecret.length < 32) {
      res.status(503).json({
        error: 'Integração com o ePRO não configurada (EPRO_URL / EPRO_SSO_SECRET no .env do servidor).',
      });
      return;
    }
    const auth = req.auth!;
    const perfil = auth.pending ? null : perfilEpro((auth.roles ?? []) as string[]);
    if (!perfil) {
      res.status(403).json({ error: 'Seu perfil não tem acesso ao Monitoramento ePRO. Fale com a coordenação.' });
      return;
    }

    const agora = Math.floor(Date.now() / 1000);
    const corpo = Buffer.from(
      JSON.stringify({
        iss: 'oncologia',
        sub: String(auth.sub),
        nome: auth.fullName ?? '',
        email: auth.email ?? '',
        perfil,
        iat: agora,
        exp: agora + 60,
        jti: crypto.randomUUID(),
      }),
    ).toString('base64url');
    const assinatura = crypto.createHmac('sha256', env.epro.ssoSecret).update(corpo).digest('base64url');

    res.set('Cache-Control', 'no-store');
    res.json({ url: `${env.epro.url}/login#sso=${corpo}.${assinatura}`, perfil });
  }),
);

export default router;
