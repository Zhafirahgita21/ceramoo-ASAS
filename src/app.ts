import express, { NextFunction, Request, Response } from 'express';
import authRoutes from './routes/authRoutes';
import productRoutes from './routes/productRoutes';
import categoryRoutes from './routes/categoryRoutes';
import orderRoutes from './routes/orderRoutes';
import cors from 'cors';

const app = express();
app.use(cors());          // taruh sebelum express.json() dan semua route
app.use(express.json());

app.use(express.urlencoded({ extended: true }));

app.get('/', (_req, res) => {
    res.json({ success: true, message: 'API Ceramoo berjalan' });
});

// Register routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/orders', orderRoutes);

// Endpoint tidak ditemukan
app.use((_req: Request, res: Response) => {
    res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan' });
});

// Error handler global (harus paling bawah, setelah semua route)
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    // Body JSON yang rusak
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ success: false, message: 'Format JSON tidak valid' });
    }
    console.error(err);
    return res.status(err.status || 500).json({
        success: false,
        message: err.status && err.status < 500 ? err.message : 'Terjadi kesalahan pada server',
    });
});

export default app;