import multer from "multer";
import { Request, Response, NextFunction } from "express";
import cloudinary from "../config/cloudinary";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 2 * 1024 * 1024; // 2 MB

// File ditampung di memori dulu, lalu dikirim ke Cloudinary
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(new Error("Tipe file harus JPG, PNG, atau WEBP"));
  },
});

// Middleware: baca 1 file dari field `fieldName`, validasi tipe dan ukuran.
// Hasilnya ada di req.file. Kalau tidak ada file, request tetap lanjut (file opsional).
export const uploadImage =
  (fieldName = "gambar") =>
  (req: Request, res: Response, next: NextFunction) => {
    upload.single(fieldName)(req, res, (err: unknown) => {
      if (!err) return next();

      const message =
        err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE"
          ? "Ukuran file maksimal 2 MB"
          : err instanceof Error
          ? err.message
          : "Upload gagal";

      return res.status(422).json({ success: false, message });
    });
  };

// Kirim buffer ke Cloudinary, mengembalikan URL gambar (https)
export const uploadToCloudinary = (
  buffer: Buffer,
  folder = "ceramoo"
): Promise<string> =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "image" },
      (error, result) => {
        if (error || !result) return reject(error);
        resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });