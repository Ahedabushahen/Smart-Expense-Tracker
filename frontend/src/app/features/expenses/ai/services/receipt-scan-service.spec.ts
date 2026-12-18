import { FakeAiSuggestionRepository } from '../repository/fake-ai-suggestion-repository';
import { AiSuggestionService } from './ai-suggestion-service';
import { ReceiptScanService } from './receipt-scan-service';

const richReceipt = `Cafe Aroma Coffee
Tel Aviv
Date: 15/03/2026
Latte        18.00
Croissant    12.50
Subtotal     30.50
Total        ₪ 30.50
Thank you!`;

describe('ReceiptScanService', () => {
  const service = new ReceiptScanService(
    new AiSuggestionService(new FakeAiSuggestionRepository()),
  );

  it('reads a rich receipt into amount, currency, date, note, and category', async () => {
    const result = await service.scan(richReceipt);

    expect(result.amountMinor).toBe(3050);
    expect(result.currency).toBe('ILS');
    expect(result.spentOn).toBe('2026-03-15');
    expect(result.place).toBe('Cafe Aroma Coffee');
    expect(result.note).toBe('');
    expect(result.category).toBe('Food & Dining');
    expect(result.rawText).toBe(richReceipt);
    expect(result.source).toBe('fake-ocr');
  });

  it('leaves missing fields null or empty on a poor receipt', async () => {
    const result = await service.scan('thanks for visiting');

    expect(result.amountMinor).toBeNull();
    expect(result.currency).toBe('');
    expect(result.spentOn).toBe('');
    expect(result.category).toBe('');
    // "Thanks for visiting" is a footer, not a shop name.
    expect(result.note).toBe('');
    expect(result.rawText).toBe('thanks for visiting');
  });

  it('returns an empty result for empty text', async () => {
    const result = await service.scan('   ');

    expect(result.amountMinor).toBeNull();
    expect(result.note).toBe('');
    expect(result.spentOn).toBe('');
  });

  it('prefers the amount on a total line, not the largest number on the page', async () => {
    const result = await service.scan('Shop\nItem 99.00\nTotal 12.50');

    expect(result.amountMinor).toBe(1250);
  });

  it('falls back to the largest amount when no line says total', async () => {
    const result = await service.scan('Shop\nItem 5.00\nItem 7.25');

    expect(result.amountMinor).toBe(725);
  });

  it('reads thousands separators and whole amounts next to a currency sign', async () => {
    expect((await service.scan('Rent\nTotal 1,234.50')).amountMinor).toBe(123450);
    expect((await service.scan('Parking $12')).amountMinor).toBe(1200);
    expect((await service.scan('Parking 12 ILS')).amountMinor).toBe(1200);
  });

  it('does not mistake a date for an amount', async () => {
    const result = await service.scan('Shop 15.03.2026');

    expect(result.amountMinor).toBeNull();
    expect(result.spentOn).toBe('2026-03-15');
  });

  it('reads ISO dates and rejects dates that do not exist', async () => {
    expect((await service.scan('Shop\n2026-03-15')).spentOn).toBe('2026-03-15');
    expect((await service.scan('Shop\n31/02/2026')).spentOn).toBe('');
  });

  it('leaves currency empty when both shekels and dollars appear', async () => {
    expect((await service.scan('Shop ₪10.00 or $3.00')).currency).toBe('');
    expect((await service.scan('Shop USD 3.00')).currency).toBe('USD');
  });

  it('marks a result from another source', async () => {
    expect((await service.scan('Shop', 'pdf-text')).source).toBe('pdf-text');
  });

  describe('Hebrew receipts', () => {
    const hebrewReceipt = `קפה ארומה
תאריך: 15/03/2026
קפוצ'ינו 18.00
קרואסון 12.50
סה"כ לתשלום ₪ 30.50
תודה ולהתראות`;

    it('reads a Hebrew receipt: total, shekel, date, note, and category', async () => {
      const result = await service.scan(hebrewReceipt, 'photo-ocr');

      expect(result.amountMinor).toBe(3050);
      expect(result.currency).toBe('ILS');
      expect(result.spentOn).toBe('2026-03-15');
      expect(result.place).toBe('קפה ארומה');
    expect(result.note).toBe('');
      expect(result.category).toBe('Food & Dining');
    });

    it('reads the text of a Hebrew PDF that stores words in visual (reversed) order', async () => {
      // Real output of the PDF text reader for a receipt made on a Mac.
      const result = await service.scan(
        'ארומה קפה\n15/03/2026 :תאריך\n30.50 ₪ לתשלום כ"סה',
        'pdf-text',
      );

      expect(result.amountMinor).toBe(3050);
      expect(result.currency).toBe('ILS');
      expect(result.spentOn).toBe('2026-03-15');
      expect(result.category).toBe('Food & Dining');
    });

    it('finds a scrambled כ"סה total even without the word לתשלום', async () => {
      expect((await service.scan('חנות\nמוצר 90.00\n12.00 ₪ כ"סה')).amountMinor).toBe(1200);
    });

    it('matches a Hebrew phrase whose words arrived in reverse order', async () => {
      expect((await service.scan('מרקחת בית')).category).toBe('Health & Medical');
    });

    it('prefers the Hebrew total line over larger item amounts', async () => {
      const result = await service.scan('חנות\nמוצר 100.00\nהנחה 20.00\nסה״כ 80.00');

      expect(result.amountMinor).toBe(8000);
    });

    it('accepts every quote style in סה"כ and the words לתשלום and סך הכל', async () => {
      expect((await service.scan('סה”כ 15.00\nמזומן 50.00')).amountMinor).toBe(1500);
      expect((await service.scan("סה'כ 16.00\nמזומן 50.00")).amountMinor).toBe(1600);
      expect((await service.scan('לתשלום 17.00\nמזומן 50.00')).amountMinor).toBe(1700);
      expect((await service.scan('סך הכל 18.00\nמזומן 50.00')).amountMinor).toBe(1800);
    });

    it('reads שקל and ש"ח as shekels, including whole amounts', async () => {
      expect((await service.scan('חנות\nסה"כ 25 ש"ח')).currency).toBe('ILS');
      expect((await service.scan('חנות\nסה"כ 25 ש"ח')).amountMinor).toBe(2500);
      expect((await service.scan('חנות\nשולם 40 שח')).amountMinor).toBe(4000);
      expect((await service.scan('חנות 12 שקלים')).currency).toBe('ILS');
    });

    it('does not read a Hebrew word that merely contains שח as a shekel mark', async () => {
      expect((await service.scan('שחור לבן 5.00')).currency).toBe('');
    });

    it('suggests a category from a Hebrew note, including prefixed words', async () => {
      expect((await service.scan('בית מרקחת סופר פארם')).category).toBe('Health & Medical');
      expect((await service.scan('חשבון חשמל')).category).toBe('Housing');
      expect((await service.scan('בקפה של דנה')).category).toBe('Food & Dining');
    });
  });

  it('works without a suggestion service and leaves the category empty', async () => {
    const result = await new ReceiptScanService().scan('Coffee 5.00');

    expect(result.category).toBe('');
    expect(result.amountMinor).toBe(500);
  });

  describe('a Hebrew tax invoice from a PDF', () => {
    const invoice = [
      'לכבוד:', 'עהד אבו שאהין', 'מאת:', 'המכללה האקדמית תל חי', 'ד.נ גליל עליון', 'ישראל 1220800',
      '04-8181815 , פקס: 04-8181815 טלפון:', '580263572 מספר תיק במעמ:', '904085735 מס. תיק ניכויים:',
      '580263572 מלכ"ר :', '08/06/2026 תאריך הפקה: \t- מקור 2007600 חשבונית מס #',
      '#\tתיאור מוצר\tסה"כ כמות', '1\tבקשה לקבלת מסמכים בוגר/מוסמך המכללה האקדמית תל-חי\t1.00',
      'סכום\tש"ח 25', 'מע"מ 0%\tש"ח 0', 'סה"כ\tש"ח 25', '2007600 קבלה #',
      'אמצעי תשלום\tאסמכתא\tתאריך\tסכום',
      'כרטיס אשראי ישראכרט תשלום רגיל\t6713\t08/06/2026\tש"ח 25', 'סה"כ\tש"ח 25', 'הערות:',
    ].join('\n');

    it('reads the amount, the seller, and the date, not the year or the customer', async () => {
      const result = await service.scan(invoice, 'pdf');

      expect(result.amountMinor).toBe(2500);
      expect(result.currency).toBe('ILS');
      expect(result.place).toBe('המכללה האקדמית תל חי');
      expect(result.note).toBe('');
      expect(result.spentOn).toBe('2026-06-08');
    });
  });

  it('reads text full of invisible direction marks and OCR zeros', async () => {
    const result = await service.scan('Cafe Aroma\n15/03/2026\nTotal\u200F 3O.5O \u200E₪');

    expect(result.amountMinor).toBe(3050);
    expect(result.currency).toBe('ILS');
    expect(result.rawText).toContain('3O.5O');
  });
});
