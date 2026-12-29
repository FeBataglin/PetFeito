import { Component, signal } from '@angular/core';
import { LucideDownload } from '@lucide/angular';
import { installPrompt, isIos, standalone } from '../../core/pwa';

@Component({
  selector: 'app-install',
  imports: [LucideDownload],
  template: `
    @if (!standalone()) {
      <section class="card" aria-label="Instalação do PetFeito">
        <img src="/marca/petfeito-192.png" width="44" height="44" alt="" />
        <div>
          <h2>PetFeito na tela inicial</h2>
          <small>Abra o PetFeito direto pelo ícone no seu dispositivo.</small>
        </div>
        @if (prompt()) {
          <button class="outline" (click)="install()" [disabled]="busy()">
            <svg lucideDownload></svg>Instalar
          </button>
        } @else {
          <button class="outline" (click)="guide.set(!guide())" [attr.aria-expanded]="guide()">
            <svg lucideDownload></svg>{{ guide() ? 'Fechar instruções' : 'Como instalar' }}
          </button>
          @if (guide()) {
            <p>
              {{
                ios
                  ? 'No Safari, toque em Compartilhar e escolha “Adicionar à Tela de Início”.'
                  : 'No menu do navegador, escolha “Instalar PetFeito” ou “Adicionar à tela inicial”, se disponível.'
              }}
            </p>
          }
        }
      </section>
    }
  `,
  styles: [
    `
      :host {
        display: contents;
      }
      section {
        max-width: 680px;
        display: grid;
        grid-template-columns: 44px 1fr auto;
        align-items: center;
        gap: 14px;
      }
      img {
        border-radius: 12px;
      }
      h2 {
        font-size: 1rem;
        margin-bottom: 3px;
      }
      button {
        font-size: 0.9rem;
      }
      p {
        grid-column: 1/-1;
        border-top: 1px solid var(--line);
        padding-top: 14px;
        font-size: 0.9rem;
      }
      @media (max-width: 600px) {
        section {
          grid-template-columns: 44px 1fr;
        }
        button {
          grid-column: 1/-1;
        }
      }
    `,
  ],
})
export class Install {
  readonly prompt = installPrompt;
  readonly standalone = standalone;
  readonly ios = isIos;
  readonly guide = signal(false);
  readonly busy = signal(false);

  async install() {
    const event = this.prompt();
    if (!event || this.busy()) return;
    this.busy.set(true);
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === 'accepted') standalone.set(true);
    } catch {
      this.guide.set(true);
    } finally {
      installPrompt.set(null);
      this.busy.set(false);
    }
  }
}
