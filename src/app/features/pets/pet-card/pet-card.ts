import { Component, Input, Output, EventEmitter } from '@angular/core';
import {
  LucidePawPrint,
  LucideCalendarPlus,
  LucideUserRound,
  LucideTrash2,
  LucideCalendarDays,
  LucideTriangleAlert,
} from '@lucide/angular';
import { Pet, age } from '../../../core/model';

@Component({
  selector: 'app-pet-card',
  imports: [
    LucidePawPrint,
    LucideCalendarPlus,
    LucideUserRound,
    LucideTrash2,
    LucideCalendarDays,
    LucideTriangleAlert,
  ],
  templateUrl: './pet-card.html',
  styleUrl: './pet-card.css',
})
export class PetCard {
  @Input({ required: true }) pet!: Pet;
  @Input() photo = '';
  @Input() admin = false;
  @Input() busy = false;
  @Output() edit = new EventEmitter<void>();
  @Output() schedule = new EventEmitter<void>();
  @Output() remove = new EventEmitter<void>();
  readonly age = age;
  readonly weight = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
}
