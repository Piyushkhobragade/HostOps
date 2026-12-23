import { env } from '../config/env';
import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthRequest } from '../middleware/auth.middleware';

/**
 * Login Controller
 * 
 * Authenticates user with username and password
 * Returns JWT token and user info on success
 * 
 * @route POST /api/auth/login
 * @access Public
 */
export const login = async (req: Request, res: Response) => {
    try {
        const { username, password } = req.body ?? {};

        // Validate input
        if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
            return res.status(400).json({ error: 'Username and password are required' });
        }

        // Find user by username
        const user = await prisma.user.findUnique({
            where: { username }
        });

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Verify password using bcrypt
        const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

        if (!isPasswordValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Generate JWT token — include residentId for STUDENT accounts
        const tokenPayload: any = {
            sessionVersion: user.sessionVersion,
            id: user.id,
            username: user.username,
            role: user.role
        };
        if (user.role === 'STUDENT' && user.residentId) {
            tokenPayload.residentId = user.residentId;
        }
        const token = jwt.sign(
            tokenPayload,
            env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        // Return token and user info (excluding password hash)
        res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                residentId: user.residentId || undefined,
                mustChangePassword: user.mustChangePassword
            }
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Failed to login' });
    }
};

/**
 * Change Password Controller
 * 
 * Allows authenticated users to change their password
 * Requires old password verification
 * 
 * @route POST /api/auth/change-password
 * @access Private (requires JWT)
 */
export const changePassword = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.id; // From JWT middleware
        const { oldPassword, newPassword } = req.body ?? {};

        // Validate input
        if (typeof oldPassword !== 'string' || typeof newPassword !== 'string' || !oldPassword || !newPassword) {
            return res.status(400).json({
                message: 'Old password and new password are required'
            });
        }

        // Password strength validation
        if (newPassword.length < 6) {
            return res.status(400).json({
                message: 'New password must be at least 6 characters long'
            });
        }

        // Get user
        const user = await prisma.user.findUnique({
            where: { id: userId }
        });

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Verify old password
        const isValid = await bcrypt.compare(oldPassword, user.passwordHash);
        if (!isValid) {
            return res.status(401).json({
                message: 'Current password is incorrect'
            });
        }

        // Hash new password
        const newHash = await bcrypt.hash(newPassword, 10);

        // Update password and clear mustChangePassword flag
        await prisma.user.update({
            where: { id: userId, sessionVersion: user.sessionVersion },
            data: { sessionVersion: { increment: 1 }, passwordHash: newHash, mustChangePassword: false }
        });

        res.json({ message: 'Password changed successfully' });

    } catch (error) {
        console.error('Change password error:', error);
        res.status(500).json({ message: 'Failed to change password' });
    }
};

/**
 * Forgot Password Controller
 * 
 * Resets user password using a master reset code
 * For demo/educational purposes only - not production-ready
 * 
 * @route POST /api/auth/forgot-password
 * @access Public
 */
export const forgotPassword = async (req: Request, res: Response) => {
    try {
        const { username, resetCode, newPassword } = req.body ?? {};

        // Validate input
        if (typeof username !== 'string' || typeof resetCode !== 'string' || typeof newPassword !== 'string' || !username || !resetCode || !newPassword) {
            return res.status(400).json({
                message: 'Username, reset code, and new password are required'
            });
        }

        // Password strength validation
        if (newPassword.length < 6) {
            return res.status(400).json({
                message: 'New password must be at least 6 characters long'
            });
        }

        // Verify reset code against environment variable
        const masterCode = process.env.RESET_MASTER_CODE;
        if (env.NODE_ENV === 'production' || !masterCode) {
            return res.status(403).json({ message: 'Password reset is disabled. Contact an administrator.' });
        }
        if (resetCode !== masterCode) {
            return res.status(401).json({
                message: 'Invalid reset code'
            });
        }

        // Find user by username
        const user = await prisma.user.findUnique({
            where: { username }
        });

        if (!user) {
            return res.status(404).json({
                message: 'User not found'
            });
        }

        // Hash new password
        const newHash = await bcrypt.hash(newPassword, 10);

        // Update password
        await prisma.user.update({
            where: { id: user.id },
            data: { sessionVersion: { increment: 1 }, passwordHash: newHash }
        });

        res.json({
            message: 'Password reset successfully. You can now login with your new password.'
        });

    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({ message: 'Failed to reset password' });
    }
};
