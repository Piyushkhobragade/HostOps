import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';

export const feeService = {
    async getInvoices(filters: { status?: string; residentId?: string }) {
        const where: any = {};
        if (filters.status) where.status = filters.status;
        if (filters.residentId) where.residentId = filters.residentId;

        return await prisma.feeInvoice.findMany({
            where,
            include: {
                resident: { select: { id: true, fullName: true } },
                payments: true
            },
            orderBy: { dueDate: 'asc' }
        });
    },

    async createInvoice(data: { residentId: string; amount: number; dueDate: string | Date; description: string }) {
        return await prisma.feeInvoice.create({
            data: {
                residentId: data.residentId,
                amount: data.amount,
                dueDate: new Date(data.dueDate),
                description: data.description,
                status: 'PENDING'
            },
            include: {
                resident: { select: { id: true, fullName: true } },
                payments: true
            }
        });
    },

    async createPayment(data: { invoiceId: string; amount: number; method: string; requestKey?: string; reference?: string }) {
        return prisma.$transaction(async (tx) => {
            // Serialize balance checks for this invoice, including across API pods.
            await tx.$queryRaw`SELECT id FROM "FeeInvoice" WHERE id = ${data.invoiceId} FOR UPDATE`;
            const invoice = await tx.feeInvoice.findUnique({
                where: { id: data.invoiceId },
                include: { payments: true }
            });

            if (!invoice) {
                throw new Error('Invoice not found');
            }

            const amount = new Prisma.Decimal(data.amount);
            const prior = data.requestKey && invoice.payments.find(p => p.requestKey === data.requestKey);
            if (prior) {
                if (!prior.amount.equals(amount) || prior.method !== data.method ||
                    prior.reference !== (data.reference || null)) {
                    throw new Error('Payment key reused with different details');
                }
                const current = await tx.feeInvoice.findUniqueOrThrow({
                    where: { id: invoice.id },
                    include: { resident: { select: { id: true, fullName: true } }, payments: true }
                });
                return { payment: prior, invoice: current };
            }
            const totalPaid = invoice.payments.reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0));
            const remaining = invoice.amount.minus(totalPaid);

            if (amount.gt(remaining)) {
                throw new Error(`Payment amount exceeds remaining balance. Remaining: ${remaining}`);
            }

            const payment = await tx.payment.create({
                data: {
                    invoiceId: data.invoiceId,
                    requestKey: data.requestKey,
                    residentId: invoice.residentId,
                    amount: data.amount,
                    method: data.method,
                    reference: data.reference || null
                }
            });

            const newTotalPaid = totalPaid.plus(amount);
            let newStatus = 'PENDING';
            if (newTotalPaid.gte(invoice.amount)) {
                newStatus = 'PAID';
            } else if (newTotalPaid.gt(0)) {
                newStatus = 'PARTIAL';
            }

            const updatedInvoice = await tx.feeInvoice.update({
                where: { id: data.invoiceId },
                data: { status: newStatus },
                include: {
                    resident: { select: { id: true, fullName: true } },
                    payments: true
                }
            });

            return { payment, invoice: updatedInvoice };
        });
    }
};
