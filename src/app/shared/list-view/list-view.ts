import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import type { ReviewStats } from '../../core/model';
import { LucideChevronLeft, LucideChevronRight, LucideSearch, LucideX } from '@lucide/angular';

export type PageLoader<T> = (
  page: number,
  size: number,
  query: string,
  signal: AbortSignal,
) => Promise<{ items: T[]; total: number; resumo?: ReviewStats }>;

function simple(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

@Component({
  selector: 'app-list',
  imports: [LucideSearch, LucideX, LucideChevronLeft, LucideChevronRight],
  templateUrl: './list-view.html',
  styleUrl: './list-view.css',
})
export class ListView<T> {
  readonly label = input.required<string>();
  readonly placeholder = input.required<string>();
  readonly size = input(10); // Zero mantém uma lista única, com busca.
  readonly items = input<readonly T[]>([]);
  readonly describe = input<(item: T) => unknown[]>();
  readonly load = input<PageLoader<T>>();
  readonly version = input<unknown>();
  readonly page = signal(1);
  readonly query = signal('');
  private readonly host = inject(ElementRef<HTMLElement>);

  private readonly filtered = computed(() => {
    const keys = simple(this.query())
      .split(/[\s()+.-]+/)
      .filter(Boolean);
    const describe = this.describe();
    if (!keys.length || !describe) return this.items();
    return this.items().filter((item) => {
      const text = simple(describe(item).join(' '));
      return keys.every((key) => text.includes(key));
    });
  });
  readonly remote = resource({
    params: () => {
      const load = this.load();
      return load
        ? {
            load,
            page: this.page(),
            size: this.size(),
            query: this.query().trim(),
            version: this.version(),
          }
        : undefined;
    },
    loader: async ({ params, abortSignal }) => {
      if (params.query) await new Promise<void>((resolve) => setTimeout(resolve, 220));
      abortSignal.throwIfAborted();
      return params.load(params.page, params.size, params.query, abortSignal);
    },
  });
  private readonly result = computed(() =>
    this.remote.hasValue() ? this.remote.value() : undefined,
  );
  readonly summary = computed(() => this.result()?.resumo);
  readonly total = computed(() =>
    this.load() ? (this.result()?.total ?? 0) : this.filtered().length,
  );
  readonly pageCount = computed(() =>
    this.size() ? Math.max(1, Math.ceil(this.total() / this.size())) : 1,
  );
  readonly start = computed(() => (this.page() - 1) * this.size());
  readonly rows = computed(() => {
    if (this.load()) return this.result()?.items ?? [];
    if (!this.size()) return this.filtered();
    return this.filtered().slice(this.start(), this.start() + this.size());
  });
  readonly numbers = computed(() => {
    const last = this.pageCount(),
      page = this.page();
    if (last <= 5) return Array.from({ length: last }, (_, i) => i + 1);
    const center = Math.min(last - 2, Math.max(3, page));
    return [
      1,
      ...(center > 3 ? [0] : []),
      center - 1,
      center,
      center + 1,
      ...(center < last - 2 ? [0] : []),
      last,
    ];
  });

  constructor() {
    // Se o último item da página for excluído, volte à última página válida.
    effect(() => {
      if (this.load() && !this.result()) return;
      if (this.page() > this.pageCount()) this.page.set(this.pageCount());
    });
  }
  search(value: string) {
    this.query.set(value);
    this.page.set(1);
  }
  change(page: number) {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    const root = this.host.nativeElement;
    if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' });
  }
}
