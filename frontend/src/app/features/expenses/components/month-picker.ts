import {
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

export interface MonthChoice {
  year: number;
  month: number;
}

@Component({
  selector: 'app-month-picker',
  templateUrl: './month-picker.html',
  styleUrl: './month-picker.css',
})
export class MonthPicker {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly year = input.required<number>();
  readonly month = input.required<number>();
  readonly chosen = output<MonthChoice>();

  protected readonly open = signal(false);
  /** The year shown in the grid. It can move without changing the chosen month. */
  protected readonly gridYear = signal(new Date().getFullYear());

  protected readonly label = computed(() =>
    format(this.year(), this.month(), { month: 'long', year: 'numeric' }),
  );
  protected readonly today = new Date();
  protected readonly months = Array.from({ length: 12 }, (_, index) => ({
    number: index + 1,
    short: format(2000, index + 1, { month: 'short' }),
  }));

  constructor() {
    // Open the grid on the year that is being viewed.
    effect(() => this.gridYear.set(this.year()));
  }

  protected toggle(): void {
    this.gridYear.set(this.year());
    this.open.update((open) => !open);
  }

  protected step(direction: -1 | 1): void {
    const total = this.year() * 12 + (this.month() - 1) + direction;
    this.chosen.emit({ year: Math.floor(total / 12), month: (total % 12) + 1 });
  }

  protected pick(month: number): void {
    this.open.set(false);
    this.chosen.emit({ year: this.gridYear(), month });
  }

  protected moveGridYear(direction: -1 | 1): void {
    this.gridYear.update((year) => year + direction);
  }

  protected fullName(month: number): string {
    return format(this.gridYear(), month, { month: 'long', year: 'numeric' });
  }

  protected isSelected(month: number): boolean {
    return this.gridYear() === this.year() && month === this.month();
  }

  protected isCurrent(month: number): boolean {
    return this.gridYear() === this.today.getFullYear() && month === this.today.getMonth() + 1;
  }

  @HostListener('document:keydown.escape')
  protected close(): void {
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  protected closeOnOutsideClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}

function format(year: number, month: number, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(year, month - 1, 1));
}
