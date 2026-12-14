import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-root',
  imports: [],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly checking = signal(false);
  protected readonly message = signal('Verifique se a API consegue consultar a agenda.');

  protected async checkConnection() {
    this.checking.set(true);
    this.message.set('Consultando a agenda…');
    try {
      const response = await fetch('/api/status', { cache: 'no-store' });
      if (response.headers.get('content-type')?.includes('application/json')) {
        const result = await response.json();
        if (response.ok && result.ready === true) {
          this.message.set('Conexão confirmada. A tabela de agendamentos está acessível.');
          return;
        }
      }
      this.message.set('Consulta indisponível. Confira a configuração da API e do banco.');
    } catch {
      this.message.set('Falha de conexão. Verifique sua rede e tente novamente.');
    } finally {
      this.checking.set(false);
    }
  }
}
