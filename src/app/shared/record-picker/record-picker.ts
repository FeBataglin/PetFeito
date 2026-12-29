import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideChevronDown, LucideCheck } from '@lucide/angular';
import { ListView } from '../list-view/list-view';
import { Contact, Pet } from '../../core/model';

type RecordOption = Contact | Pet;

@Component({
  selector: 'app-record-picker',
  imports: [FormsModule, ListView, LucideChevronDown, LucideCheck],
  template: `
    @if (items.length <= 8 || locked) {
      <label
        >{{ label }}
        <select
          [name]="name"
          [attr.name]="name"
          [ngModel]="value"
          (ngModelChange)="picked.emit($event)"
          [disabled]="disabled || locked"
          required
        >
          <option value="">Selecione o {{ name }}</option>
          @for (item of visibleOptions; track item.id) {
            <option [value]="item.id">{{ caption(item) }}</option>
          }
        </select>
      </label>
    } @else {
      <div class="picker" (keydown.escape)="dismiss($event, trigger)">
        <span>{{ label }}</span>
        <button
          class="outline select"
          type="button"
          #trigger
          [disabled]="disabled"
          [attr.aria-label]="label + ' · ' + summary"
          [attr.aria-expanded]="open"
          (click)="open = !open"
        >
          <span>{{ summary }}</span><svg lucideChevronDown></svg>
        </button>
        @if (open) {
          <app-list
            #options
            [label]="name"
            [placeholder]="name === 'tutor' ? 'Buscar tutor ou WhatsApp' : 'Buscar pet ou espécie'"
            [items]="items"
            [describe]="fields"
            [size]="5"
          >
            <div>
              @for (item of options.rows(); track item.id) {
                <button
                  type="button"
                  class="link option"
                  [attr.aria-pressed]="item.id === value"
                  (click)="open = false; picked.emit(item.id!); trigger.focus()"
                >
                  <span>{{ caption(item) }}</span>
                  @if (value === item.id) {
                    <svg lucideCheck></svg>
                  }
                </button>
              }
            </div>
          </app-list>
        }
      </div>
    }
  `,
  styles: `
    :host,
    .picker {
      display: grid;
      min-width: 0;
      grid-template-columns: minmax(0, 1fr);
    }
    .picker {
      gap: 7px;
      font-size: 0.9rem;
      font-weight: 600;
    }
    button.select,
    button.option {
      justify-content: space-between;
      text-align: left;
      overflow-wrap: anywhere;
    }
    button.select {
      padding: 11px 12px;
      font-size: 1rem;
      font-weight: 450;
    }
    button.option {
      width: 100%;
      font-weight: 500;
      padding: 12px 8px;
    }
    button.option[aria-pressed='true'] {
      background: color-mix(in srgb, var(--primary) 10%, var(--panel));
    }
    app-list {
      padding: 10px;
      border: 1px solid var(--line);
      border-radius: 12px;
    }
  `,
})
export class RecordPicker {
  @Input({ required: true }) items: RecordOption[] = [];
  @Input({ required: true }) name!: 'pet' | 'tutor';
  @Input() value = '';
  @Input() disabled = false;
  @Input() locked = false;
  @Output() picked = new EventEmitter<string>();
  open = false;
  get label() {
    return this.name === 'pet' ? 'Pet' : 'Tutor';
  }
  get visibleOptions() {
    return this.locked ? this.items.filter((item) => item.id === this.value) : this.items;
  }
  get summary() {
    const item = this.items.find((item) => item.id === this.value);
    return item ? this.caption(item) : 'Selecione o ' + this.name;
  }
  caption(item: RecordOption) {
    return item.nome + ' · ' + ('whatsapp' in item ? '+' + item.whatsapp : item.especie);
  }
  readonly fields = (item: RecordOption) =>
    'whatsapp' in item ? [item.nome, item.whatsapp, item.email] : [item.nome, item.especie];
  dismiss(event: Event, trigger: HTMLButtonElement) {
    if (!this.open) return;
    event.stopPropagation();
    this.open = false;
    trigger.focus();
  }
}
