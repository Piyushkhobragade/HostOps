import prisma from "../../lib/prisma";
import { Prisma, Room } from "@prisma/client";

export class RoomRepository {
    async findById(id: string) {
        return prisma.room.findUnique({
            where: { id },
        });
    }

    async incrementOccupancy(
        tx: Prisma.TransactionClient,
        roomId: string
    ): Promise<Room> {
        const room = await tx.room.update({
            where: { id: roomId },
            data: {
                currentOccupancy: {
                    increment: 1,
                },
            },
        });
        // The update holds the row lock until the caller commits or rolls back.
        if (room.currentOccupancy > room.capacity) throw new Error('Room is at full capacity');
        return room;
    }

    async decrementOccupancy(
        tx: Prisma.TransactionClient,
        roomId: string
    ): Promise<Room> {
        return tx.room.update({
            where: { id: roomId },
            data: {
                currentOccupancy: {
                    decrement: 1,
                },
            },
        });
    }
}

export const roomRepository = new RoomRepository();
