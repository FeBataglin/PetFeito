import { Component, Input, output } from '@angular/core';
import { Service } from '../../core/model';
import { ListView } from '../../shared/list-view/list-view';
@Component({ selector: 'app-services', imports: [ListView], templateUrl: './services.html' })
export class Services {
  @Input({ required: true }) items: Service[] = [];
  readonly edit = output<Service>();
  readonly serviceFields = (s: Service) => [
    s.nome,
    s.minutos + ' min',
    s.ativo ? 'Ativo' : 'Inativo',
  ];
}
