import { maxPdfBytes, validatePdfFile } from './pdf-file';

function file(name: string, type: string, size: number): File {
  return new File([new Uint8Array(size)], name, { type });
}

describe('validatePdfFile', () => {
  it('accepts a normal PDF', () => {
    expect(validatePdfFile(file('receipt.pdf', 'application/pdf', 1000))).toBeNull();
    expect(validatePdfFile(file('RECEIPT.PDF', 'application/pdf', 1000))).toBeNull();
  });

  it('asks for a file when nothing was chosen', () => {
    expect(validatePdfFile(null)).toContain('Choose a PDF');
    expect(validatePdfFile(undefined)).toContain('Choose a PDF');
  });

  it('rejects a file that is not a PDF', () => {
    expect(validatePdfFile(file('notes.txt', 'text/plain', 10))).toContain('Only PDF');
    expect(validatePdfFile(file('photo.png', 'image/png', 10))).toContain('Only PDF');
    expect(validatePdfFile(file('receipt.pdf', 'image/png', 10))).toContain('Only PDF');
  });

  it('rejects an empty file', () => {
    expect(validatePdfFile(file('receipt.pdf', 'application/pdf', 0))).toContain('empty');
  });

  it('rejects a file over 5 MB but accepts exactly 5 MB', () => {
    expect(validatePdfFile(file('big.pdf', 'application/pdf', maxPdfBytes + 1))).toContain('5 MB');
    expect(validatePdfFile(file('edge.pdf', 'application/pdf', maxPdfBytes))).toBeNull();
  });
});
