export interface Contact {
  id: string;
  nome: string;
  whatsapp: string;
  email: string;
  avisos: boolean;
  promocoes: boolean;
}

export interface TeamMember {
  id: string | null;
  nome: string;
  email: string;
  whatsapp: string;
  situacao: 'Responsável' | 'Ativo' | 'Convidado' | 'Expirado';
}
export interface User extends Contact {
  responsavel: boolean;
  perfil: 'admin' | 'tutor';
}

export interface Shop {
  slug: string;
  nome: string;
  logo: string | null;
  ativa: boolean;
  configurada: boolean;
  cores: string[];
  fundo_menu: number;
  fundo_paineis: number;
  dias: number[];
  abertura: string;
  fechamento: string;
}

export interface Pet {
  id?: string;
  tutor_id: string;
  tutor?: string;
  nome: string;
  especie: string;
  raca?: string;
  sexo?: string;
  cor?: string;
  porte?: string;
  peso?: number;
  nascimento?: string;
  castrado?: boolean | null;
  alergias?: string;
  observacoes?: string;
  foto?: string;
  novaFoto?: string;
  ultima_visita?: string | null;
}

export interface Service {
  id?: string;
  nome: string;
  minutos: number;
  criterios_boletim?: string[] | null;
  ativo: boolean;
}
export interface Slot {
  inicio: string;
  fim: string;
}
export interface Booking extends Slot {
  id: string;
  pet: string;
  pet_id: string;
  servico: string;
  estado: 'agendado' | 'confirmado' | 'cancelado' | 'concluido';
  tutor: string;
  avaliado: boolean;
  pet_ativo: boolean;
}
export interface Ratings {
  estrelas: number;
  banho: number | null;
  secagem: number | null;
  escovacao: number | null;
  tosa: number | null;
}

export const criteria = [
  { key: 'estrelas', label: 'Comportamento' },
  { key: 'banho', label: 'Banho' },
  { key: 'secagem', label: 'Secagem' },
  { key: 'escovacao', label: 'Escovação' },
  { key: 'tosa', label: 'Tosa' },
] as const;

export interface Criterion {
  nome: string;
  nota: number | null;
}
export interface MonthlyPet {
  pet_id: string;
  pet: string;
  tutor: string;
  visitas: number;
  servicos: string | null;
}
export interface Visit {
  id: string;
  pet: string;
  tutor: string;
  inicio: string;
  servico: string;
}
export interface Review extends Visit {
  atendimento: number;
  qualidade: number;
  comentario: string;
  criado_em: string;
}
export interface ReviewSuggestion {
  id: string;
  titulo: string;
  acao: string;
  total: number;
  tutores?: number;
  baixas?: number;
}

export interface ReviewStats {
  sugestoes: ReviewSuggestion[];
  atendimento: number | null;
  qualidade: number | null;
  revisar: number;
  meses: string[];
  dist_atendimento: number[];
  dist_servico: number[];
}
export function monthLabel(mes: string) {
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(mes + '-01T12:00:00Z'));
  return formatted[0].toUpperCase() + formatted.slice(1);
}
export function scores(report: Report) {
  return (
    report.notas ??
    criteria.flatMap((c) => {
      const nota = report[c.key];
      return nota ? [{ nome: c.label, nota }] : [];
    })
  );
}
export interface Report extends Partial<Ratings> {
  mes?: string | null;
  notas?: Criterion[] | null;
  lembrete?: string | null;
  id: string;
  inicio: string;
  pet: string;
  tutor: string;
  servico: string;
  humor: string | null;
  quantidade: number;
  observacoes: string;
}
export interface Message {
  id: string;
  contato?: string;
  momento: '' | 'vespera' | '3h';
  tipo: string;
  texto: string;
  criado_em: string;
  destinatario: string;
  enviar_em: string;
  futura: boolean;
  erro?: string;
  estado: string;
}
export interface Panel {
  conviteAvaliacao?: Visit;
  avaliacoesPendentes?: number;
  criterios?: string[];
  whatsapp?: { agendador: boolean; imediato: boolean; teste: boolean; pendentes: number };
  pets: Pet[];
  tutores: Contact[];
  servicos: Service[];
  agenda: Booking[];
}

export function localDay(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(now);
}

export function age(birth?: string) {
  if (!birth) return 'Idade não informada';
  const [year, month, day] = birth.split('-').map(Number);
  const [y, m, d] = localDay().split('-').map(Number);
  const months = (y - year) * 12 + m - month - Number(d < day);
  const years = Math.floor(months / 12);
  if (months < 0) return 'Data inválida';
  if (months === 0) return 'Menos de um mês';
  const parts = [];
  if (years) parts.push(years === 1 ? '1 ano' : years + ' anos');
  if (months % 12) parts.push(months % 12 === 1 ? '1 mês' : (months % 12) + ' meses');
  return parts.join(' e ');
}

export async function compress(file: File, logo: boolean) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12000000)
    throw new Error('Selecione uma imagem JPG, PNG ou WebP de até 12 MB.');
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, (logo ? 240 : 960) / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d')!;
  if (!logo) {
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const result = canvas.toDataURL(logo ? 'image/png' : 'image/jpeg', 0.78);
  if (result.length >= 420000) throw new Error('Escolha uma foto com resolução menor.');
  return result;
}
