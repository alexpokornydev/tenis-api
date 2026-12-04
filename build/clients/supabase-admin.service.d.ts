import { ConfigService } from '@nestjs/config';
export declare class SupabaseAdminService {
    private readonly config;
    constructor(config: ConfigService);
    createUser(input: {
        email: string;
        fullName: string;
        password: string;
    }): Promise<{
        id: string;
        email: string;
    }>;
    deleteUser(id: string): Promise<void>;
}
