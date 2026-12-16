import { Component, ElementRef, OnDestroy, OnInit, output, signal, viewChild } from '@angular/core';

/** Opens the device camera, shows a live preview, and emits a JPEG photo when the person captures. */
@Component({
  selector: 'app-camera-capture',
  templateUrl: './camera-capture.html',
  styleUrl: './camera-capture.css',
})
export class CameraCapture implements OnInit, OnDestroy {
  readonly captured = output<File>();
  readonly closed = output<void>();

  protected readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  protected readonly ready = signal(false);
  protected readonly error = signal<string | null>(null);

  private stream: MediaStream | null = null;

  async ngOnInit(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.error.set(
        'This browser cannot open the camera here. Use "Choose photo" instead. (Cameras need https or localhost.)',
      );
      return;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        // Prefer the back camera on a phone; a laptop just uses its webcam.
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } },
        audio: false,
      });
    } catch (error) {
      this.error.set(cameraErrorMessage(error));
      return;
    }

    const video = this.video()?.nativeElement;
    if (!video) {
      this.stop();
      return;
    }

    video.srcObject = this.stream;
    await video.play();
    this.ready.set(true);
  }

  ngOnDestroy(): void {
    this.stop();
  }

  protected capture(): void {
    const video = this.video()?.nativeElement;
    if (!video || video.videoWidth === 0) {
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          this.error.set('The photo could not be taken. Try again.');
          return;
        }

        this.captured.emit(new File([blob], 'receipt-photo.jpg', { type: 'image/jpeg' }));
        this.stop();
      },
      'image/jpeg',
      0.92,
    );
  }

  protected close(): void {
    this.stop();
    this.closed.emit();
  }

  private stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.ready.set(false);
  }
}

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';

  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera permission was denied. Allow the camera for this site in your browser, or use "Choose photo".';
  }

  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found on this device. Use "Choose photo" instead.';
  }

  if (name === 'NotReadableError') {
    return 'The camera is being used by another app. Close it and try again.';
  }

  return 'The camera could not be opened. Use "Choose photo" instead.';
}
