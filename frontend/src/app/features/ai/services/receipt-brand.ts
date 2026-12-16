const maxLength = 80;
const linesToTry = 15;

const urlOrEmail = /(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|\b[\w-]+\.(?:co\.il|org\.il|com|net|org|io|il)\b\S*/gi;
const dateLike = /(?<!\d)\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}(?!\d)/g;
const timeLike = /(?<!\d)\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?/gi;
const edgeJunk = /^[\s\-_=*#.,:;|~+/\\()[\]]+|[\s\-_=*#.,:;|~+/\\()[\]]+$/g;

// Lines that describe the document or the customer, not the shop.
const genericHeader =
  /^(?:(?:tax )?invoice|(?:tax )?receipt|(?:tax )?invoice receipt|bill|copy|original|duplicate|customer copy|merchant copy|welcome|thank you.*|thanks.*|חשבונית(?: מס)?(?: קבלה)?|חשבונית עסקה|חשבונית זיכוי|קבלה|העתק|מקור|העתק נאמן למקור|ברוכים הבאים|תודה.*)$/i;
// Lines that start with a label for some other field.
const fieldLabel =
  /^(?:tel|telephone|phone|fax|mobile|date|time|vat|tax|cashier|order|table|address|email|e-mail|website|web|invoice\s*(?:no|number|#)|receipt\s*(?:no|number|#)|page|total|subtotal|sub total|amount|balance|change|cash|card|credit|visa|mastercard|item|qty|טל|טלפון|פקס|תאריך|שעה|ח\.?פ|ע\.?מ|עוסק|כתובת|קופאי|קופאית|קופה|הזמנה|שולחן|מס|אתר|עמוד|סה["”״']?כ|לתשלום|מזומן|אשראי|עודף|סכום|פריט|כמות)(?=$|[\s:.'׳#])/i;
// A price in the line means it is an item or total line, not the shop name.
const priceInLine = /(?<![\d.,])\d+[.,]\d{2}(?![\d.,])/;

const commonTopLevel = new Set(['www', 'com', 'co', 'org', 'net', 'il', 'io', 'uk', 'gov', 'ac', 'biz', 'info']);
const mailProviders = new Set(['gmail', 'yahoo', 'hotmail', 'outlook', 'walla', 'icloud', 'live', 'proton', 'protonmail']);

/**
 * Finds the shop or brand name in receipt text.
 * It skips links, emails, dates, phone numbers, "Invoice"/"חשבונית מס" headers, and field labels.
 * When no line is usable it falls back to the website or email domain, and otherwise returns ''.
 */
export function readReceiptBrand(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .slice(0, linesToTry);

  for (const line of lines) {
    const brand = cleanBrandLine(line);
    if (brand !== '') {
      return brand.slice(0, maxLength);
    }
  }

  return brandFromDomain(text).slice(0, maxLength);
}

function cleanBrandLine(line: string): string {
  if (fieldLabel.test(line.replace(edgeJunk, '')) || priceInLine.test(line)) {
    return '';
  }

  const cleaned = line
    .replace(urlOrEmail, ' ')
    .replace(dateLike, ' ')
    .replace(timeLike, ' ')
    // Drop pure numbers (phone numbers, ids, prices) but keep words like "Studio54".
    .split(/\s+/)
    .filter((word) => /[A-Za-z\u05D0-\u05EA]/.test(word))
    .join(' ')
    .replace(edgeJunk, '')
    .replace(/\s+/g, ' ');

  const letters = (cleaned.match(/[A-Za-z\u05D0-\u05EA]/g) ?? []).length;
  const visible = cleaned.replace(/\s/g, '').length;

  // Too short, or mostly symbols (OCR noise such as "|--  .:")
  if (letters < 2 || letters / visible < 0.6) {
    return '';
  }

  return genericHeader.test(cleaned.replace(/[.,:;!]+$/g, '')) ? '' : cleaned;
}

function brandFromDomain(text: string): string {
  const hosts = [
    ...[...text.matchAll(/(?:https?:\/\/)?(?:www\.)?([a-z0-9-]*[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+)/gi)].map((m) => m[1] ?? ''),
  ];

  for (const host of hosts) {
    const name = host
      .toLowerCase()
      .split('.')
      .filter((part) => !commonTopLevel.has(part))
      .pop();

    if (name && name.length >= 2 && !mailProviders.has(name)) {
      return name.charAt(0).toUpperCase() + name.slice(1);
    }
  }

  return '';
}
