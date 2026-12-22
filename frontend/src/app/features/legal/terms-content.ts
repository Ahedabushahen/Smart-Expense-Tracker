/**
 * The Terms of Use and Privacy text, kept in one place so the terms page and the
 * accept-terms step always show the same words.
 *
 * Change `termsVersion` whenever the meaning of the text changes. Everyone is then asked to
 * accept the new version the next time they open the app.
 */
export const termsVersion = '2026-12-22';
export const termsUpdatedOn = 'December 22, 2026';

/** Shown at the end of the terms when it is not empty. Fill it in before the app is public. */
export const contactEmail = '';

export interface TermsSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export const termsSections: TermsSection[] = [
  {
    id: 'about',
    title: 'About these terms',
    paragraphs: [
      'AI Expense CRM ("the app") is a website that helps you record and review your own spending. By creating an account, signing in, or using the app, you agree to these terms. If you do not agree, please do not use the app.',
      'You must be old enough to enter an agreement where you live, or have the permission of a parent or guardian.',
    ],
  },
  {
    id: 'account',
    title: 'Your account',
    paragraphs: [
      'You can sign in with an email and password, or with your Google account. Give accurate details and keep your password safe. You are responsible for what happens under your account, so tell us if you think someone else has used it.',
    ],
  },
  {
    id: 'what-it-does',
    title: 'What the app does, and what it does not',
    paragraphs: [
      'The app is a record-keeping tool. It shows totals, charts, and summaries of the expenses that you enter or confirm.',
    ],
    bullets: [
      'It is not financial, tax, legal, or accounting advice. Check anything important yourself.',
      'Category suggestions, insights, receipt scanning, and the chat assistant are automatic and can be wrong. Always check them before you rely on them.',
      'The app does not connect to your bank, your cards, or your digital wallet, and it cannot move money.',
    ],
  },
  {
    id: 'your-data',
    title: 'Your data and your privacy',
    paragraphs: ['We keep only what the app needs to work.'],
    bullets: [
      'Account details: your name and email address, from the sign-up form or from Google.',
      'Your expenses: the amount, currency, category, note, and date of each one.',
      'A record that you accepted these terms, with the version and the time.',
      'Your data is stored with Google Firebase (Authentication and Cloud Firestore). The app is set up so that other users cannot see your expenses.',
      'We do not sell your data and we do not use it for advertising.',
      'The person who runs the app can technically reach the database for maintenance. They will only look at your data to fix a problem or when the law requires it.',
      'We share data only with the service providers needed to run the app, such as Google, or when the law requires it.',
    ],
  },
  {
    id: 'receipts-ai',
    title: 'Receipts and automatic suggestions',
    paragraphs: ['Some features process what you give them. This is what happens:'],
    bullets: [
      'A receipt PDF is sent to the app\'s server so its text can be read. It is handled in memory to read the text and is not stored.',
      'A receipt photo is sent to the app\'s server so it can be read. If the person running the app has switched on a Google Gemini model, the photo is sent to Google for that reading. The photo is handled in memory and is not stored. If the AI reader is off, the photo is read in your browser instead.',
      'To suggest a category, the note you typed (or the shop name found on a receipt) is sent to the app\'s suggestion service. If the person running the app has switched on a Google Gemini model, only that short text is sent to Google for this. Amounts, dates, and account details are not sent.',
      'You decide what to save. Nothing scanned or suggested is saved until you confirm it.',
    ],
  },
  {
    id: 'chat-assistant',
    title: 'The chat assistant and your documents',
    paragraphs: [
      'The chat assistant answers questions about your spending. It is powered by a Google Gemini model that the person running the app has switched on. It does not calculate or look at your data itself: the app looks up your numbers in your own account and gives the assistant only the results it needs.',
    ],
    bullets: [
      'What you type in the chat, and the results the app looks up to answer you (for example totals, expense notes, and snippets of your documents), are sent to Google to produce the answer. Account details are not sent.',
      'If you add a PDF or Excel file, or save a receipt or a long note, its text is split into small pieces. The pieces are sent to Google to turn them into numbers for search by meaning, and the pieces and numbers are stored in your account. The original file is not stored. You can remove any of them, or all of them, in the chat page.',
      'Google may handle data from the free tier of the Gemini service differently from paid services, and may use it to improve its products. Do not add files or write notes with information you would not want shared that way.',
      'The assistant can make mistakes and can be fooled by text inside a document. It can only read your own data. It cannot add, change, or delete your expenses.',
      'Files you export (Excel or PDF) are made in your browser and are not uploaded.',
    ],
  },
  {
    id: 'acceptable-use',
    title: 'Using the app properly',
    paragraphs: ['Please do not:'],
    bullets: [
      'break the law, or use the app to record or hide something illegal;',
      'try to see or change another person\'s data, or get around the app\'s security;',
      'upload files that contain viruses or other harmful code;',
      'overload the app or use scripts to send it large numbers of requests.',
    ],
  },
  {
    id: 'your-content',
    title: 'Your content',
    paragraphs: [
      'Your expenses and notes belong to you. You give the app permission to store and process them only so that it can provide its features to you. You can delete any expense at any time, and you can download a year of expenses as a CSV file from the Year overview.',
    ],
  },
  {
    id: 'availability',
    title: 'The app can change',
    paragraphs: [
      'The app is provided "as is" while it is being built. Features can change, be removed, or stop working for a while, and data can be lost. Download a CSV copy of anything you cannot afford to lose.',
    ],
  },
  {
    id: 'liability',
    title: 'Limits on our responsibility',
    paragraphs: [
      'As far as the law allows, we are not responsible for losses that come from using the app or from decisions made on the numbers it shows, or for indirect losses such as lost savings or lost profit. Nothing in these terms limits a right that the law says cannot be limited.',
    ],
  },
  {
    id: 'ending',
    title: 'Stopping and deleting',
    paragraphs: [
      'You can stop using the app at any time. You can delete expenses yourself. To have your whole account and all of its data deleted, ask the person who runs the app. We may suspend an account that breaks these terms.',
    ],
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    paragraphs: [
      'We may update these terms. When the meaning changes, the version number changes too, and you will be asked to accept the new version the next time you open the app. Keep using the app only if you agree.',
    ],
  },
];
