import { Router } from "express";
import { body, param } from "express-validator";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import db from "../config/db";
import { asyncHandler, authenticate, authorize, fail, ok, validate,} from "../middleware/authMiddleware";


const router = Router();

const idRule = param("id").isInt({ min: 1 }).withMessage("ID tidak valid");
const rules = [
  body("category_name")
    .trim()
    .notEmpty()
    .withMessage("Nama kategori wajib diisi")
    .isLength({ max: 100 })
    .withMessage("Nama kategori maksimal 100 karakter"),
];

// GET /api/categories (publik)
router.get("/", asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT * FROM categories ORDER BY category_name"
    );
    return ok(res, rows);
  })
);

// POST /api/categories (admin)
router.post("/", authenticate, authorize("admin"), rules, validate,
  asyncHandler(async (req, res) => {
    const { category_name } = req.body;
    const [r] = await db.query<ResultSetHeader>(
      "INSERT INTO categories (category_name) VALUES (?)",
      [category_name]
    );
    return ok(res, { id: r.insertId, category_name }, "Kategori dibuat", 201);
  })
);

// PUT /api/categories/:id (admin)
router.put("/:id", authenticate, authorize("admin"), [idRule, ...rules], validate,
  asyncHandler(async (req, res) => {
    const { category_name } = req.body;
    const [r] = await db.query<ResultSetHeader>(
      "UPDATE categories SET category_name = ? WHERE id = ?",
      [category_name, req.params.id]
    );
    if (!r.affectedRows) return fail(res, "Kategori tidak ditemukan", 404);
    return ok(
      res,
      { id: Number(req.params.id), category_name },
      "Kategori diperbarui"
    );
  })
);

// DELETE /api/categories/:id (admin)
router.delete( "/:id", authenticate, authorize("admin"), idRule, validate,
  asyncHandler(async (req, res) => {
    const [r] = await db.query<ResultSetHeader>(
      "DELETE FROM categories WHERE id = ?",
      [req.params.id]
    );
    if (!r.affectedRows) return fail(res, "Kategori tidak ditemukan", 404);
    return ok(res, null, "Kategori dihapus");
  })
);

export default router;