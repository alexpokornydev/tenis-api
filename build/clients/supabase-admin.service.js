"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupabaseAdminService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
let SupabaseAdminService = class SupabaseAdminService {
    config;
    constructor(config) {
        this.config = config;
    }
    async createUser(input) {
        const baseUrl = this.config.get('SUPABASE_URL')?.replace(/\/+$/, '');
        const secretKey = this.config.get('SUPABASE_SERVICE_ROLE_KEY') ?? this.config.get('SUPABASE_SECRET_KEY');
        if (!baseUrl || !secretKey) {
            throw new common_1.InternalServerErrorException('Client account creation is not configured. Set SUPABASE_URL and a server-only Supabase service key.');
        }
        const response = await fetch(`${baseUrl}/auth/v1/admin/users`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: secretKey, Authorization: `Bearer ${secretKey}` },
            body: JSON.stringify({ email: input.email, password: input.password, email_confirm: true, user_metadata: { full_name: input.fullName } }),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
            const message = payload?.message ?? payload?.msg ?? payload?.error_description ?? 'Supabase could not create the account.';
            if (response.status === 409 || response.status === 422)
                throw new common_1.ConflictException(message);
            if (response.status === 400)
                throw new common_1.BadRequestException(message);
            throw new common_1.InternalServerErrorException('Supabase account creation failed. Check the API server configuration.');
        }
        if (!payload?.id || !payload.email)
            throw new common_1.InternalServerErrorException('Supabase created an account without returning its identity.');
        return { id: payload.id, email: payload.email };
    }
    async deleteUser(id) {
        const baseUrl = this.config.get('SUPABASE_URL')?.replace(/\/+$/, '');
        const secretKey = this.config.get('SUPABASE_SERVICE_ROLE_KEY') ?? this.config.get('SUPABASE_SECRET_KEY');
        if (!baseUrl || !secretKey)
            return;
        await fetch(`${baseUrl}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}` },
        }).catch(() => null);
    }
};
exports.SupabaseAdminService = SupabaseAdminService;
exports.SupabaseAdminService = SupabaseAdminService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], SupabaseAdminService);
