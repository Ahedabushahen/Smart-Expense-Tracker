import { Component } from '@angular/core';
import { appName } from '../core/app-brand';

/** The logo and the product name, the same on every page. */
@Component({
  selector: 'app-brand',
  template: `
    <span class="brand">
      <span class="logo" aria-hidden="true">₪</span>
      <span class="brand-name">{{ name }}</span>
    </span>
  `,
  styles: `
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 0.6rem;
    }

    .logo {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      font-weight: 800;
      color: #fff;
      background: linear-gradient(135deg, #6366f1, #4338ca);
      border-radius: 0.6rem;
      box-shadow: 0 2px 8px rgb(79 70 229 / 0.3);
    }

    .brand-name {
      font-weight: 750;
      letter-spacing: -0.01em;
      color: var(--text);
    }
  `,
})
export class Brand {
  protected readonly name = appName;
}
