import type { AccessContext } from '../../../domain/entities/identity';
import type { CepAddress, CepGateway } from '../../../domain/gateways/cep.gateway';
import { NotFoundError, ValidationError } from '../../../domain/errors/domain-error';
import { assertInternal } from '../../services/access';

export class LookupCepUseCase {
  constructor(private readonly cepGateway: CepGateway) {}

  async execute(ctx: AccessContext, rawCep: string): Promise<CepAddress> {
    assertInternal(ctx);
    const digits = rawCep.replace(/\D/g, '');
    if (digits.length !== 8) throw new ValidationError('Informe um CEP válido com 8 dígitos.');

    const address = await this.cepGateway.lookup(digits);
    if (!address) throw new NotFoundError('CEP não encontrado na base do ViaCEP.');
    return address;
  }
}
