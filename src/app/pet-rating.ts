import { Component, Input, Output, EventEmitter } from '@angular/core';

@Component({
  selector: 'app-pet-rating',
  template: `
    <div
      class="rating"
      [attr.role]="editable ? 'radiogroup' : 'img'"
      [attr.aria-label]="editable ? label : label + ' · ' + value + ' de 5 estrelas'"
    >
      @for (n of stars; track n) {
        <span [class.interactive]="editable">
          @if (editable) {
            <input
              type="radio"
              [name]="group"
              [value]="n"
              [checked]="n === value"
              [attr.aria-label]="label + ' · ' + n + ' de 5 estrelas'"
              (change)="valueChange.emit(n)"
            />
          }
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              [class.filled]="n <= (value || 0)"
              d="M12 1.9 15.15 8.3 22.2 9.32 17.1 14.3 18.31 21.32 12 18 5.69 21.32 6.90 14.3 1.8 9.32 8.85 8.3Z"
            />
          </svg>
        </span>
      }
    </div>
  `,
  styles: `
    :host,
    .rating,
    span {
      display: inline-flex;
      align-items: center;
    }
    span {
      position: relative;
      justify-content: center;
      width: 23px;
      height: 27px;
    }
    svg {
      width: 21px;
      height: 21px;
      pointer-events: none;
    }
    path {
      stroke: color-mix(in srgb, currentColor 32%, transparent);
      stroke-width: 1.55;
      fill: none;
      stroke-linejoin: round;
    }
    path.filled {
      fill: #ffcc21;
      stroke: #efa900;
      stroke-width: 1.45;
    }
    .interactive {
      width: 40px;
      height: 42px;
    }
    .interactive svg {
      width: 30px;
      height: 30px;
      transition: transform 0.12s;
    }
    input {
      appearance: none;
      position: absolute;
      inset: 0;
      display: block;
      cursor: pointer;
      border: none;
      background: transparent;
      padding: 0;
      margin: 0;
      width: 100%;
      height: 100%;
      border-radius: 9px;
    }
    input:hover + svg {
      transform: scale(1.09);
    }
    input:focus-visible {
      outline-offset: 0;
    }
    @media (max-width: 460px) {
      .interactive {
        width: 36px;
        height: 40px;
      }
      .interactive svg {
        width: 27px;
        height: 27px;
      }
      span {
        width: 20px;
      }
      svg {
        width: 19px;
        height: 19px;
      }
    }
  `,
})
export class PetRating {
  @Input({ required: true }) label!: string;
  @Input() group = '';
  @Input() editable = false;
  @Input() value: number | null = null;
  @Output() valueChange = new EventEmitter<number>();
  readonly stars = [1, 2, 3, 4, 5];
}
