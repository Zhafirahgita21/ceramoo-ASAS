import { Request, Response } from 'express';
import pool from '../config/db';
import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { uploadToCloudinary } from '../middleware/uploadMiddleware';

// Ambil semua produk
export const getAllProducts = async (req: Request, res: Response) => {
    try {
        const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM products ORDER BY id DESC');
        return res.status(200).json({ success: true, data: rows });
    } catch (error: any) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
    }
};

// Ambil detail produk berdasarkan ID
export const getProductById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM products WHERE id = ?', [id]);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Produk keramik tidak ditemukan!' });
        }

        return res.status(200).json({ success: true, data: rows[0] });
    } catch (error: any) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
    }
};

// Tambah produk baru (Admin). Validasi input dilakukan di productRoutes.
export const createProduct = async (req: Request, res: Response) => {
    try {
        const { nama_produk, deskripsi, harga, stok } = req.body;

        // Gambar diunggah ke Cloudinary, yang disimpan di database adalah URL-nya
        const gambar = req.file ? await uploadToCloudinary(req.file.buffer) : null;

        const [result] = await pool.query<ResultSetHeader>(
            'INSERT INTO products (nama_produk, deskripsi, harga, stok, gambar) VALUES (?, ?, ?, ?, ?)',
            [nama_produk, deskripsi || '', harga, stok || 0, gambar]
        );

        return res.status(201).json({
            success: true,
            message: 'Produk keramik berhasil ditambahkan!',
            data: {
                id: result.insertId,
                nama_produk,
                deskripsi: deskripsi || '',
                harga: Number(harga),
                stok: Number(stok || 0),
                gambar
            }
        });
    } catch (error: any) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
    }
};

// Update produk (Admin). Field yang tidak dikirim tetap memakai nilai lama.
export const updateProduct = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { nama_produk, deskripsi, harga, stok } = req.body;

        // Cek produk apakah ada
        const [existing] = await pool.query<RowDataPacket[]>('SELECT * FROM products WHERE id = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ success: false, message: 'Produk tidak ditemukan!' });
        }
        const old = existing[0];

        const gambar = req.file ? await uploadToCloudinary(req.file.buffer) : old.gambar;

        const data = {
            nama_produk: nama_produk ?? old.nama_produk,
            deskripsi: deskripsi ?? old.deskripsi,
            harga: harga ?? old.harga,
            stok: stok ?? old.stok,
            gambar
        };

        await pool.query(
            'UPDATE products SET nama_produk = ?, deskripsi = ?, harga = ?, stok = ?, gambar = ? WHERE id = ?',
            [data.nama_produk, data.deskripsi, data.harga, data.stok, data.gambar, id]
        );

        return res.status(200).json({
            success: true,
            message: 'Produk keramik berhasil diperbarui!',
            data: { id: Number(id), ...data, harga: Number(data.harga), stok: Number(data.stok) }
        });
    } catch (error: any) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
    }
};

// Hapus produk (Admin)
export const deleteProduct = async (req: Request, res: Response) => {
    const conn = await pool.getConnection();
    try {
        const { id } = req.params;

        await conn.beginTransaction();

        // Hapus referensi produk di detail pesanan agar tidak kena foreign key block
        await conn.query('DELETE FROM order_details WHERE product_id = ?', [id]);

        // Hapus produk utama
        const [result] = await conn.query<ResultSetHeader>('DELETE FROM products WHERE id = ?', [id]);

        if (result.affectedRows === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: 'Produk tidak ditemukan!' });
        }

        await conn.commit();
        return res.status(200).json({ success: true, message: 'Produk keramik berhasil dihapus!' });
    } catch (error: any) {
        await conn.rollback();
        console.error(error);
        return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
    } finally {
        conn.release();
    }
};