import type { Request, Response, NextFunction } from 'express';
import { readFileSync } from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import type { SlidingWindowRateLimiter } from './securityHelpers';

export interface AuthenticatedRequest extends Request {
  authUid?: string;
  authSignInProvider?: string;
}

let cachedAuth: Auth | null = null;

function getFirebaseAdminAuth(): Auth {
  if (cachedAuth) return cachedAuth;

  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = readFileSync(configPath, 'utf-8');
  const config = JSON.parse(raw) as { projectId?: string };
  const projectId = config.projectId?.trim();

  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId manquant dans firebase-applet-config.json');
  }

  // Only projectId is needed to verify ID token signatures (no IAM required).
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentification requise pour accéder à cette ressource.',
      code: 'FIREBASE_AUTH_REQUIRED',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      error: 'Jeton d’authentification manquant.',
      code: 'FIREBASE_AUTH_REQUIRED',
    });
    return;
  }

  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    req.authUid = decoded.uid;
    req.authSignInProvider = decoded.firebase?.sign_in_provider;
    next();
  } catch {
    res.status(401).json({
      error: 'Session expirée ou invalide. Reconnectez-vous.',
      code: 'FIREBASE_AUTH_REQUIRED',
    });
  }
}

export function createRateLimitMiddleware(
  limiter: SlidingWindowRateLimiter,
  message = 'Trop de requêtes. Réessayez dans quelques instants.'
) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const key = req.authUid ? `uid:${req.authUid}` : `ip:${req.ip || 'unknown'}`;
    const result = limiter.check(key);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        error: message,
        retryAfterSec: result.retryAfterSec,
      });
      return;
    }
    next();
  };
}
