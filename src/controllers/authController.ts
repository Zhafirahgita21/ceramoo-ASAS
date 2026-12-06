import { Request, Response } from 'express';
import pool from '../config/db';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { ResultSetHeader, RowDataPacket } from 'mysql2';

// Register User
// Role SELALU 'pelanggan'. Akun admin dibuat lewat SQL/seed, bukan dari request,
// supaya orang luar tidak bisa mendaftar sebagai admin.
export const register = async (req: Request, res: Response) => {
    try {
        const { nama, email, password } = req.body;

        // Cek apakah email sudah terdaftar
        const [existingUser] = await pool.query<RowDataPacket[]>(
            'SELECT id FROM users WHERE email = ?',
            [email]
        );

        if (existingUser.length > 0) {
            return res.status(409).json({ success: false, message: 'Email sudah terdaftar!' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Simpan ke database
        const [result] = await pool.query<ResultSetHeader>(
            'INSERT INTO users (nama, email, password, role) VALUES (?, ?, ?, ?)',
            [nama, email, hashedPassword, 'pelanggan']
        );

        return res.status(201).json({
            success: true,
            message: 'Registrasi berhasil!',
            data: { id: result.insertId, nama, email, role: 'pelanggan' }
        });
    } catch (error: any) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ success: false, message: 'Email sudah terdaftar!' });
        }
        console.error(error);
        return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
    }
};

// Login User
export const login = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;

        // Cari user berdasarkan email
        const [users] = await pool.query<RowDataPacket[]>(
            'SELECT * FROM users WHERE email = ?',
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({ success: false, message: 'Email atau password salah!' });
        }

        const user = users[0];

        // Verifikasi password
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ success: false, message: 'Email atau password salah!' });
        }

        // Buat JWT Token
        const secret = process.env.JWT_SECRET || 'rahasia';
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            secret,
            { expiresIn: '1d' }
        );

        return res.status(200).json({
            success: true,
            message: 'Login berhasil!',
            token,
            data: {
                id: user.id,
                nama: user.nama,
                email: user.email,
                role: user.role
            }
        });
    } catch (error: any) {
        console.error(error);
        return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
    }
};