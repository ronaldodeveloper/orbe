import type { Role } from '../../domain/entities/identity';
import { ValidationError } from '../../domain/errors/domain-error';
import type { TeamRepository } from '../../domain/repositories/team.repository';

/**
 * Valida e normaliza o escopo de marcas de um usuário:
 * - SUPER_ADMIN tem acesso global (sem vínculos em user_brands);
 * - PARTNER precisa de exatamente 1 marca;
 * - MANAGER, SDR e AGENT precisam de ao menos 1 marca;
 * - Todas as marcas precisam existir.
 */
export async function resolveTeamBrandIds(
  repository: TeamRepository,
  role: Role,
  brandIds: string[] | undefined,
): Promise<string[]> {
  if (role === 'SUPER_ADMIN') return [];

  const unique = Array.from(new Set(brandIds ?? []));
  if (role === 'PARTNER') {
    if (unique.length !== 1) {
      throw new ValidationError('O perfil Parceiro precisa estar vinculado a exatamente uma marca.');
    }
  } else if (unique.length === 0) {
    throw new ValidationError('Selecione ao menos uma marca para este usuário.');
  }

  const existing = new Set(await repository.existingBrandIds(unique));
  const missing = unique.filter((brandId) => !existing.has(brandId));
  if (missing.length > 0) {
    throw new ValidationError('Uma ou mais marcas selecionadas não existem.');
  }

  return unique;
}
