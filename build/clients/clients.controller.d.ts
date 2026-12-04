import { PrismaService } from '../prisma/prisma.service';
import { ProfileProvisioner } from '../auth/profile-provisioner';
import { SupabaseAdminService } from './supabase-admin.service';
export declare class ClientsController {
    private readonly prisma;
    private readonly supabaseAdmin;
    private readonly provisioner;
    constructor(prisma: PrismaService, supabaseAdmin: SupabaseAdminService, provisioner: ProfileProvisioner);
    createAccount(body: unknown): Promise<{
        id: string;
        email: string;
        fullName: string;
        role: import("../generated/prisma/enums").UserRole;
    }>;
    setMembership(id: string, body: unknown): Promise<{
        active: boolean;
        membership?: undefined;
    } | {
        active: boolean;
        membership: {
            type: string;
            status: import("../generated/prisma/enums").MembershipStatus;
            validUntil: Date | null;
        };
    }>;
    addCredit(id: string, body: unknown): Promise<{
        addedMinutes: number;
        credit: {
            balanceMinutes: number;
            reservedMinutes: number;
        };
    }>;
    setClientRate(id: string, body: unknown): Promise<{
        hourlyRate: number | null;
        effectiveHourlyRate: number;
    }>;
    get(id: string): Promise<{
        effectiveClientHourlyRateCents: number;
        id: string;
        email: string;
        fullName: string;
        phone: string | null;
        clientHourlyRateCents: number | null;
        createdAt: Date;
        membership: {
            id: string;
            updatedAt: Date;
            createdAt: Date;
            profileId: string;
            type: string;
            status: import("../generated/prisma/enums").MembershipStatus;
            validFrom: Date;
            validUntil: Date | null;
            annualFee: number;
        } | null;
        credit: {
            balanceMinutes: number;
            reservedMinutes: number;
        } | null;
        reservationsAsClient: ({
            reservation: {
                trainer: {
                    id: string;
                    fullName: string;
                } | null;
            } & {
                id: string;
                updatedAt: Date;
                createdAt: Date;
                status: import("../generated/prisma/enums").ReservationStatus;
                trainerId: string | null;
                startsAt: Date;
                endsAt: Date;
                paymentMethod: import("../generated/prisma/enums").PaymentMethod;
                priceCents: number;
                capacity: number;
                notes: string | null;
                cancelledAt: Date | null;
                cancelledBy: string | null;
                createdBy: string;
            };
        } & {
            id: string;
            createdAt: Date;
            profileId: string;
            priceCents: number;
            reservationId: string;
            memberPricingApplied: boolean;
            creditUsed: boolean;
            creditMinutes: number;
        })[];
    }>;
    list(search?: string): Promise<{
        effectiveClientHourlyRateCents: number;
        id: string;
        email: string;
        fullName: string;
        phone: string | null;
        clientHourlyRateCents: number | null;
        createdAt: Date;
        membership: {
            id: string;
            updatedAt: Date;
            createdAt: Date;
            profileId: string;
            type: string;
            status: import("../generated/prisma/enums").MembershipStatus;
            validFrom: Date;
            validUntil: Date | null;
            annualFee: number;
        } | null;
        credit: {
            balanceMinutes: number;
            reservedMinutes: number;
        } | null;
    }[]>;
}
