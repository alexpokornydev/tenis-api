import type { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
export declare class AnnouncementsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    list(user: AuthenticatedUser): import("../generated/prisma/internal/prismaNamespace").PrismaPromise<({
        author: {
            id: string;
            fullName: string;
        };
    } & {
        audience: string[];
        id: string;
        updatedAt: Date;
        createdAt: Date;
        title: string;
        body: string;
        publishedAt: Date | null;
        authorId: string;
    })[]>;
    remove(id: string): Promise<{
        success: boolean;
        id: string;
    }>;
    update(id: string, body: unknown): Promise<{
        author: {
            id: string;
            fullName: string;
        };
    } & {
        audience: string[];
        id: string;
        updatedAt: Date;
        createdAt: Date;
        title: string;
        body: string;
        publishedAt: Date | null;
        authorId: string;
    }>;
    create(body: unknown, user: AuthenticatedUser): import("../generated/prisma/models").Prisma__AnnouncementClient<{
        author: {
            id: string;
            fullName: string;
        };
    } & {
        audience: string[];
        id: string;
        updatedAt: Date;
        createdAt: Date;
        title: string;
        body: string;
        publishedAt: Date | null;
        authorId: string;
    }, never, import("@prisma/client/runtime/client").DefaultArgs, {
        omit: import("../generated/prisma/internal/prismaNamespace").GlobalOmitConfig | undefined;
    }>;
}
