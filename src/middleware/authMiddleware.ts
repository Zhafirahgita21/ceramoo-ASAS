import { Request, Response, NextFunction, RequestHandler } from "express";
import { validationResult } from "express-validator";
import jwt from "jsonwebtoken";

// Tambahkan properti `user` ke tipe Request Express
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        role: string;
        [key: string]: any;
      };
    }
  }
}

// ---------- Auth ----------

export const authenticate = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res
      .status(401)
      .json({ success: false, message: "Akses ditolak, token tidak ditemukan!" });
  }

  try {
    const secret = process.env.JWT_SECRET || "rahasia";
    req.user = jwt.verify(token, secret) as any;
    return next();
  } catch (error) {
    return res
      .status(403)
      .json({ success: false, message: "Token tidak valid atau kedaluwarsa!" });
  }
};

export const authorize =
  (...roles: string[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (req.user && roles.includes(req.user.role)) {
      return next();
    }
    return res
      .status(403)
      .json({ success: false, message: "Akses ditolak!" });
  };

// Nama lama, supaya authRoutes dan noteRoutes tidak perlu diubah
export const verifyToken = authenticate;
export const isAdmin = authorize("admin");

// ---------- Validasi ----------

export const validate = (req: Request, res: Response, next: NextFunction) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validasi gagal",
      errors: errors.array(),
    });
  }
  return next();
};

// ---------- Helper response ----------

export const ok = (
  res: Response,
  data: unknown = null,
  message = "Berhasil",
  status = 200
) => res.status(status).json({ success: true, message, data });

export const fail = (
  res: Response,
  message = "Terjadi kesalahan",
  status = 400,
  errors?: unknown
) => res.status(status).json({ success: false, message, errors });

export const asyncHandler =
  (
    fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
  ): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };