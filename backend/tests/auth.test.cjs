const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
process.env.DATABASE_URL = 'postgresql://localhost/test';
process.env.NODE_ENV = 'production';
process.env.RESET_MASTER_CODE = 'test-only';
const { verifyToken, requireAdmin } = require('../dist/middleware/auth.middleware');
const { forgotPassword } = require('../dist/controllers/auth.controller');

async function invoke(handler, req) {
    const result = { next: false };
    await handler(req, {
        status(code) { result.code = code; return this; },
        json(body) { result.body = body; }
    }, () => { result.next = true; });
    return result;
}

const sign = (role, expiresIn) => jwt.sign({ id: '1', username: 'user', role },
    process.env.JWT_SECRET, { expiresIn });

for (const [authorization, error] of [
    [undefined, 'No token provided'],
    ['Bearer broken', 'Invalid token'],
    ['Bearer ' + sign('ADMIN', -60), 'Token expired']
]) {
    test(error, async () => {
        const result = await invoke(verifyToken, { headers: { authorization } });
        assert.deepEqual(result, { next: false, code: 401, body: { error } });
    });
}

for (const role of ['ADMIN', 'STUDENT']) {
    test('admin access for ' + role, async () => {
        const req = { headers: { authorization: 'Bearer ' + sign(role, 60) } };
        assert.equal((await invoke(verifyToken, req)).next, true);
        const result = await invoke(requireAdmin, req);
        assert.equal(result.next, role === 'ADMIN');
        if (role === 'STUDENT') assert.equal(result.code, 403);
    });
}

test('production rejects even a matching reset code', async () => {
    const result = await invoke(forgotPassword, {
        body: { username: 'user', resetCode: 'test-only', newPassword: 'example123' }
    });
    assert.equal(result.code, 403);
});
