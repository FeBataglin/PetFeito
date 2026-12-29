import { Component, Input, Output, EventEmitter } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideCamera, LucideEye, LucideX } from '@lucide/angular';
import { Criterion, MonthlyPet, Report, Shop, Service, monthLabel } from '../../../core/model';
import { PetRating } from '../../../shared/pet-rating/pet-rating';
import { ReportCard } from '../report-card/report-card';

export interface ReportDraft {
  fotos: string[];
  observacoes: string;
  humor: string | null;
  servico_id: string;
  notas: Criterion[];
  lembrete: string | null;
  salvarModelo: boolean;
}
export function newReport(names: string[] = []): ReportDraft {
  return {
    notas: names.map((nome) => ({ nome, nota: null })),
    servico_id: '',
    lembrete: null,
    salvarModelo: true,
    humor: null,
    fotos: [],
    observacoes: '',
  };
}

@Component({
  selector: 'app-report-editor',
  imports: [FormsModule, LucideCamera, LucideEye, LucideX, PetRating, ReportCard],
  templateUrl: './report-editor.html',
  styleUrl: './report-editor.css',
})
export class ReportEditor {
  @Input({ required: true }) draft!: ReportDraft;
  @Input({ required: true }) pet!: MonthlyPet;
  @Input({ required: true }) month!: string;
  @Input({ required: true }) services!: Service[];
  @Input({ required: true }) defaults!: string[];
  @Output() saveModel = new EventEmitter<void>();
  @Input({ required: true }) shop!: Shop;
  @Input() busy = false;
  @Output() addPhotos = new EventEmitter<Event>();
  @Output() publish = new EventEmitter<boolean>();
  readonly monthLabel = monthLabel;
  editing = false;
  readonly topics = ['Vacinação', 'Vermífugo', 'Antipulgas', 'Anticarrapatos', 'Outro'];
  topic = '';
  get validNames() {
    const names = this.draft.notas.map((n) => n.nome.trim().replace(/\s+/g, ' ').toLowerCase());
    return names.length > 0 && names.every(Boolean) && new Set(names).size === names.length;
  }
  get template() {
    return (
      this.services.find((s) => s.id === this.draft.servico_id)?.criterios_boletim || this.defaults
    );
  }
  get changed() {
    return (
      this.template.length !== this.draft.notas.length ||
      this.draft.notas.some((n, i) => n.nome.trim() !== this.template[i])
    );
  }
  useModel(id: string) {
    this.draft.servico_id = id;
    this.draft.notas = this.template.map((nome) => ({
      nome,
      nota: this.draft.notas.find((n) => n.nome === nome)?.nota ?? null,
    }));
  }
  chooseTopic(topic: string) {
    this.topic = topic;
    const name = this.pet.pet;
    const suggestions: Record<string, string> = {
      Vacinação: `Quando puder, confira a próxima data na carteirinha de vacinação de ${name}.`,
      Vermífugo: `Quando puder, confira a próxima data do vermífugo de ${name}.`,
      Antipulgas: `Vale dar uma olhada na pelagem de ${name} para ver se há sinais de pulgas.`,
      Anticarrapatos: `Vale dar uma olhada na pelagem de ${name} para ver se há sinais de carrapatos.`,
    };
    this.draft.lembrete = suggestions[topic] ?? '';
  }
  toggleReminder(checked: boolean) {
    this.topic = '';
    this.draft.lembrete = checked ? '' : null;
  }
  readonly moods = ['Feliz', 'Relaxado', 'Brincalhão', 'Tímido', 'Agitado'];
  preview = false;
  custom = false;
  customMood = '';

  selectMood(mood: string) {
    this.draft.humor = !this.custom && this.draft.humor === mood ? null : mood;
    this.custom = false;
  }
  toggleCustom() {
    this.custom = !this.custom;
    this.draft.humor = this.custom ? this.customMood.trim() : null;
  }
  setCustom(value: string) {
    this.customMood = value;
    this.draft.humor = value.trim();
  }
  get ready() {
    return (
      this.validNames &&
      this.draft.notas.some((n) => n.nota) &&
      (this.draft.lembrete === null || !!this.draft.lembrete.trim()) &&
      this.draft.fotos.length > 0 &&
      (!this.custom || !!this.draft.humor) &&
      !this.busy
    );
  }
  get example(): Report {
    return {
      ...this.draft,
      notas: this.draft.notas.filter((c) => c.nota),
      id: this.pet.pet_id,
      pet: this.pet.pet,
      tutor: this.pet.tutor,
      servico: 'Boletim mensal',
      mes: this.month,
      inicio: this.month + '-01T12:00:00Z',
      quantidade: this.draft.fotos.length,
    };
  }
  togglePreview() {
    this.preview = !this.preview;
    this.top();
  }
  private top() {
    document.getElementById('editor-title')?.closest('.modal')?.scrollTo(0, 0);
  }
}
