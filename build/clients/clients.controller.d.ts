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
            validUntil: Date | null;
            status: import("../generated/prisma/enums").MembershipStatus;
        };
    }>;
    addCredit(id: string, body: unknown): Promise<{
        addedMinutes: number;
        credit: {
            balanceMinutes: number;
            reservedMinutes: number;
        };
    }>;
    removeCredit(id: string, body: unknown): Promise<{
        removedMinutes: number;
        credit: {
            balanceMinutes: number;
            reservedMinutes: number;
        } | null;
    }>;
    setClientRate(id: string, body: unknown): Promise<{
        hourlyRate: number | null;
        effectiveHourlyRate: number;
    }>;
    get(id: string): Promise<{
        effectiveClientHourlyRateCents: number;
        membership: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            type: string;
            validFrom: Date;
            validUntil: Date | null;
            status: import("../generated/prisma/enums").MembershipStatus;
            annualFee: number;
            profileId: string;
        } | null;
        id: string;
        email: string;
        fullName: string;
        phone: string | null;
        clientHourlyRateCents: number | null;
        createdAt: Date;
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
    }>;
    list(search?: string): Promise<{
        effectiveClientHourlyRateCents: number;
        membership: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            type: string;
            validFrom: Date;
            validUntil: Date | null;
            status: import("../generated/prisma/enums").MembershipStatus;
            annualFee: number;
            profileId: string;
        } | null;
        id: string;
        email: string;
        fullName: string;
        phone: string | null;
        clientHourlyRateCents: number | null;
        createdAt: Date;
        credit: {
            balanceMinutes: number;
            reservedMinutes: number;
        } | null;
    }[]>;
}
