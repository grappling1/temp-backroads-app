import type { Request, Response, NextFunction } from "express";
import { assertPermission, type Permission } from "../services/rbac.js";

export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!assertPermission(req.user, permission)) {
      res.status(403).json({ error: "Forbidden", permission });
      return;
    }
    next();
  };
}
