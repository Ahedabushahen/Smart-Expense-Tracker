import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { contactEmail, termsSections, termsUpdatedOn, termsVersion } from './terms-content';
import { Brand } from '../../shared/brand';

/** The full Terms of Use and Privacy. Anyone can read it, signed in or not. */
@Component({
  selector: 'app-terms-page',
  imports: [Brand, RouterLink],
  templateUrl: './terms-page.html',
  styleUrl: './terms-page.css',
})
export class TermsPage {
  protected readonly sections = termsSections;
  protected readonly updatedOn = termsUpdatedOn;
  protected readonly version = termsVersion;
  protected readonly contactEmail = contactEmail;

  /** Scrolls to a section without changing the address, so the router is not involved. */
  protected jumpTo(id: string): void {
    document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }
}
