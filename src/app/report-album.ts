import { Component, Input } from '@angular/core';
import {
  LucideExpand,
  LucideX,
  LucideChevronLeft,
  LucideChevronRight,
  LucideSparkles,
  LucidePawPrint,
} from '@lucide/angular';

@Component({
  selector: 'app-report-album',
  imports: [
    LucideExpand,
    LucideX,
    LucideChevronLeft,
    LucideChevronRight,
    LucideSparkles,
    LucidePawPrint,
  ],
  template: `
    <div class="paper">
      <svg lucidePawPrint class="print top" aria-hidden="true"></svg>
      <svg lucidePawPrint class="print bottom" aria-hidden="true"></svg>
      <div class="snapshot">
        <button
          type="button"
          class="picture"
          (click)="viewer.showModal()"
          [attr.aria-label]="'Ampliar foto de ' + pet"
        >
          <img [src]="photos[current]" [alt]="pet + ' após o atendimento'" loading="lazy" />
          <span><svg lucideExpand></svg></span>
        </button>
        <div class="caption">
          <svg lucideSparkles></svg>
          @if (mood) {
            <span
              >Humor <strong>{{ mood }}</strong></span
            >
          } @else {
            <strong>{{ pet }}</strong>
          }
        </div>
      </div>
      @if (photos.length > 1) {
        <div class="thumbs" aria-label="Fotos do atendimento">
          @for (pic of photos; track $index) {
            <button
              type="button"
              [attr.aria-label]="'Foto ' + ($index + 1) + ' de ' + photos.length"
              [attr.aria-pressed]="$index === current"
              (click)="current = $index"
            >
              <img [src]="pic" alt="" loading="lazy" />
            </button>
          }
        </div>
      }
    </div>
    <dialog
      #viewer
      [attr.aria-label]="'Fotos de ' + pet"
      (click)="$event.target === viewer && viewer.close()"
      (keydown.escape)="$event.stopPropagation()"
      (keydown.arrowleft)="move(-1)"
      (keydown.arrowright)="move(1)"
    >
      @if (viewer.open) {
        <img class="zoom" [src]="photos[current]" [alt]="pet + ' · foto ' + (current + 1)" />
      }
      <button type="button" class="close" aria-label="Fechar foto" (click)="viewer.close()">
        <svg lucideX></svg>
      </button>
      @if (photos.length > 1) {
        <button type="button" class="prev" aria-label="Foto anterior" (click)="move(-1)">
          <svg lucideChevronLeft></svg>
        </button>
        <button type="button" class="next" aria-label="Próxima foto" (click)="move(1)">
          <svg lucideChevronRight></svg>
        </button>
      }
    </dialog>
  `,
  styleUrl: './report-album.css',
})
export class ReportAlbum {
  @Input({ required: true }) photos!: string[];
  @Input({ required: true }) pet!: string;
  @Input() mood: string | null = null;
  current = 0;
  move(step: number) {
    this.current = (this.current + step + this.photos.length) % this.photos.length;
  }
}
