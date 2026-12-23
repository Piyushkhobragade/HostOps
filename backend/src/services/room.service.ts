import prisma from '../lib/prisma';

export const roomService = {
    async getRooms() {
        return await prisma.room.findMany({
            include: {
                residents: true,
            },
        });
    },

    async createRoom(data: { roomNumber: string, capacity: number, type: string, status?: string }) {
        return await prisma.room.create({
            data: {
                roomNumber: data.roomNumber,
                capacity: data.capacity,
                type: data.type,
                status: data.status || 'AVAILABLE',
                currentOccupancy: 0
            },
        });
    },

    async updateRoom(id: string, data: { roomNumber?: string, capacity?: number, type?: string, status?: string }) {
        return prisma.$transaction(async (tx) => {
            const room = await tx.room.update({ where: { id }, data });
            if (room.currentOccupancy > room.capacity) throw new Error('Capacity below occupancy');
            return room;
        });
    },

    async deleteRoom(id: string) {
        return await prisma.room.delete({
            where: { id },
        });
    }
};
