import { Component, EventEmitter, Input, Output } from '@angular/core';
import { LucideCalendarDays, LucidePawPrint, LucideCheck, LucideRotateCcw } from '@lucide/angular';
import { Shop } from '../../../core/model';

const defaults = ['#15564b', '#d9eee3', '#eead65', '#f5f7f6', '#1c3230'];
const presets = [
  { name: 'Jardim', colors: ['#176454', '#c8f0d9', '#ffc066', '#f1f8f4', '#183c35'] },
  { name: 'Pitanga', colors: ['#993957', '#ffd8b3', '#ef8255', '#fff6ee', '#412938'] },
  { name: 'Oceano', colors: ['#116b8f', '#bdeaf2', '#ffbd44', '#eff8fc', '#153c54'] },
  { name: 'Lavanda', colors: ['#594488', '#e6deff', '#f59ac2', '#f7f4fe', '#342947'] },
];

@Component({
  selector: 'app-theme-editor',
  imports: [LucidePawPrint, LucideCalendarDays, LucideCheck, LucideRotateCcw],
  templateUrl: './theme-editor.html',
  styleUrl: './theme-editor.css',
})
export class ThemeEditor {
  @Input({ required: true }) shop!: Shop;
  @Input({ required: true }) saved!: Shop;
  @Output() changed = new EventEmitter<void>();
  readonly presets = presets;
  readonly labels = ['Botões', 'Menu ativo', 'Destaques', 'Página', 'Texto'];
  readonly surfaces = [
    { key: 'fundo_menu', label: 'Fundo do menu' },
    { key: 'fundo_paineis', label: 'Cartões e campos' },
  ] as const;
  edits: Partial<Record<number, string>> = {};
  ngOnChanges() {
    this.edits = {};
  }
  get selected() {
    return this.shop.fundo_menu === 1 && this.shop.fundo_paineis === 0
      ? presets.find((p) => p.colors.join() === this.shop.cores.join().toLowerCase())?.name
      : undefined;
  }
  use(colors: string[], menu = 1, panels = 0) {
    this.shop.cores = [...colors];
    this.shop.fundo_menu = menu;
    this.shop.fundo_paineis = panels;
    this.edits = {};
    this.changed.emit();
  }
  reset() {
    this.use(this.saved.cores, this.saved.fundo_menu, this.saved.fundo_paineis);
  }
  count(size: number) {
    const colors = defaults.slice(0, size).map((value, i) => this.shop.cores[i] ?? value);
    this.use(
      colors,
      this.shop.fundo_menu > size ? 0 : this.shop.fundo_menu,
      this.shop.fundo_paineis > size ? 0 : this.shop.fundo_paineis,
    );
  }
  update(index: number, color: string) {
    delete this.edits[index];
    this.shop.cores[index] = color.toLowerCase();
    this.changed.emit();
  }
  type(index: number, value: string) {
    if (/^#?[a-f0-9]{6}$/i.test(value)) this.update(index, '#' + value.replace('#', ''));
    this.edits[index] = value;
  }
  finish(index: number) {
    if (this.edits[index] !== undefined && /^#?[a-f0-9]{6}$/i.test(this.edits[index]))
      delete this.edits[index];
  }
  setBackground(key: 'fundo_menu' | 'fundo_paineis', index: number) {
    this.shop[key] = index;
    this.changed.emit();
  }
}
