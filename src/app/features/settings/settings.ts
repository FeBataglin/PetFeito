import { Component, Input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideUpload } from '@lucide/angular';
import { Shop } from '../../core/model';
import { ThemeEditor } from './theme-editor/theme-editor';
@Component({
  selector: 'app-settings',
  imports: [FormsModule, ThemeEditor, LucideUpload],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings {
  @Input({ required: true }) shop!: Shop;
  @Input({ required: true }) settings!: Shop;
  @Input() busy = false;
  readonly submitted = output<void>();
  readonly preview = output<void>();
  readonly discard = output<void>();
  readonly logoSelected = output<Event>();
  readonly days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  toggle<T>(values: T[], value: T) {
    const i = values.indexOf(value);
    if (i === -1) values.push(value);
    else values.splice(i, 1);
  }
}
