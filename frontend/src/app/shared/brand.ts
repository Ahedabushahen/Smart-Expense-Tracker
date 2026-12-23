import { Component } from '@angular/core';
import { appName } from '../core/app-brand';

/** The logo and the product name, the same on every page. */
@Component({
  selector: 'app-brand',
  template: `
    <span class="brand">
      <img class="logo" src="logo.jpg" alt="" width="32" height="32" aria-hidden="true" />
      <span class="brand-name">{{ name }}</span>
    </span>
  `,
  styles: `
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 0.6rem;
      min-width: 0;
      max-width: 100%;
    }

    .logo {
      display: block;
      width: 2rem;
      height: 2rem;
      object-fit: cover;
      border-radius: 22%;
      box-shadow: 0 2px 8px rgb(79 70 229 / 0.28);
    }

    .brand-name {
      overflow: hidden;
      font-weight: 750;
      letter-spacing: -0.01em;
      color: var(--text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class Brand {
  protected readonly name = appName;
}
