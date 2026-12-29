import { Component, ElementRef, Input, OnDestroy, signal, viewChild } from '@angular/core';
import { LucideDownload, LucideShare2, LucideX } from '@lucide/angular';
import { Report, Shop } from '../../../core/model';

@Component({
  selector: 'app-story-share',
  imports: [LucideDownload, LucideShare2, LucideX],
  templateUrl: './story-share.html',
  styleUrl: './story-share.css',
})
export class StoryShare implements OnDestroy {
  @Input({ required: true }) report!: Report;
  @Input({ required: true }) shop!: Shop;
  @Input({ required: true }) photos!: string[];
  @Input() cover = 0;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly output = signal<{ file: File; url: string; shareable: boolean } | null>(null);
  readonly error = signal('');
  readonly selected = signal(0);
  readonly sharing = signal(false);
  private generation = 0;

  open() {
    this.dialog().nativeElement.showModal();
    void this.choose(this.cover);
  }
  clear() {
    this.generation++;
    const image = this.output();
    if (image) URL.revokeObjectURL(image.url);
    this.output.set(null);
    this.error.set('');
    this.sharing.set(false);
  }
  ngOnDestroy() {
    this.clear();
  }
  async choose(index: number) {
    this.clear();
    const version = this.generation;
    this.selected.set(index);
    try {
      const { renderStory } = await import('./render-story');
      const file = await renderStory(this.report, this.shop, this.photos[index]);
      if (version !== this.generation) return;
      let shareable = false;
      try {
        shareable =
          typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] });
      } catch {
        // O download continua disponível mesmo com o compartilhamento bloqueado pelo navegador.
      }
      this.output.set({ file, url: URL.createObjectURL(file), shareable });
    } catch {
      if (version === this.generation)
        this.error.set('Não foi possível gerar o Story. Verifique a foto e tente novamente.');
    }
  }
  async share() {
    const image = this.output();
    if (!image?.shareable || this.sharing()) return;
    this.sharing.set(true);
    this.error.set('');
    try {
      await navigator.share({ files: [image.file] });
    } catch (e) {
      if (this.output() === image && !(e instanceof DOMException && e.name === 'AbortError'))
        this.error.set(
          'Não foi possível compartilhar. Baixe a imagem e abra o aplicativo de sua preferência.',
        );
    } finally {
      if (this.output() === image) this.sharing.set(false);
    }
  }
}
