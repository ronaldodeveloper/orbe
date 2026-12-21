export interface CepAddress {
  cep: string;
  street: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  provider: 'ViaCEP';
}

export interface CepGateway {
  lookup(cep: string): Promise<CepAddress | null>;
}
