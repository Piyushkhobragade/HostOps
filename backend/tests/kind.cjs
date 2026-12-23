// Run only against the temporary database in ci/kind-test.sh.
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const db = new PrismaClient();

async function request(path, status, token, body, method) {
    const response = await fetch('http://127.0.0.1:18080' + path, {
        method: method ?? (body ? 'POST' : 'GET'),
        headers: {
            'Content-Type': 'application/json',
            ...(token && { Authorization: 'Bearer ' + token })
        },
        body: JSON.stringify(body)
    });
    assert.equal(response.status, status, path + ' returned ' + response.status);
    return response.json();
}

async function checkRecords(token) {
    const room = await db.room.create({ data: {
        roomNumber: randomUUID(), capacity: 1, type: 'SINGLE'
    } });
    const resident = await request('/api/residents', 200, token, {
        fullName: 'Test Resident', email: randomUUID() + '@example.org',
        phone: '0000000000', roomId: room.id
    });
    await request('/api/residents/' + resident.id, 200, token, { fullName: 'Updated Name' }, 'PUT');
    await request('/api/residents', 409, token, {
        fullName: 'Second Resident', email: randomUUID() + '@example.org',
        phone: '0000000001', roomId: room.id
    });
    const stored = await db.room.findUniqueOrThrow({ where: { id: room.id } });
    assert.equal(stored.currentOccupancy, 1);
    assert.equal(await db.resident.count({ where: { roomId: room.id } }), 1);

    const invoice = await db.feeInvoice.create({ data: {
        residentId: resident.id, amount: 100, description: 'CI fixture', dueDate: new Date()
    } });
    const pay = () => fetch('http://127.0.0.1:18080/api/fees/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ invoiceId: invoice.id, amount: 80, method: 'UPI' })
    });
    const results = await Promise.all([pay(), pay()]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
    const payments = await db.payment.findMany({ where: { invoiceId: invoice.id } });
    assert.deepEqual(payments.map(row => row.amount), [80]);
    await request('/api/fees/payments', 200, token, {
        invoiceId: invoice.id, amount: 20, method: 'UPI'
    });
    assert.equal((await db.feeInvoice.findUniqueOrThrow({ where: { id: invoice.id } })).status, 'PAID');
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
            if (role === 'ADMIN') await checkRecords(login.token);
            if (role === 'STUDENT') {
                for (const path of ['/api/summary', '/api/dashboard', '/api/dashboard/intelligence']) {
                    await request(path, 403, login.token);
                }
            }
            await request('/api/residents', role === 'ADMIN' ? 200 : 403, login.token);
        } finally {
            await db.user.delete({ where: { id: user.id } });
        }
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; })
    .finally(() => db.$disconnect());
