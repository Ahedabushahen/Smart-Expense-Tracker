import { TestBed } from '@angular/core/testing';
import { FakeAiSuggestionRepository } from '../ai/repository/fake-ai-suggestion-repository';
import { AiSuggestionService } from '../ai/services/ai-suggestion-service';
import { PdfReceiptService } from '../ai/services/pdf-receipt-service';
import { PhotoReceiptService } from '../ai/services/photo-receipt-service';
import { ReceiptScanService } from '../ai/services/receipt-scan-service';
import { Expense } from '../models/expense';
import { ExpenseRepository } from '../repository/expense-repository';
import { ExpenseService } from '../services/expense-service';
import { ExpenseForm } from './expense-form';

const emptyRepository: ExpenseRepository = {
  list: () => Promise.resolve([]),
  add: (expense) => Promise.resolve(expense),
  update: (expense) => Promise.resolve(expense),
  remove: () => Promise.resolve(),
};

function scanner(): ReceiptScanService {
  return new ReceiptScanService(new AiSuggestionService(new FakeAiSuggestionRepository()));
}

describe('ExpenseForm', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpenseForm],
      providers: [
        {
          provide: ExpenseService,
          useFactory: () => new ExpenseService(emptyRepository),
        },
        {
          provide: AiSuggestionService,
          useFactory: () => new AiSuggestionService(new FakeAiSuggestionRepository()),
        },
        { provide: ReceiptScanService, useFactory: scanner },
        {
          provide: PdfReceiptService,
          useFactory: () =>
            new PdfReceiptService(
              {
                extractText: (file) =>
                  Promise.resolve(
                    file.name === 'scanned.pdf'
                      ? { rawText: '', message: 'This PDF has no text to read.' }
                      : file.name === 'partial.pdf'
                        ? { rawText: 'thank you for visiting', message: '' }
                        : { rawText: 'Cafe Aroma coffee\n15/03/2026\nTotal ₪30.50', message: '' },
                  ),
              },
              scanner(),
            ),
        },
        {
          provide: PhotoReceiptService,
          useFactory: () =>
            new PhotoReceiptService(
              {
                extractText: (image) =>
                  Promise.resolve(
                    (image as File).name === 'blurry.jpg'
                      ? ''
                      : 'Pharmacy Be\n02/04/2026\nTotal $45.00',
                  ),
              },
              scanner(),
            ),
        },
      ],
    }).compileComponents();
  });

  function setup() {
    const fixture = TestBed.createComponent(ExpenseForm);
    const emitted: Expense[] = [];
    fixture.componentInstance.added.subscribe((expense) => emitted.push(expense));
    fixture.detectChanges();
    return { fixture, emitted };
  }

  function setField(compiled: HTMLElement, name: string, value: string): void {
    const field = compiled.querySelector(`[name="${name}"]`) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  function clickButton(compiled: HTMLElement, label: string): void {
    const button = [...compiled.querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.includes(label),
    );
    button?.click();
  }

  function fieldValue(compiled: HTMLElement, name: string): string {
    return (compiled.querySelector(`[name="${name}"]`) as HTMLInputElement).value;
  }

  function chooseFile(compiled: HTMLElement, inputName: string, file: File): void {
    const input = compiled.querySelector(`[name="${inputName}"]`) as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
  }

  it('emits 12.50 ILS as 1250 minor units', () => {
    const { fixture, emitted } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    setField(compiled, 'amount', '12.50');
    setField(compiled, 'category', 'Food & Dining');
    setField(compiled, 'spentOn', '2026-03-15');
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));

    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.amountMinor).toBe(1250);
    expect(emitted[0]?.currency).toBe('ILS');
  });

  it('rejects zero, a blank category, and an invalid date without emitting', () => {
    const { fixture, emitted } = setup();
    const compiled = fixture.nativeElement as HTMLElement;
    const currencies = [...compiled.querySelectorAll('select option')].map((option) =>
      option.getAttribute('value'),
    );

    setField(compiled, 'amount', '0');
    setField(compiled, 'category', ' ');
    setField(compiled, 'spentOn', '2026-02-31');
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(emitted).toEqual([]);
    expect(compiled.textContent).toContain('Amount must be a positive whole number of minor units.');
    expect(compiled.textContent).toContain('Category is required.');
    expect(compiled.textContent).toContain('Spent on must be a real date in YYYY-MM-DD form.');
    expect(currencies).toEqual(['ILS', 'USD']);
  });

  it('lets the person pick from the 16 default categories or type their own', () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;
    const options = [...compiled.querySelectorAll('#category-list option')].map((option) =>
      option.getAttribute('value'),
    );

    expect(options).toHaveLength(16);
    expect(options).toContain('Groceries');
    expect(options.at(-1)).toBe('Other');

    setField(compiled, 'category', 'My own category');
    expect(fieldValue(compiled, 'category')).toBe('My own category');
  });

  it('shows up to three category options and fills the one the person taps', async () => {
    const { fixture, emitted } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    setField(compiled, 'note', 'pharmacy and coffee near the bus stop');
    clickButton(compiled, 'Suggest category');
    await fixture.whenStable();
    fixture.detectChanges();

    const chips = [...compiled.querySelectorAll('button.chip')];
    expect(chips).toHaveLength(3);
    expect(compiled.textContent).toContain('Health & Medical');
    expect(compiled.textContent).toContain('Food & Dining');
    expect(compiled.textContent).toContain('Car & Transportation');

    (chips.find((chip) => chip.textContent?.includes('Food & Dining')) as HTMLElement).click();
    fixture.detectChanges();

    expect(fieldValue(compiled, 'category')).toBe('Food & Dining');
    expect(compiled.querySelectorAll('button.chip')).toHaveLength(0);
    expect(emitted).toEqual([]);
  });

  it('leaves the category unchanged when the person ignores the options', async () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    setField(compiled, 'category', 'Gifts');
    setField(compiled, 'note', 'Lunch with Dana');
    clickButton(compiled, 'Suggest category');
    await fixture.whenStable();
    fixture.detectChanges();

    clickButton(compiled, 'Ignore');
    fixture.detectChanges();

    expect(fieldValue(compiled, 'category')).toBe('Gifts');
    expect(compiled.querySelectorAll('button.chip')).toHaveLength(0);
  });

  it('says so when no category fits and keeps the category', async () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    setField(compiled, 'category', 'Gifts');
    setField(compiled, 'note', 'birthday present');
    clickButton(compiled, 'Suggest category');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.textContent).toContain('No category found');
    expect(compiled.querySelectorAll('button.chip')).toHaveLength(0);
    expect(fieldValue(compiled, 'category')).toBe('Gifts');
  });

  it('shows an error and keeps the category when the note is too short', async () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    setField(compiled, 'category', 'Gifts');
    setField(compiled, 'note', 'ab');
    clickButton(compiled, 'Suggest category');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.textContent).toContain('at least 3 characters');
    expect(fieldValue(compiled, 'category')).toBe('Gifts');
  });

  it('offers PDF and photo scanning but no paste-text box', () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('Upload PDF');
    expect(compiled.textContent).toContain('Take photo');
    expect(compiled.textContent).toContain('Choose photo');
    expect(compiled.querySelector('textarea')).toBeNull();
    expect(compiled.textContent).not.toContain('Scan text');
  });

  it('prefills the form as soon as a PDF is chosen, without saving', async () => {
    const { fixture, emitted } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    chooseFile(compiled, 'receiptPdf', new File(['%PDF-1.4'], 'cafe.pdf', { type: 'application/pdf' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.textContent).toContain('cafe.pdf');
    expect(fieldValue(compiled, 'amount')).toBe('30.50');
    expect(fieldValue(compiled, 'category')).toBe('Food & Dining');
    expect(fieldValue(compiled, 'place')).toBe('Cafe Aroma coffee');
    expect(fieldValue(compiled, 'note')).toBe('');
    expect(fieldValue(compiled, 'spentOn')).toBe('2026-03-15');
    expect(compiled.textContent).toContain('Check the values below');
    expect(emitted).toEqual([]);
  });

  it('lets the person see the text the scanner read, and hides it after adding', async () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('details.read-text')).toBeNull();

    chooseFile(compiled, 'receiptPdf', new File(['%PDF-1.4'], 'cafe.pdf', { type: 'application/pdf' }));
    await fixture.whenStable();
    fixture.detectChanges();

    const details = compiled.querySelector('details.read-text') as HTMLElement;
    expect(details.textContent).toContain('Show the text read from the PDF');
    expect(details.querySelector('pre')?.textContent).toContain('Cafe Aroma coffee');
    expect(details.querySelector('pre')?.textContent).toContain('Total ₪30.50');

    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(compiled.querySelector('details.read-text')).toBeNull();
  });

  it('prefills the form from a receipt photo', async () => {
    const { fixture, emitted } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    chooseFile(compiled, 'receiptPhoto', new File(['x'], 'receipt.jpg', { type: 'image/jpeg' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fieldValue(compiled, 'amount')).toBe('45.00');
    expect(fieldValue(compiled, 'category')).toBe('Health & Medical');
    expect(fieldValue(compiled, 'spentOn')).toBe('2026-04-02');
    expect((compiled.querySelector('select') as HTMLSelectElement).value).toBe('USD');
    expect(emitted).toEqual([]);
  });

  it('tells the person which fields the scan could not find', async () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    setField(compiled, 'category', 'Gifts');
    chooseFile(compiled, 'receiptPdf', new File(['%PDF-1.4'], 'partial.pdf', { type: 'application/pdf' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.textContent).toContain('Could not find: amount, category, date');
    expect(fieldValue(compiled, 'category')).toBe('Gifts');
  });

  it('rejects a file that is not a PDF', async () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    chooseFile(compiled, 'receiptPdf', new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.textContent).toContain('Only PDF files');
    expect(fieldValue(compiled, 'amount')).toBe('');
  });

  it('rejects a file that is not a supported photo', async () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    chooseFile(compiled, 'receiptPhoto', new File(['x'], 'anim.gif', { type: 'image/gif' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.textContent).toContain('Only JPG, PNG, or WebP');
    expect(fieldValue(compiled, 'amount')).toBe('');
  });

  it('shows a clear error for a PDF with no text and leaves the form alone', async () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    setField(compiled, 'amount', '9.99');
    chooseFile(compiled, 'receiptPdf', new File(['%PDF-1.4'], 'scanned.pdf', { type: 'application/pdf' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.textContent).toContain('no text to read');
    expect(fieldValue(compiled, 'amount')).toBe('9.99');
  });

  it('shows a clear error for a photo with no readable text and leaves the form alone', async () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    setField(compiled, 'amount', '9.99');
    chooseFile(compiled, 'receiptPhoto', new File(['x'], 'blurry.jpg', { type: 'image/jpeg' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.textContent).toContain('No text could be read');
    expect(fieldValue(compiled, 'amount')).toBe('9.99');
  });

  it('opens the camera dialog from "Take photo"', () => {
    const { fixture } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    clickButton(compiled, 'Take photo');
    fixture.detectChanges();

    expect(compiled.querySelector('app-camera-capture')).not.toBeNull();
    expect(compiled.textContent).toContain('Take a photo of the receipt');
  });
  describe('edit mode', () => {
    const saved: Expense = {
      id: 'exp-9',
      amountMinor: 4575,
      currency: 'USD',
      category: 'Travel',
      place: '',
      note: 'Taxi to the airport',
      spentOn: '2026-05-20',
    };

    function setupEditing() {
      const fixture = TestBed.createComponent(ExpenseForm);
      const added: Expense[] = [];
      const savedOut: Expense[] = [];
      let cancelled = 0;
      fixture.componentInstance.added.subscribe((expense) => added.push(expense));
      fixture.componentInstance.saved.subscribe((expense) => savedOut.push(expense));
      fixture.componentInstance.cancelled.subscribe(() => cancelled++);
      fixture.componentRef.setInput('defaultSpentOn', '2026-12-01');
      fixture.componentRef.setInput('editing', saved);
      fixture.detectChanges();
      return { fixture, compiled: fixture.nativeElement as HTMLElement, added, savedOut, cancelled: () => cancelled };
    }

    it('fills every field from the expense and says it is an edit', () => {
      const { compiled } = setupEditing();

      expect(compiled.querySelector('h2')?.textContent).toContain('Edit expense');
      expect(fieldValue(compiled, 'amount')).toBe('45.75');
      expect((compiled.querySelector('select') as HTMLSelectElement).value).toBe('USD');
      expect(fieldValue(compiled, 'category')).toBe('Travel');
      expect(fieldValue(compiled, 'note')).toBe('Taxi to the airport');
      expect(fieldValue(compiled, 'spentOn')).toBe('2026-05-20');
    });

    it('offers Save changes and Cancel instead of Add expense, and hides receipt scanning', () => {
      const { compiled } = setupEditing();

      expect(compiled.textContent).toContain('Save changes');
      expect(compiled.textContent).toContain('Cancel');
      expect(compiled.textContent).not.toContain('Add expense');
      expect(compiled.querySelector('app-receipt-scan')).toBeNull();
    });

    it('saves the edited values with the same id, and does not add a new expense', () => {
      const { compiled, added, savedOut } = setupEditing();

      setField(compiled, 'amount', '60');
      setField(compiled, 'category', 'Car & Transportation');
      compiled.querySelector('form')?.dispatchEvent(new Event('submit'));

      expect(added).toEqual([]);
      expect(savedOut).toEqual([
        {
          id: 'exp-9',
          amountMinor: 6000,
          currency: 'USD',
          category: 'Car & Transportation',
          place: '',
          note: 'Taxi to the airport',
          spentOn: '2026-05-20',
        },
      ]);
    });

    it('validates edits the same way as new expenses and does not save invalid ones', () => {
      const { fixture, compiled, savedOut } = setupEditing();

      setField(compiled, 'amount', '0');
      setField(compiled, 'category', ' ');
      compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
      fixture.detectChanges();

      expect(savedOut).toEqual([]);
      expect(compiled.textContent).toContain('Category is required.');
    });

    it('cancels without saving and keeps the typed values until the page closes the edit', () => {
      const { compiled, savedOut, cancelled } = setupEditing();

      setField(compiled, 'amount', '1');
      clickButton(compiled, 'Cancel');

      expect(cancelled()).toBe(1);
      expect(savedOut).toEqual([]);
    });

    it('empties the form and goes back to adding when the edit ends', () => {
      const { fixture, compiled } = setupEditing();

      fixture.componentRef.setInput('editing', null);
      fixture.detectChanges();

      expect(compiled.querySelector('h2')?.textContent).toContain('Add an expense');
      expect(fieldValue(compiled, 'amount')).toBe('');
      expect(fieldValue(compiled, 'category')).toBe('');
      expect(fieldValue(compiled, 'note')).toBe('');
      expect(fieldValue(compiled, 'spentOn')).toBe('2026-12-01');
      expect(compiled.textContent).toContain('Add expense');
    });

    it('keeps the expense date when the shown month changes during an edit', () => {
      const { fixture, compiled } = setupEditing();

      fixture.componentRef.setInput('defaultSpentOn', '2027-01-01');
      fixture.detectChanges();

      expect(fieldValue(compiled, 'spentOn')).toBe('2026-05-20');
    });
  });
});
