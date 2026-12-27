import { PrismaService } from '../prisma/prisma.service';
export declare class TrainersController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    setRate(id: string, body: unknown): Promise<{
        hourlyRate: number | null;
        effectiveHourlyRate: number;
    }>;
    list(search?: string): Promise<{
        effectiveTrainerRateCents: number;
        completed: number;
        completedMinutes: number;
        payCents: number;
        id: string;
        email: string;
        fullName: string;
        phone: string | null;
        trainerRateCents: number | null;
        role: import("../generated/prisma/enums").UserRole;
        createdAt: Date;
        reservationsAsTrainer: ({
            participants: ({
                profile: {
                    id: string;
                    fullName: string;
                };
            } & {
                id: string;
                createdAt: Date;
                profileId: string;
                reservationId: string;
                memberPricingApplied: boolean;
                creditUsed: boolean;
                creditMinutes: number;
                priceCents: number;
            })[];
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            status: import("../generated/prisma/enums").ReservationStatus;
            startsAt: Date;
            priceCents: number;
            trainerId: string | null;
            endsAt: Date;
            paymentMethod: import("../generated/prisma/enums").PaymentMethod;
            capacity: number;
            notes: string | null;
            cancelledAt: Date | null;
            cancelledBy: string | null;
            createdBy: string;
        })[];
    }[]>;
}
