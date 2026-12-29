import { Component, Input, output } from '@angular/core';
import { Contact } from '../../core/model';
import { ListView } from '../../shared/list-view/list-view';
@Component({
  selector: 'app-tutors',
  imports: [ListView],
  templateUrl: './tutors.html',
  styleUrl: './tutors.css',
})
export class Tutors {
  @Input({ required: true }) contacts: Contact[] = [];
  @Input({ required: true }) tutorUrl!: string;
  @Input() busy = false;
  readonly linkPet = output<Contact>();
  readonly remove = output<Contact>();
  readonly contactFields = (t: Contact) => [t.nome, t.email, t.whatsapp];
}
