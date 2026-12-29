import { Component, Input } from '@angular/core';
import {
  LucidePawPrint,
  LucideScissors,
  LucideBrush,
  LucideDroplets,
  LucideWind,
  LucideCalendarDays,
  LucideMessageCircleHeart,
} from '@lucide/angular';
import { Report, Shop, monthLabel, scores } from '../../../core/model';
import { StoryShare } from '../story-share/story-share';
import { PetRating } from '../../../shared/pet-rating/pet-rating';
import { ReportAlbum } from '../report-album/report-album';

@Component({
  selector: 'app-report-card',
  imports: [
    StoryShare,
    PetRating,
    ReportAlbum,
    LucidePawPrint,
    LucideScissors,
    LucideBrush,
    LucideDroplets,
    LucideWind,
    LucideCalendarDays,
    LucideMessageCircleHeart,
  ],
  templateUrl: './report-card.html',
  styleUrl: './report-card.css',
})
export class ReportCard {
  @Input({ required: true }) report!: Report;
  @Input({ required: true }) shop!: Shop;
  @Input({ required: true }) photos!: string[];
  @Input() admin = false;
  @Input() published = false;
  get ratings() {
    return scores(this.report);
  }
  private readonly formatter = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'long',
  });
  get date() {
    if (this.report.mes) return monthLabel(this.report.mes);
    return this.formatter.format(new Date(this.report.inicio));
  }
}
