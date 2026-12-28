import { Component, Input, Output, EventEmitter } from '@angular/core';
import { LucideCalendarDays } from '@lucide/angular';

@Component({
  selector: 'app-date',
  imports: [LucideCalendarDays],
  template: `
    <input
      #entry
      type="text"
      inputmode="numeric"
      [attr.aria-label]="label"
      placeholder="DD/MM/AAAA"
      maxlength="10"
      [required]="required"
      [disabled]="disabled"
      [value]="display"
      (input)="typeDate(entry)"
      (change)="commit(entry)"
      (keydown.enter)="$event.preventDefault(); commit(entry)"
    />
    <input
      #picker
      type="date"
      class="picker"
      tabindex="-1"
      aria-hidden="true"
      [value]="value || ''"
      [min]="min"
      [max]="max"
      [disabled]="disabled"
      (change)="pick(picker.value, entry)"
    />
    <button
      type="button"
      class="link"
      [attr.aria-label]="'Abrir calendário de ' + label"
      [disabled]="disabled"
      (click)="openPicker(picker)"
    >
      <svg lucideCalendarDays></svg>
    </button>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      min-width: 0;
    }
    input {
      padding-right: 38px;
      font-variant-numeric: tabular-nums;
    }
    .picker {
      position: absolute;
      inset: 0;
      opacity: 0;
      pointer-events: none;
      width: 100%;
    }
    button.link {
      position: absolute;
      right: 1px;
      top: 1px;
      bottom: 1px;
      padding: 7px;
    }
    svg {
      width: 17px;
      height: 17px;
    }
  `,
})
export class DateField {
  @Input() label = 'Data';
  @Input() value?: string;
  @Input() min = '';
  @Input() max = '';
  @Input() required = false;
  @Input() disabled = false;
  @Output() chosen = new EventEmitter<string>();

  get display() {
    return this.value?.split('-').reverse().join('/') || '';
  }

  openPicker(picker: HTMLInputElement) {
    if (typeof picker.showPicker === 'function') picker.showPicker();
    else picker.click();
  }

  typeDate(entry: HTMLInputElement) {
    entry.setCustomValidity('');
    const digits = entry.value.replace(/\D/g, '').slice(0, 8);
    entry.value = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
      .filter(Boolean)
      .join('/');
  }

  commit(entry: HTMLInputElement) {
    const iso = entry.value.split('/').reverse().join('-');
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
      Number.isFinite(Date.parse(iso)) &&
      new Date(iso).toISOString().slice(0, 10) === iso &&
      (!this.min || iso >= this.min) &&
      (!this.max || iso <= this.max);
    if (!valid && (this.required || iso)) {
      entry.setCustomValidity('Informe uma data válida no formato DD/MM/AAAA.');
      entry.reportValidity();
      return;
    }
    this.pick(iso, entry);
  }

  pick(iso: string, entry: HTMLInputElement) {
    if (!iso && this.required) return;
    entry.setCustomValidity('');
    entry.value = iso.split('-').reverse().join('/');
    if (iso !== (this.value || '')) this.chosen.emit(iso);
  }
}
