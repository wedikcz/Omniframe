import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifyStudioKeyHash } from '../db/repository.ts';
import { hashStudioKey } from '../../engine/hybridGateway.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  studioKeyAuth?: {
    keyId: number;
    userId: number;
    uid: string;
    email: string;
    webhookUrl: string | null;
    keyHint: string;
  };
}

function extractRawBearer(req: Request): string | null {
  const customHeader = req.headers['x-omniframe-key'];
  if (typeof customHeader === 'string' && customHeader.trim().length > 0) {
    return customHeader.trim();
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    return token || null;
  }
  return null;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractRawBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Neautorizováno: Přihlaste se prosím.' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Neautorizováno: Neplatná relace.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractRawBearer(req);
  if (token) {
    if (token.startsWith('of_master_')) {
      const matched = await verifyStudioKeyHash(hashStudioKey(token));
      if (matched) {
        req.studioKeyAuth = matched;
      }
    } else {
      try {
        req.user = await adminAuth.verifyIdToken(token);
      } catch {
        // Guest browsing allowed
      }
    }
  }
  next();
};

export const requireHybridAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractRawBearer(req);
  if (!token) {
    res.status(401).json({
      error: 'Chybí osobní klíč (Authorization: Bearer of_master_... nebo hlavička x-omniframe-key).',
    });
    return;
  }
  if (token.startsWith('of_master_')) {
    const matched = await verifyStudioKeyHash(hashStudioKey(token));
    if (matched) {
      req.studioKeyAuth = matched;
      next();
      return;
    }
    res.status(401).json({ error: 'Neplatný nebo rotovaný osobní klíč studia.' });
    return;
  }
  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Neplatný přístupový token.' });
  }
};
