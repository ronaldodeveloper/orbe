import type { AccessContext, Role } from '../../domain/entities/identity';
import { ForbiddenError } from '../../domain/errors/domain-error';

export function hasBrandAccess(ctx: AccessContext, brandId: string): boolean {
  return ctx.role === 'SUPER_ADMIN' || ctx.brandIds.includes(brandId);
}

export function assertBrandAccess(ctx: AccessContext, brandId: string): void {
  if (!hasBrandAccess(ctx, brandId)) {
    throw new ForbiddenError('Sua conta não tem acesso a esta marca.');
  }
}

export function assertRole(ctx: AccessContext, ...roles: Role[]): void {
  if (!roles.includes(ctx.role)) {
    throw new ForbiddenError('Seu perfil não tem permissão para executar esta ação.');
  }
}

/** Recursos operacionais (inbox, pipeline, canais, IA) não são acessíveis ao portal do parceiro. */
export function assertInternal(ctx: AccessContext): void {
  if (ctx.role === 'PARTNER') {
    throw new ForbiddenError('O portal do parceiro não tem acesso aos canais internos de atendimento.');
  }
}

export function assertBrandInternalAccess(ctx: AccessContext, brandId: string): void {
  assertInternal(ctx);
  assertBrandAccess(ctx, brandId);
}

export function resolveAllowedBrandIds(ctx: AccessContext, requestedBrandId?: string): string[] {
  if (requestedBrandId) {
    assertBrandAccess(ctx, requestedBrandId);
    return [requestedBrandId];
  }
  if (ctx.role === 'SUPER_ADMIN') return ctx.brandIds;
  return ctx.brandIds;
}
