import { Component, Input, Output, EventEmitter, inject, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideEye,
  LucideEyeOff,
  LucideMailCheck,
  LucideCircleCheck,
  LucideArrowLeft,
} from '@lucide/angular';

export function recoveryToken() {
  if (!location.hash.startsWith('#redefinir=')) return null;
  const token = location.hash.slice('#redefinir='.length);
  history.replaceState(null, '', location.pathname);
  return token;
}

@Component({
  selector: 'app-password-recovery',
  imports: [
    FormsModule,
    LucideEye,
    LucideEyeOff,
    LucideMailCheck,
    LucideCircleCheck,
    LucideArrowLeft,
  ],
  templateUrl: './password-recovery.html',
  styles: `
    h1 {
      margin-bottom: 8px;
    }
    .field {
      margin-top: -13px;
      position: relative;
      display: block;
    }
    .field input {
      padding-right: 46px;
    }
    .field button {
      position: absolute;
      top: 50%;
      right: 5px;
      transform: translateY(-50%);
    }
    .icon {
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      border-radius: 18px;
      background: #def5e9;
      color: #184b37;
    }
    .icon svg {
      width: 30px;
      height: 30px;
    }
    strong {
      overflow-wrap: anywhere;
    }
    .scope {
      font-size: 0.82rem;
      margin-top: 4px;
    }
    .hint {
      padding: 13px 14px;
      border-radius: 12px;
      background: color-mix(in srgb, var(--primary) 7%, var(--panel));
    }
  `,
})
export class PasswordRecovery {
  @Input({ required: true }) profile!: 'master' | 'admin' | 'tutor';
  @Input() slug = '';
  @Input() email = '';
  @Input() token: string | null = null;
  @Output() back = new EventEmitter<void>();
  private cd = inject(ChangeDetectorRef);
  busy = false;
  maskedEmail = '';
  changed = false;
  invalid = false;
  error = '';
  password = '';
  confirmation = '';
  visible = false;
  showConfirm = false;

  again() {
    this.token = null;
    this.maskedEmail = '';
    this.invalid = this.visible = this.showConfirm = false;
    this.password = this.confirmation = this.error = '';
  }

  async submit() {
    if (this.busy) return;
    this.error = '';
    const resetting = this.token !== null;
    if (resetting && this.password !== this.confirmation) {
      this.error = 'As senhas não coincidem.';
      return;
    }
    this.busy = true;
    try {
      const url = new URL(
        resetting ? '/api/redefinir-senha' : '/api/recuperar-senha',
        location.origin,
      );
      if (this.profile !== 'master') url.searchParams.set('loja', this.slug);
      const email = this.email.trim();
      const info = resetting ? { token: this.token, senha: this.password } : { email };
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...info, perfil: this.profile }),
      });
      const result = await response.json();
      if (!response.ok) {
        this.invalid = resetting && response.status === 400;
        this.error = result.error || 'Não foi possível concluir o pedido.';
      } else if (resetting) {
        this.again();
        this.changed = true;
      } else {
        const [local, domain] = email.split('@');
        const visible = Math.min(4, Math.floor(local.length / 2));
        this.maskedEmail = '******' + local.slice(local.length - visible) + '@' + domain;
      }
    } catch {
      this.error = 'Não foi possível conectar ao PetFeito. Tente novamente.';
    } finally {
      this.busy = false;
      this.cd.markForCheck();
    }
  }
}
