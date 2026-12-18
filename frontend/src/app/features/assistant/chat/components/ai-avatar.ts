import { Component, input } from '@angular/core';

/** The small round sparkle icon that stands for the assistant. It is decoration only. */
@Component({
  selector: 'app-ai-avatar',
  template: `
    <span class="avatar" [class.large]="size() === 'large'" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6-5.6-1.9 5.6-1.9L12 2.5z" />
        <path d="M19 14.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6z" opacity="0.75" />
      </svg>
    </span>
  `,
  styles: `
    .avatar {
      display: grid;
      flex: none;
      place-items: center;
      width: 2rem;
      height: 2rem;
      color: #fff;
      background: linear-gradient(135deg, #6366f1, #4338ca);
      border-radius: 0.65rem;
      box-shadow: 0 2px 8px rgb(79 70 229 / 0.3);
    }

    .avatar svg {
      width: 62%;
      height: 62%;
    }

    .avatar.large {
      width: 3.25rem;
      height: 3.25rem;
      border-radius: 1rem;
      box-shadow: 0 8px 24px rgb(79 70 229 / 0.28);
    }
  `,
})
export class AiAvatar {
  readonly size = input<'small' | 'large'>('small');
}
