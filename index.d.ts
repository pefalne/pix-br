export interface OpcoesPix {
  chave: string;
  nome: string;
  cidade: string;
  valor?: number;
  txid?: string;
  descricao?: string;
  unico?: boolean;
}
export interface PixLido {
  valido: boolean;
  crcOk?: boolean;
  erro?: string;
  chave?: string | null;
  descricao?: string | null;
  valor?: number | null;
  nome?: string | null;
  cidade?: string | null;
  txid?: string | null;
  unico?: boolean;
}
export function gerarPix(opcoes: OpcoesPix): string;
export function lerPix(payload: string): PixLido;
export function tipoChave(chave: string): 'telefone' | 'email' | 'aleatoria' | 'cpf' | 'cnpj' | null;
export function crc16(texto: string): string;

export interface CampoPix {
  id: string;
  nome: string;
  tamanho: number;
  valor: string;
  posicao: number;
  filhos?: CampoPix[];
  tipoChave?: 'telefone' | 'email' | 'aleatoria' | 'cpf' | 'cnpj' | null;
}
export interface InspecaoPix {
  valido: boolean;
  tipo: 'estatico' | 'dinamico' | null;
  campos: CampoPix[];
  problemas: string[];
  crcInformado: string | null;
  crcCalculado: string | null;
}
/** Explica o Pix copia e cola campo a campo e lista os problemas. Nunca lança erro. */
export function inspecionarPix(payload: string): InspecaoPix;
