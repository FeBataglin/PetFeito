import { Component, Input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { User } from '../../core/model';
@Component({ selector: 'app-profile', imports: [FormsModule], templateUrl: './profile.html' })
export class Profile {
  @Input({ required: true }) account!: User;
  @Input() busy = false;
  readonly submitted = output<void>();
}
