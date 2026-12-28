import { Component, Input, signal } from '@angular/core';

export interface Invitation {
  link: string;
  entrega: 'manual' | 'aceita' | 'falha';
}

@Component({
  selector: 'app-invitation',
  template: `
    <h2>Convite de administrador</h2>
    @switch (invite.entrega) {
      @case ('manual') {
        <p>Envio de e-mail desativado. Compartilhe o link apenas com a pessoa convidada.</p>
      }
      @case ('aceita') {
        <p>O serviço de e-mail aceitou o convite para envio.</p>
      }
      @case ('falha') {
        <p role="alert">O envio por e-mail falhou. Compartilhe o link abaixo.</p>
      }
    }
    <small>Uso único · Expira em 48 horas</small>
    <input
      #address
      aria-label="Link de ativação"
      readonly
      [value]="invite.link"
      (focus)="address.select()"
    />
    <button type="button" (click)="copy(address)">{{ feedback() }}</button>
  `,
  styles: ':host {display:grid;gap:14px;min-width:0}',
})
export class InvitationResult {
  @Input({ required: true }) invite!: Invitation;
  feedback = signal('Copiar convite');
  async copy(address: HTMLInputElement) {
    address.select();
    try {
      await navigator.clipboard.writeText(this.invite.link);
      this.feedback.set('Convite copiado');
    } catch {
      this.feedback.set('Link selecionado · use Ctrl+C');
    }
  }
}
