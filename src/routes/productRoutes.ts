import { Router } from 'express';
import { body, param } from 'express-validator';
import { authenticate, authorize, validate } from '../middleware/authMiddleware';
import { uploadImage } from '../middleware/uploadMiddleware';
import {getAllProducts, getProductById, createProduct, updateProduct, deleteProduct} from '../controllers/productController';

const router = Router();
const idRule = param('id').isInt({ min: 1 }).withMessage('ID tidak valid');

const createRules = [
    body('nama_produk')
        .trim()
        .notEmpty().withMessage('Nama produk wajib diisi')
        .isLength({ max: 100 }).withMessage('Nama produk maksimal 100 karakter'),
    body('harga').isFloat({ gt: 0 }).withMessage('Harga harus berupa angka lebih dari 0'),
    body('stok').optional().isInt({ min: 0 }).withMessage('Stok harus bilangan bulat 0 atau lebih'),
];

// Saat update, semua field opsional (yang tidak dikirim tetap memakai nilai lama)
const updateRules = [
    body('nama_produk')
        .optional()
        .trim()
        .notEmpty().withMessage('Nama produk tidak boleh kosong')
        .isLength({ max: 100 }).withMessage('Nama produk maksimal 100 karakter'),
    body('harga').optional().isFloat({ gt: 0 }).withMessage('Harga harus berupa angka lebih dari 0'),
    body('stok').optional().isInt({ min: 0 }).withMessage('Stok harus bilangan bulat 0 atau lebih'),
];

// Publik
router.get('/', getAllProducts);
router.get('/:id', idRule, validate, getProductById);

// Admin. Urutan penting: login -> role -> upload (multer membaca form-data) -> validasi -> controller
router.post('/', authenticate, authorize('admin'), uploadImage('gambar'), createRules, validate, createProduct);
router.put('/:id', authenticate, authorize('admin'), uploadImage('gambar'), idRule, updateRules, validate, updateProduct);
router.delete('/:id', authenticate, authorize('admin'), idRule, validate, deleteProduct);

export default router;