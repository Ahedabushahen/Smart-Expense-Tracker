/** How the file the person just added is doing. It only describes what is on screen. */
export interface AttachmentStatus {
  /** The file name as the person picked it. */
  name: string;
  kind: 'pdf' | 'excel' | 'file';
  state: 'uploading' | 'done' | 'error';
  /** A short line for the person: "Reading the file…", "Added · 3 pieces", or why it failed. */
  message: string;
}

/** The kind of file, from its name only. */
export function attachmentKind(fileName: string): AttachmentStatus['kind'] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) {
    return 'pdf';
  }

  return lower.endsWith('.xlsx') ? 'excel' : 'file';
}
