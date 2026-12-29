import { Component, DestroyRef, Input, inject, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideBell, LucideMail, LucideRefreshCw, LucideSend } from '@lucide/angular';
import { Contact } from '../../core/model';
import { ListView, PageLoader } from '../../shared/list-view/list-view';

export interface Campaign {
  tipo: 'aviso' | 'promocao';
  texto: string;
  todos: boolean;
  ids: string[];
  push: boolean;
  email: boolean;
}
export interface Published {
  quantidade: number;
  push: number;
  email: number;
}
export interface Message {
  id: string;
  tipo: Campaign['tipo'];
  destinatario: string;
  texto: string;
  criado_em: string;
  entregas?: { push?: string; email?: string };
}

function empty(): Campaign {
  return { tipo: 'aviso', texto: '', todos: false, ids: [], push: false, email: false };
}

@Component({
  selector: 'app-announcements',
  imports: [FormsModule, ListView, LucideBell, LucideMail, LucideRefreshCw, LucideSend],
  templateUrl: './announcements.html',
  styleUrl: './announcements.css',
})
export class Announcements {
  @Input({ required: true }) admin = false;
  @Input({ required: true }) contacts: Contact[] = [];
  @Input() channels?: { push: boolean; email: boolean };
  @Input({ required: true }) load!: PageLoader<Message>;
  @Input({ required: true }) publish!: (payload: Campaign) => Promise<Published>;
  readonly published = output<string>();
  readonly saving = signal(false);
  readonly error = signal('');
  readonly version = signal(0);
  readonly describe = (t: Contact) => [t.nome, t.email];
  readonly state: Record<string, string> = {
    pendente: 'Na fila',
    falha: 'Falhou',
    aceita: 'Aceito pelo serviço',
    parcial: 'Aceito em parte',
    ignorada: 'Ignorado',
  };
  private readonly history = viewChild<ListView<Message>>('history');
  private readonly recipients = viewChild<ListView<Contact>>('recipients');
  private readonly destroyRef = inject(DestroyRef);
  private readonly clock = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  });
  campaign = empty();
  get eligible() {
    return this.contacts.filter((t) => (this.campaign.tipo === 'aviso' ? t.avisos : t.promocoes));
  }
  get selection() {
    return this.eligible.filter((t) => this.campaign.todos || this.campaign.ids.includes(t.id));
  }
  get devices() {
    return this.selection.filter((t) => t.push).length;
  }
  get emails() {
    return this.selection.filter((t) => !t.email.toLowerCase().endsWith('.invalid')).length;
  }
  date(value: string) {
    return this.clock.format(new Date(value));
  }
  resetAudience() {
    this.campaign.ids = [];
    this.campaign.todos = false;
    this.campaign.email = this.campaign.push = false;
    this.recipients()?.search('');
  }
  toggle(id: string) {
    const ids = this.campaign.ids;
    this.campaign.ids = ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
    if (!this.devices) this.campaign.push = false;
    if (!this.emails) this.campaign.email = false;
  }
  refresh() {
    this.version.update((n) => n + 1);
  }
  async submit() {
    if (this.saving() || !this.selection.length || !this.campaign.texto.trim()) return;
    this.error.set('');
    this.saving.set(true);
    try {
      const result = await this.publish({
        ...this.campaign,
        push: this.campaign.push && this.devices > 0,
        email: this.campaign.email && this.emails > 0,
      });
      if (this.destroyRef.destroyed) return;
      this.campaign = empty();
      this.history()?.search('');
      this.recipients()?.search('');
      this.refresh();
      const quantity = result.quantidade === 1 ? '1 tutor' : result.quantidade + ' tutores';
      this.published.emit(`Comunicado publicado para ${quantity}.`);
      if (result.push || result.email) {
        const timer = setTimeout(() => this.refresh(), 2500);
        this.destroyRef.onDestroy(() => clearTimeout(timer));
      }
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Não foi possível publicar o comunicado.');
    } finally {
      this.saving.set(false);
    }
  }
}
