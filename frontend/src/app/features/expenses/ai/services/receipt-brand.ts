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

// "Who is this document from / to". On an invoice the shop is the seller, never the customer.
const sellerLabels = new Set([
  'מאת', 'ספק', 'מוכר', 'שם העסק', 'שם בית העסק', 'בית עסק', 'שם הספק', 'הונפק על ידי', 'הונפק ע"י',
  'from', 'seller', 'vendor', 'merchant', 'sold by', 'issued by', 'supplier', 'business name', 'billed by',
]);
const customerLabels = new Set([
  'לכבוד', 'לקוח', 'שם הלקוח', 'שם לקוח', 'עבור', 'לידי', 'נמען',
  'to', 'bill to', 'billed to', 'ship to', 'sold to', 'customer', 'client', 'attn', 'attention', 'issued to',
]);
// The words that may stand alone without a colon (printed as "לכבוד" then the name).
const labelsWithoutColon = new Set(['לכבוד', 'מאת']);
const sellerSearchLines = 40;

const commonTopLevel = new Set(['www', 'com', 'co', 'org', 'net', 'il', 'io', 'uk', 'gov', 'ac', 'biz', 'info']);
const mailProviders = new Set(['gmail', 'yahoo', 'hotmail', 'outlook', 'walla', 'icloud', 'live', 'proton', 'protonmail']);

/**
 * Finds the shop or brand name in receipt text.
 * It skips links, emails, dates, phone numbers, "Invoice"/"חשבונית מס" headers, and field labels.
 * When no line is usable it falls back to the website or email domain, and otherwise returns ''.
 */
export function readReceiptBrand(text: string): string {
  const allLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');

  const seller = readSeller(allLines.slice(0, sellerSearchLines));
  if (seller !== '') {
    return seller.slice(0, maxLength);
  }

  const lines = allLines.slice(0, linesToTry);
  let skipNext = false;

  for (const line of lines) {
    const label = readLabel(line);

    if (label?.kind === 'customer') {
      // "לכבוד:" alone means the customer's name is on the next line. Skip both.
      skipNext = label.rest === '';
      continue;
    }

    if (skipNext) {
      skipNext = false;
      continue;
    }

    if (label?.kind === 'seller') {
      continue;
    }

    const brand = cleanBrandLine(line);
    if (brand !== '') {
      return brand.slice(0, maxLength);
    }
  }

  return brandFromDomain(text).slice(0, maxLength);
}

/** The name written after a seller label ("מאת:", "From:"), on the same line or the one below. */
function readSeller(lines: string[]): string {
  for (let index = 0; index < lines.length; index++) {
    const label = readLabel(lines[index]);

    if (label?.kind !== 'seller') {
      continue;
    }

    const candidates = label.rest === '' ? lines.slice(index + 1, index + 3) : [label.rest];
    for (const candidate of candidates) {
      if (readLabel(candidate)) {
        break;
      }

      const brand = cleanBrandLine(candidate);
      if (brand !== '') {
        return brand;
      }
    }
  }

  return '';
}

function readLabel(line: string): { kind: 'seller' | 'customer'; rest: string } | null {
  const withColon = /^([^:]{1,25}):\s*(.*)$/.exec(line);
  const bare = withColon ? null : /^(לכבוד|מאת)(?:\s+(.*))?$/.exec(line);
  const name = (withColon?.[1] ?? bare?.[1] ?? '').trim().toLowerCase();
  const rest = (withColon?.[2] ?? bare?.[2] ?? '').trim();

  if (name === '' || (!withColon && !labelsWithoutColon.has(name))) {
    return null;
  }

  if (sellerLabels.has(name)) {
    return { kind: 'seller', rest };
  }

  return customerLabels.has(name) ? { kind: 'customer', rest } : null;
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
