import { Router } from 'express';
import { body } from 'express-validator';
import { register, login } from '../controllers/authController';
import { validate } from '../middleware/authMiddleware';

const router = Router();

router.post( '/register', [ body('nama') .trim() .notEmpty().withMessage('Nama wajib diisi')
    .isLength({ max: 100 }).withMessage('Nama maksimal 100 karakter'), body('email')
    .trim().isEmail().withMessage('Format email tidak valid')
    .isLength({ max: 100 }).withMessage('Email maksimal 100 karakter'),
        body('password')
            .isLength({ min: 6 }).withMessage('Password minimal 6 karakter')],
    validate,
    register
);

router.post( '/login', [  body('email').trim().isEmail().withMessage('Format email tidak valid'), 
    body('password').notEmpty().withMessage('Password wajib diisi')],
    validate,
    login
);

export default router;