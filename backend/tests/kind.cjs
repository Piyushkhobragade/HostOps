// Run only against the temporary database in ci/kind-test.sh.
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const db = new PrismaClient();

async function request(path, status, token, body) {
    const response = await fetch('http://127.0.0.1:18080' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
            'Content-Type': 'application/json',
            ...(token && { Authorization: 'Bearer ' + token })
        },
        body: JSON.stringify(body)
    });
    assert.equal(response.status, status, path + ' returned ' + response.status);
    return response.json();
}

async function run() {
    assert.match(process.env.DATABASE_URL, /@127\.0\.0\.1:15432\//);
    await request('/api/residents', 401);
    for (const role of ['ADMIN', 'STUDENT']) {
        const username = randomUUID();
        const password = randomUUID();
        const user = await db.user.create({ data: {
            username, role, passwordHash: await bcrypt.hash(password, 10),
            mustChangePassword: false
        } });
        try {
            await request('/api/auth/login', 401, null, { username, password: 'wrong' });
            const login = await request('/api/auth/login', 200, null, { username, password });
            assert.equal(login.user.role, role);
            assert.ok(login.token);
            assert.equal(login.user.passwordHash, undefined);
            await request('/api/residents', role === 'ADMIN' ? 200 : 403, login.token);
        } finally {
            await db.user.delete({ where: { id: user.id } });
        }
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; })
    .finally(() => db.$disconnect());
