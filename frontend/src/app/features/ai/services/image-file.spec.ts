import { maxImageBytes, validateImageFile } from './image-file';

function image(type: string, size: number): Blob {
  return new Blob([new Uint8Array(size)], { type });
}

describe('validateImageFile', () => {
  it('accepts JPG, PNG, and WebP photos', () => {
    expect(validateImageFile(image('image/jpeg', 100))).toBeNull();
    expect(validateImageFile(image('image/png', 100))).toBeNull();
    expect(validateImageFile(image('image/webp', 100))).toBeNull();
  });

  it('asks for a photo when nothing was chosen', () => {
    expect(validateImageFile(null)).toContain('Choose a photo');
    expect(validateImageFile(undefined)).toContain('Choose a photo');
  });

  it('rejects files that are not supported photos', () => {
    expect(validateImageFile(image('application/pdf', 10))).toContain('Only JPG');
    expect(validateImageFile(image('image/gif', 10))).toContain('Only JPG');
    expect(validateImageFile(image('', 10))).toContain('Only JPG');
  });

  it('rejects an empty photo', () => {
    expect(validateImageFile(image('image/png', 0))).toContain('empty');
  });

  it('rejects a photo over 10 MB but accepts exactly 10 MB', () => {
    expect(validateImageFile(image('image/jpeg', maxImageBytes + 1))).toContain('10 MB');
    expect(validateImageFile(image('image/jpeg', maxImageBytes))).toBeNull();
  });
});
