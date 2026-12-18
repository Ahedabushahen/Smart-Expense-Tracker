export const maxPdfBytes = 5 * 1024 * 1024;

/** Returns a clear message when the file cannot be used, or null when it is a usable PDF. */
export function validatePdfFile(file: File | null | undefined): string | null {
  if (!file) {
    return 'Choose a PDF file first.';
  }

  const hasPdfName = file.name.toLowerCase().endsWith('.pdf');
  const hasPdfType = file.type === '' || file.type === 'application/pdf';
  if (!hasPdfName || !hasPdfType) {
    return 'Only PDF files can be scanned. Choose a file that ends in .pdf.';
  }

  if (file.size === 0) {
    return 'That PDF file is empty.';
  }

  if (file.size > maxPdfBytes) {
    return 'That PDF is larger than 5 MB. Choose a smaller file.';
  }

  return null;
}
