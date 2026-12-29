export interface Store {
  slug: string;
  nome: string;
  responsavel: string | null;
  email: string | null;
  whatsapp: string | null;
  suspensa: boolean;
  ativa: boolean;
  configurada: boolean;
  admins: number;
  tutores: number;
  pets: number;
  agendamentos: number;
  expira?: string;
  ultima: string | null;
  proxima: string | null;
  movimento: [diasAtras: number, concluidos: number, cancelados: number, abertos: number][];
}

export const demoSlug = 'petfeito-demo';
export const situations = ['Ativa', 'Aguardando ativação', 'Convite expirado', 'Suspensa'] as const;
export function status(store: Store) {
  if (store.suspensa) return 'Suspensa';
  if (store.ativa) return 'Ativa';
  if (store.expira && Date.parse(store.expira) <= Date.now()) return 'Convite expirado';
  return 'Aguardando ativação';
}

function emptyVolume() {
  return { total: 0, done: 0, open: 0, cancelled: 0 };
}

function add(
  volume: ReturnType<typeof emptyVolume>,
  done: number,
  cancelled: number,
  open: number,
) {
  volume.total += done + cancelled + open;
  volume.done += done;
  volume.cancelled += cancelled;
  volume.open += open;
}

function volumeOf(store: Store, days: number) {
  const volume = emptyVolume();
  let overdue = 0;
  for (const [offset, done, cancelled, open] of store.movimento) {
    if (offset >= 0 && offset < days) {
      add(volume, done, cancelled, open);
      if (offset > 0) overdue += open;
    }
  }
  return { ...store, ...volume, overdue };
}
export type StoreRow = ReturnType<typeof volumeOf>;

export const actionFilters = [
  { label: 'Sem responsável', check: (s: StoreRow) => !s.suspensa && !s.email },
  { label: 'Convite expirado', check: (s: StoreRow) => status(s) === 'Convite expirado' },
  {
    label: 'Configuração pendente',
    check: (s: StoreRow) => status(s) === 'Ativa' && !s.configurada,
  },
  {
    label: 'Sem agendamentos no período',
    check: (s: StoreRow) => status(s) === 'Ativa' && s.configurada && !s.total,
  },
  {
    label: 'Mais de 50% de cancelamentos',
    check: (s: StoreRow) => status(s) === 'Ativa' && s.cancelled > s.total / 2,
  },
  {
    label: 'Dias anteriores em aberto',
    check: (s: StoreRow) => status(s) === 'Ativa' && s.overdue > 0,
  },
];

export function matches(store: StoreRow, filter: string) {
  if (!filter) return true;
  const rule = actionFilters.find((r) => r.label === filter);
  return rule ? rule.check(store) : status(store) === filter;
}

export function dashboard(stores: Store[], today: string, days: number, includeDemo: boolean) {
  const rows = stores.map((s) => volumeOf(s, days));
  const portfolio = rows.filter((s) => includeDemo || s.slug !== demoSlug);
  const fmt = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  });
  const base = Date.parse(today + 'T12:00:00Z');
  const date = (offset: number) => fmt.format(base - offset * 86400000);
  const step = days === 90 ? 6 : 1;
  const chart = Array.from({ length: days / step }, (_, i) => {
    const start = days - 1 - i * step;
    const label = date(start);
    return {
      ...emptyVolume(),
      label,
      range: step === 1 ? label : label + ' a ' + date(start - step + 1),
    };
  });
  const current = emptyVolume(),
    previous = emptyVolume();
  for (const store of portfolio) {
    for (const [offset, done, cancelled, open] of store.movimento) {
      if (offset < 0 || offset >= 2 * days) continue;
      if (offset >= days) add(previous, done, cancelled, open);
      else {
        add(current, done, cancelled, open);
        add(chart[Math.floor((days - 1 - offset) / step)], done, cancelled, open);
      }
    }
  }
  const max = Math.max(1, ...chart.map((b) => b.total));
  const tick = Math.ceil(max / 4);
  const counts = situations.map((label) => ({
    label,
    count: portfolio.filter((s) => status(s) === label).length,
  }));
  const colors = ['#127b65', '#f1b052', '#d8645c', '#a5afbb'];
  let cumulative = 0;
  const stops = counts.map(({ count }, i) => {
    const start = cumulative;
    cumulative += (count * 100) / Math.max(1, portfolio.length);
    return `${colors[i]} ${start}% ${cumulative}%`;
  });
  const actions = actionFilters
    .map(({ label, check }) => ({ label, count: portfolio.filter(check).length }))
    .filter((a) => a.count);
  const top = portfolio
    .filter((s) => s.total)
    .sort((a, b) => b.total - a.total || b.done - a.done)
    .slice(0, 5);
  return {
    portfolio,
    counts,
    actions,
    top,
    chart,
    current,
    previous,
    colors,
    ring: portfolio.length ? 'conic-gradient(' + stops.join(',') + ')' : '#eef2f1',
    active: counts[0].count,
    tutores: portfolio.reduce((sum, s) => sum + s.tutores, 0),
    pets: portfolio.reduce((sum, s) => sum + s.pets, 0),
    range: date(days - 1) + ' a ' + date(0),
    lastRange: date(days * 2 - 1) + ' a ' + date(days),
    ticks: [4 * tick, 3 * tick, 2 * tick, tick, 0],
    limit: 4 * tick,
    hasDemo: rows.some((s) => s.slug === demoSlug),
  };
}
