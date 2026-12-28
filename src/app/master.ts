import { Component, ChangeDetectorRef, inject, viewChild } from '@angular/core';
import { ListView } from './list-view';
import { FormsModule } from '@angular/forms';
import {
  LucidePawPrint,
  LucidePlus,
  LucideX,
  LucideLogOut,
  LucideEye,
  LucideEyeOff,
} from '@lucide/angular';
import { Invitation, InvitationResult } from './invitation';

interface Store {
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
}
interface Overview {
  logado: boolean;
  lojas?: Store[];
}
const emptyStore = () => ({ nome: '', slug: '', responsavel: '', email: '', whatsapp: '' });

@Component({
  selector: 'app-root',
  imports: [
    FormsModule,
    InvitationResult,
    LucidePawPrint,
    LucidePlus,
    LucideX,
    LucideLogOut,
    ListView,
    LucideEye,
    LucideEyeOff,
  ],
  templateUrl: './master.html',
  styleUrl: './master.css',
})
export class Master {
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
  private readonly storeList = viewChild<ListView<Store>>('storeList');
  stores: Store[] = [];
  draft = emptyStore();
  selected?: Store;
  result?: Invitation;
  dialog: 'new' | 'status' | 'resend' | 'link' | null = null;

  constructor() {
    document.title = 'PetFeito · Estabelecimentos';
    this.run(() => this.refresh());
  }
  status(store: Store) {
    if (store.suspensa) return 'Suspensa';
    if (store.ativa) return 'Ativa';
    if (store.expira && Date.parse(store.expira) < Date.now()) return 'Convite expirado';
    return 'Aguardando ativação';
  }
  get filtered() {
    return this.filter ? this.stores.filter((s) => this.status(s) === this.filter) : this.stores;
  }
  get active() {
    return this.stores.filter((s) => s.ativa && !s.suspensa).length;
  }
  get suspended() {
    return this.stores.filter((s) => s.suspensa).length;
  }
  get pending() {
    return this.stores.length - this.active - this.suspended;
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
      this.close();
    }
    if (!response.ok) throw new Error(data.error || 'Tente novamente.');
    return data;
  }
  private async refresh() {
    const data = await this.request<Overview>();
    this.logged = data.logado;
    this.stores = data.lojas || [];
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
  open(dialog: 'new' | 'status' | 'resend', store?: Store) {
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
        this.storeList()?.search('');
      }
      await this.refresh();
    });
  }
}
