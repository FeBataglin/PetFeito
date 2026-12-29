import { Component, ChangeDetectorRef, inject, viewChild } from '@angular/core';
import { ListView } from '../../shared/list-view/list-view';
import { PasswordRecovery, recoveryToken } from '../auth/password-recovery/password-recovery';
import { FormsModule } from '@angular/forms';
import {
  LucidePawPrint,
  LucideStore,
  LucideLayoutDashboard,
  LucideCalendarDays,
  LucideCalendarCheck,
  LucideCalendarX,
  LucideChevronRight,
  LucideUsers,
  LucideRefreshCw,
  LucideCircleCheck,
  LucideExternalLink,
  LucideArrowRight,
  LucideCircleAlert,
  LucidePlus,
  LucideX,
  LucideLogOut,
  LucideEye,
  LucideEyeOff,
} from '@lucide/angular';
import { Invitation, InvitationResult } from '../auth/invitation/invitation';

import {
  Store,
  StoreRow,
  dashboard,
  status,
  matches,
  demoSlug,
  situations,
  actionFilters,
} from './master-overview';

interface Overview {
  logado: boolean;
  hoje?: string;
  lojas?: Store[];
}
const emptyStore = () => ({ nome: '', slug: '', responsavel: '', email: '', whatsapp: '' });

@Component({
  selector: 'app-root',
  imports: [
    FormsModule,
    PasswordRecovery,
    InvitationResult,
    LucidePawPrint,
    LucideStore,
    LucideLayoutDashboard,
    LucideCalendarDays,
    LucideCalendarCheck,
    LucideCalendarX,
    LucideChevronRight,
    LucideUsers,
    LucideRefreshCw,
    LucideCircleCheck,
    LucideExternalLink,
    LucideArrowRight,
    LucideCircleAlert,
    LucidePlus,
    LucideX,
    LucideLogOut,
    ListView,
    LucideEye,
    LucideEyeOff,
  ],
  templateUrl: './master.html',
  styleUrls: [
    './master.css',
    './master-dashboard.css',
    './master-stores.css',
    './master-chart.css',
  ],
})
export class Master {
  readonly resetLink = recoveryToken();
  recovering = this.resetLink !== null;
  forgotPassword() {
    this.error = '';
    this.password = this.confirmPassword = '';
    this.visible = false;
    this.recovering = true;
  }
  backToLogin() {
    if (this.resetLink !== null) location.reload();
    else this.recovering = false;
  }
  private cd = inject(ChangeDetectorRef);
  activation = new URLSearchParams(location.hash.slice(1)).get('ativar') || '';
  email = '';
  password = '';
  confirmPassword = '';
  visible = false;
  logged = false;
  loaded = false;
  busy = false;
  error = '';
  filter = '';
  readonly storeFields = (s: Store) => [
    s.nome,
    s.slug,
    s.responsavel,
    s.email,
    s.whatsapp,
    this.status(s),
  ];
  private readonly storeList = viewChild<ListView<StoreRow>>('storeList');
  private stores: Store[] = [];
  private today = '2000-01-01';
  readonly demoSlug = demoSlug;
  readonly status = status;
  readonly filterOptions = [...new Set([...situations, ...actionFilters.map((a) => a.label)])];
  readonly format = new Intl.NumberFormat('pt-BR');
  readonly dateFormat = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  });
  readonly dateLabel = (date: string) => this.dateFormat.format(new Date(date));
  readonly initials = (s: Store) =>
    s.nome
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((n) => n[0])
      .join('')
      .toUpperCase();
  directory = false;
  includeDemo = false;
  days = 30;
  panel = dashboard([], this.today, this.days, false);
  point?: (typeof this.panel.chart)[number];
  draft = emptyStore();
  selected?: StoreRow;
  result?: Invitation;
  dialog: 'new' | 'status' | 'resend' | 'link' | 'details' | null = null;

  constructor() {
    if (this.recovering) {
      document.title = 'PetFeito · Recuperar senha';
      return;
    }
    document.title = 'PetFeito · Plataforma';
    this.run(() => this.refresh());
  }
  get filtered() {
    return this.panel.portfolio.filter((s) => matches(s, this.filter));
  }
  get split() {
    return this.point ?? this.panel.current;
  }
  difference(now: number, previous: number) {
    const n = now - previous;
    return n === 0
      ? 'Mesmo volume'
      : this.format.format(Math.abs(n)) + (n > 0 ? ' a mais' : ' a menos');
  }
  navigate(directory: boolean, filter = '') {
    this.filter = filter;
    this.directory = directory;
    this.point = undefined;
    this.storeList()?.search('');
    window.scrollTo(0, 0);
  }
  updatePanel() {
    this.point = undefined;
    this.panel = dashboard(this.stores, this.today, this.days, this.includeDemo);
    this.storeList()?.page.set(1);
  }
  reload() {
    this.run(() => this.refresh());
  }

  private async request<T>(payload?: unknown): Promise<T> {
    const response = await fetch('/api/master', {
      method: payload ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = await response.json();
    if (response.status === 401) {
      this.logged = false;
      this.stores = [];
      this.updatePanel();
      this.close();
    }
    if (!response.ok) throw new Error(data.error || 'Tente novamente.');
    return data;
  }
  private async refresh() {
    const data = await this.request<Overview>();
    this.logged = data.logado;
    this.stores = data.lojas || [];
    if (data.hoje) this.today = data.hoje;
    this.updatePanel();
  }
  private async run(work: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      await work();
    } catch (e) {
      this.error = e instanceof Error ? e.message : 'Falha de conexão.';
    } finally {
      this.busy = false;
      this.loaded = true;
      this.cd.markForCheck();
    }
  }
  login() {
    if (this.activation && this.password !== this.confirmPassword) {
      this.error = 'As senhas não coincidem.';
      return;
    }
    this.run(async () => {
      await this.request({
        op: 'entrar',
        email: this.email,
        senha: this.password,
        ativacao: this.activation,
      });
      this.password = this.confirmPassword = this.activation = '';
      history.replaceState(null, '', '/master');
      await this.refresh();
    });
  }
  logout() {
    this.run(async () => {
      await this.request({ op: 'sair' });
      location.replace('/master');
    });
  }
  open(dialog: 'new' | 'status' | 'resend' | 'details', store?: StoreRow) {
    this.error = '';
    this.selected = store;
    this.draft = emptyStore();
    if (dialog === 'new' && store) {
      this.draft.slug = store.slug;
      this.draft.nome = store.nome;
    }
    this.dialog = dialog;
  }
  onBackdrop(event: MouseEvent) {
    if (!this.busy && event.target === event.currentTarget) this.close();
  }
  close() {
    this.dialog = null;
    this.selected = undefined;
    this.result = undefined;
    this.error = '';
  }
  save() {
    this.run(async () => {
      if (this.dialog === 'status' && this.selected) {
        await this.request({
          op: this.selected.suspensa ? 'reativar' : 'suspender',
          slug: this.selected.slug,
        });
        this.close();
      } else {
        this.result = await this.request<Invitation>(
          this.dialog === 'new'
            ? { op: 'criar', ...this.draft }
            : { op: 'reenviar', slug: this.selected?.slug },
        );
        this.dialog = 'link';
        this.filter = '';
        if (this.draft.slug === demoSlug) this.includeDemo = true;
        this.storeList()?.search('');
      }
      await this.refresh();
    });
  }
}
