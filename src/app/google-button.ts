import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  Output,
  EventEmitter,
  ViewChild,
  signal,
} from '@angular/core';

interface SignIn {
  initialize(options: {
    client_id: string;
    callback: (response: { credential: string }) => void;
    auto_select: boolean;
  }): void;
  renderButton(container: HTMLElement, options: Record<string, string | number>): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: SignIn } };
  }
}

@Component({
  selector: 'app-google-button',
  template: `
    <div #container></div>
    @if (failed()) {
      <small>Não foi possível carregar o login do Google.</small>
      <button type="button" class="link" (click)="load()">Tentar novamente</button>
    }
  `,
  styles: ':host {display:grid;justify-items:center;min-width:0}',
})
export class GoogleButton implements AfterViewInit {
  @Input({ required: true }) clientId!: string;
  @Output() credential = new EventEmitter<string>();
  @ViewChild('container') container!: ElementRef<HTMLElement>;
  failed = signal(false);

  ngAfterViewInit() {
    this.load();
  }

  load() {
    this.failed.set(false);
    if (window.google?.accounts?.id) return this.render();
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => this.render();
    script.onerror = () => {
      script.remove();
      this.failed.set(true);
    };
    document.head.appendChild(script);
  }

  private render() {
    const node = this.container.nativeElement;
    if (!node.isConnected) return;
    const id = window.google?.accounts?.id;
    if (!id) return this.failed.set(true);
    id.initialize({
      client_id: this.clientId,
      auto_select: false,
      callback: ({ credential }) => {
        if (node.isConnected) this.credential.emit(credential);
      },
    });
    id.renderButton(node, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      locale: 'pt-BR',
    });
  }
}
