import { ExternalServiceError } from '../../../domain/errors/domain-error';
import type { CepAddress, CepGateway } from '../../../domain/gateways/cep.gateway';
import { logger } from '../../logging/logger';

interface ViaCepResponse {
  cep?: string;
  logradouro?: string;
  complemento?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  erro?: boolean | string;
}

/** Consulta pública e HTTPS do ViaCEP, executada sempre no servidor (sem expor o cliente a CORS). */
export class ViaCepGateway implements CepGateway {
  async lookup(cep: string): Promise<CepAddress | null> {
    const digits = cep.replace(/\D/g, '');
    if (digits.length !== 8) return null;

    let response: Response;
    try {
      response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6_000),
      });
    } catch (error) {
      logger.warn('ViaCEP indisponível', { error });
      throw new ExternalServiceError('O ViaCEP está indisponível no momento. Tente novamente em instantes.');
    }

    if (response.status === 404) return null;
    if (!response.ok) {
      throw new ExternalServiceError(`ViaCEP retornou HTTP ${response.status}.`);
    }

    const payload = (await response.json().catch(() => null)) as ViaCepResponse | null;
    if (!payload || payload.erro === true || payload.erro === 'true') return null;

    return {
      cep: (payload.cep ?? digits).replace(/\D/g, ''),
      street: payload.logradouro ?? '',
      complement: payload.complemento ?? '',
      district: payload.bairro ?? '',
      city: payload.localidade ?? '',
      state: payload.uf ?? '',
      provider: 'ViaCEP',
    };
  }
}
