import { Router } from "express";
import { body, param } from "express-validator";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import db from "../config/db";
import { asyncHandler, authenticate, authorize, fail, ok, validate } from "../middleware/authMiddleware";

const router = Router();
router.use(authenticate);

const idRule = param("id").isInt({ min: 1 }).withMessage("ID tidak valid");
const STATUSES = ["menunggu", "diproses", "selesai", "dibatalkan"] as const;
type OrderStatus = (typeof STATUSES)[number];

interface OrderItemInput {
  product_id: number;
  jumlah: number;
}

async function safeRollback(conn: Awaited<ReturnType<typeof db.getConnection>>) {
  try {
    await conn.rollback();
  } catch {
    // Abaikan error rollback agar error utama tetap diteruskan
  }
}

function mergeItems(items: OrderItemInput[]) {
  const merged = new Map<number, number>();
  for (const it of items) {
    merged.set(it.product_id, (merged.get(it.product_id) ?? 0) + it.jumlah);
  }
  return Array.from(merged.entries()).map(([product_id, jumlah]) => ({ product_id, jumlah }));
}

// POST /api/orders (pelanggan)
router.post("/", authorize("pelanggan"),
  [
    body("items").isArray({ min: 1 }).withMessage("Item pesanan minimal 1"),
    body("items.*.product_id").isInt({ min: 1 }).withMessage("product_id tidak valid"),
    body("items.*.jumlah").isInt({ min: 1 }).withMessage("jumlah minimal 1"),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const items = mergeItems(req.body.items);
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();
      let total = 0;
      const lines: { productId: number; jumlah: number; harga: number }[] = [];

      for (const it of items) {
        const [rows] = await conn.query<RowDataPacket[]>(
          "SELECT id, nama_produk, harga, stok FROM products WHERE id = ? FOR UPDATE",
          [it.product_id],
        );
        const p = rows[0];
        if (!p) {
          await safeRollback(conn);
          return fail(res, `Produk ${it.product_id} tidak ditemukan`, 404);
        }
        if (Number(p.stok) < it.jumlah) {
          await safeRollback(conn);
          return fail(res, `Stok "${p.nama_produk}" tidak cukup (sisa ${p.stok})`, 409);
        }

        const harga = Number(p.harga);
        total += harga * it.jumlah;
        lines.push({ productId: p.id, jumlah: it.jumlah, harga });
      }

      const [o] = await conn.query<ResultSetHeader>(
        "INSERT INTO orders (user_id, total_harga) VALUES (?, ?)",
        [req.user!.id, total],
      );

      for (const l of lines) {
        await conn.query(
          "INSERT INTO order_details (order_id, product_id, jumlah, harga) VALUES (?, ?, ?, ?)",
          [o.insertId, l.productId, l.jumlah, l.harga],
        );
        await conn.query("UPDATE products SET stok = stok - ? WHERE id = ?", [l.jumlah, l.productId]);
      }

      await conn.commit();
      return ok(res, { id: o.insertId, total_harga: total, status: "menunggu" }, "Pesanan berhasil dibuat", 201);
    } catch (e) {
      await safeRollback(conn);
      throw e;
    } finally {
      conn.release();
    }
  }),
);

// GET /api/orders
router.get("/",
  asyncHandler(async (req, res) => {
    const isAdmin = req.user!.role === "admin";
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT o.*, u.nama AS nama_pelanggan
       FROM orders o JOIN users u ON u.id = o.user_id
       ${isAdmin ? "" : "WHERE o.user_id = ?"}
       ORDER BY o.id DESC`,
      isAdmin ? [] : [req.user!.id],
    );
    return ok(res, rows);
  }),
);

// GET /api/orders/:id
router.get("/:id", idRule, validate,
  asyncHandler(async (req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT o.*, u.nama AS nama_pelanggan
       FROM orders o JOIN users u ON u.id = o.user_id
       WHERE o.id = ?`,
      [req.params.id],
    );
    const order = rows[0];
    if (!order || (req.user!.role !== "admin" && Number(order.user_id) !== Number(req.user!.id))) {
      return fail(res, "Pesanan tidak ditemukan", 404);
    }

    const [items] = await db.query<RowDataPacket[]>(
      `SELECT od.product_id, p.nama_produk, od.jumlah, od.harga, od.harga * od.jumlah AS subtotal
       FROM order_details od JOIN products p ON p.id = od.product_id
       WHERE od.order_id = ?`,
      [order.id],
    );
    return ok(res, { ...order, items });
  }),
);

// PUT /api/orders/:id/status (admin)
router.put("/:id/status",
  authorize("admin"),
  [idRule, body("status").isIn(STATUSES).withMessage(`Status harus salah satu dari: ${STATUSES.join(", ")}`)],
  validate,
  asyncHandler(async (req, res) => {
    const nextStatus = req.body.status as OrderStatus;
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();
      const [rows] = await conn.query<RowDataPacket[]>("SELECT id, status FROM orders WHERE id = ? FOR UPDATE", [req.params.id]);
      const order = rows[0];
      if (!order) {
        await safeRollback(conn);
        return fail(res, "Pesanan tidak ditemukan", 404);
      }

      if (order.status !== "dibatalkan" && nextStatus === "dibatalkan") {
        await conn.query(
          `UPDATE products p
           JOIN order_details od ON od.product_id = p.id
           SET p.stok = p.stok + od.jumlah
           WHERE od.order_id = ?`,
          [order.id],
        );
      }

      await conn.query("UPDATE orders SET status = ? WHERE id = ?", [nextStatus, order.id]);
      await conn.commit();
      return ok(res, { id: Number(req.params.id), status: nextStatus }, "Status diperbarui");
    } catch (e) {
      await safeRollback(conn);
      throw e;
    } finally {
      conn.release();
    }
  }),
);

// DELETE /api/orders/:id (pelanggan)
router.delete(
  "/:id",
  authorize("pelanggan"),
  idRule,
  validate,
  asyncHandler(async (req, res) => {
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();
      const [rows] = await conn.query<RowDataPacket[]>(
        "SELECT id, status FROM orders WHERE id = ? AND user_id = ? FOR UPDATE",
        [req.params.id, req.user!.id],
      );
      const o = rows[0];
      if (!o) {
        await safeRollback(conn);
        return fail(res, "Pesanan tidak ditemukan", 404);
      }
      if (o.status !== "menunggu") {
        await safeRollback(conn);
        return fail(res, "Hanya pesanan berstatus menunggu yang dapat dibatalkan", 409);
      }

      await conn.query(
        `UPDATE products p
         JOIN order_details od ON od.product_id = p.id
         SET p.stok = p.stok + od.jumlah
         WHERE od.order_id = ?`,
        [o.id],
      );
      await conn.query("UPDATE orders SET status = 'dibatalkan' WHERE id = ?", [o.id]);
      await conn.commit();
      return ok(res, null, "Pesanan dibatalkan");
    } catch (e) {
      await safeRollback(conn);
      throw e;
    } finally {
      conn.release();
    }
  }),
);

export default router;