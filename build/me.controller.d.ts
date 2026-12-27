import type { AuthenticatedUser } from './auth/auth.types';
import { PrismaService } from './prisma/prisma.service';
export declare class MeController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    getMe(user: AuthenticatedUser): Promise<{
        id: string;
        email: string;
        fullName: string;
        phone: string | null;
        role: import("./generated/prisma/enums").UserRole;
        membership: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            type: string;
            validFrom: Date;
            validUntil: Date | null;
            status: import("./generated/prisma/enums").MembershipStatus;
            annualFee: number;
            profileId: string;
        } | null;
        credit: {
            balanceMinutes: number;
            reservedMinutes: number;
        } | null;
    }>;
    updateMe(user: AuthenticatedUser, body: unknown): Promise<{
        id: string;
        email: string;
        fullName: string;
        phone: string | null;
        role: import("./generated/prisma/enums").UserRole;
        membership: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            type: string;
            validFrom: Date;
            validUntil: Date | null;
            status: import("./generated/prisma/enums").MembershipStatus;
            annualFee: number;
            profileId: string;
        } | null;
        credit: {
            balanceMinutes: number;
            reservedMinutes: number;
        } | null;
    }>;
}
