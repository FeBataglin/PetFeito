import { Component, Input, OnInit, output, signal } from '@angular/core';
import { LucideBell, LucideBellRing, LucideSend, LucideMail, LucideX } from '@lucide/angular';
import { deviceSubscription, isIos, standalone } from '../../core/pwa';

interface Preferences {
  ativo: boolean;
  chave: string | null;
  email: boolean;
  emailDisponivel: boolean;
  emailTeste: boolean;
  expirou?: boolean;
}
@Component({
  selector: 'app-notifications',
  imports: [LucideBell, LucideBellRing, LucideMail, LucideSend, LucideX],
  templateUrl: './notifications.html',
  styleUrl: './notifications.css',
})
export class Notifications implements OnInit {
  @Input({ required: true }) accountKey!: string;
  @Input({ required: true }) request!: <T>(data: unknown) => Promise<T>;
  @Input() compact = false;
  readonly preferences = signal<Preferences | null>(null);
  readonly busy = signal(false);
  readonly notice = output<string>();
  readonly problem = signal('');
  readonly hidden = signal(false);
  readonly help = !window.isSecureContext
    ? 'Abra o PetFeito por HTTPS para ativar notificações.'
    : isIos && !standalone()
      ? 'No Safari, toque em Compartilhar e em Adicionar à Tela de Início. Abra o PetFeito pelo ícone para ativar os lembretes.'
      : !('Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window)
        ? 'Este navegador não oferece notificações push. Experimente outro navegador ou use o e-mail.'
        : '';
  readonly denied = signal('Notification' in window && Notification.permission === 'denied');
  private device: PushSubscription | null = null;

  get pushHelp() {
    if (this.help) return this.help;
    if (this.denied())
      return 'Permita as notificações nas configurações do site e recarregue a página.';
    return this.preferences()?.chave ? '' : 'Notificações indisponíveis no momento.';
  }

  get dismissKey() {
    return 'petfeito.lembretes.' + this.accountKey;
  }

  ngOnInit() {
    if (this.compact && this.dismissed()) {
      this.hidden.set(true);
      return;
    }
    this.load();
  }
  private dismissed() {
    try {
      return !!localStorage.getItem(this.dismissKey);
    } catch {
      return false;
    }
  }
  dismiss() {
    try {
      localStorage.setItem(this.dismissKey, '1');
    } catch {
      /* Navegação privada. */
    }
    this.hidden.set(true);
  }
  load() {
    this.run(async () => {
      this.device = await deviceSubscription();
      const prefs = await this.update('consultar');
      if (this.compact && (prefs.ativo || this.denied())) this.hidden.set(true);
    });
  }
  private async update(acao: string, extra: object = {}) {
    const prefs = await this.request<Preferences>({
      acao,
      endpoint: this.device?.endpoint,
      ...extra,
    });
    this.preferences.set(prefs);
    return prefs;
  }
  private async run(work: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.problem.set('');
    try {
      await work();
    } catch (error) {
      this.problem.set(
        error instanceof DOMException
          ? 'O navegador não conseguiu ativar as notificações. Confira as permissões e a conexão.'
          : error instanceof Error
            ? error.message
            : 'Não foi possível concluir. Tente novamente.',
      );
    } finally {
      this.busy.set(false);
    }
  }
  private async allow() {
    const permission = await Notification.requestPermission();
    this.denied.set(permission === 'denied');
    if (permission !== 'granted')
      throw new Error('A permissão para notificações não foi concedida.');
    await navigator.serviceWorker.register('/sw.js');
    return navigator.serviceWorker.ready;
  }
  enable() {
    this.run(async () => {
      const registration = await this.allow();
      this.device =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: this.preferences()!.chave!,
        }));
      await this.update('ativar', { keys: this.device.toJSON().keys });
      this.notice.emit('Notificações ativadas. Envie um teste para conferir.');
    });
  }
  disable() {
    this.run(async () => {
      // Outras lojas do mesmo navegador podem compartilhar a inscrição.
      await this.update('desativar');
      this.notice.emit('Notificações desta loja desativadas neste dispositivo.');
    });
  }
  test() {
    this.run(async () => {
      const reply = await this.request<{ expirou?: boolean }>({
        acao: 'testar',
        endpoint: this.device?.endpoint,
      });
      if (reply.expirou) {
        await this.device?.unsubscribe();
        this.device = null;
        await this.update('consultar');
        throw new Error('Inscrição expirada. Ative as notificações novamente.');
      }
      this.notice.emit('Teste enviado. Confira as notificações do aparelho.');
    });
  }
  preview() {
    this.run(async () => {
      const registration = await this.allow();
      await registration.showNotification('PetFeito · Exemplo de lembrete', {
        body: 'Banho de Pipoca amanhã às 10h. Este é um exemplo.',
        icon: '/marca/petfeito-192.png',
        data: { url: location.pathname },
      });
      this.notice.emit('Exemplo exibido apenas neste aparelho.');
    });
  }
  toggleEmail() {
    this.run(async () => {
      const prefs = await this.update('email', { ativo: !this.preferences()?.email });
      this.notice.emit(
        prefs.email && prefs.emailTeste
          ? 'Preferência salva. O envio ainda está em fase de testes.'
          : prefs.email
            ? 'Lembretes por e-mail ativados.'
            : 'Lembretes por e-mail desativados.',
      );
    });
  }
}
