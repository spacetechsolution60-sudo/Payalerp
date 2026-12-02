import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma, Role } from "@payalerp/database";
import { getCached, setCached } from "../lib/cache";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  storeId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function getJwtSecret(): string {
  return process.env.JWT_ACCESS_SECRET || "dev-fallback-secret-change-in-env";
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid authorization header" });
    return;
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, getJwtSecret()) as { sub: string };
    const cacheKey = `auth:${payload.sub}`;
    let user = getCached<AuthUser & { isActive: boolean }>(cacheKey);

    if (!user) {
      const dbUser = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, name: true, role: true, storeId: true, isActive: true },
      });
      if (dbUser) {
        user = dbUser;
        setCached(cacheKey, user, 60_000);
      }
    }

    if (!user || !user.isActive) {
      res.status(401).json({ error: "Account not found or inactive" });
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      storeId: user.storeId,
    };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired access token" });
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: "Insufficient permissions for this action" });
      return;
    }
    next();
  };
}

export async function writeAuditLog(params: {
  userId?: string;
  action: string;
  entity: string;
  entityId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId,
        details: params.details as object | undefined,
        ipAddress: params.ipAddress,
      },
    });
  } catch (err) {
    console.error("Audit log write failed:", err);
  }
}
