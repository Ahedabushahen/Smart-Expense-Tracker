import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AuthSession } from './core/auth-session';
import './core/firebase';
import { HttpAiSuggestionRepository } from './features/ai/repository/http-ai-suggestion-repository';
import { HttpPdfTextRepository } from './features/ai/repository/http-pdf-text-repository';
import { TesseractImageTextRepository } from './features/ai/repository/tesseract-image-text-repository';
import { AiSuggestionService } from './features/ai/services/ai-suggestion-service';
import { PdfReceiptService } from './features/ai/services/pdf-receipt-service';
import { PhotoReceiptService } from './features/ai/services/photo-receipt-service';
import { ReceiptScanService } from './features/ai/services/receipt-scan-service';
import { FirestoreExpenseRepository } from './features/expenses/repository/firestore-expense-repository';
import { ExpenseService } from './features/expenses/services/expense-service';
import { FirestoreTermsAcceptanceRepository } from './features/legal/repository/firestore-terms-acceptance-repository';
import { TermsAcceptanceService } from './features/legal/services/terms-acceptance-service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    {
      provide: ExpenseService,
      deps: [AuthSession],
      useFactory: (session: AuthSession) =>
        new ExpenseService(new FirestoreExpenseRepository(session)),
    },
    {
      provide: TermsAcceptanceService,
      deps: [AuthSession],
      useFactory: (session: AuthSession) =>
        new TermsAcceptanceService(new FirestoreTermsAcceptanceRepository(session)),
    },
    {
      provide: AiSuggestionService,
      useFactory: () => new AiSuggestionService(new HttpAiSuggestionRepository()),
    },
    {
      provide: ReceiptScanService,
      deps: [AiSuggestionService],
      useFactory: (suggestions: AiSuggestionService) => new ReceiptScanService(suggestions),
    },
    {
      provide: PdfReceiptService,
      deps: [ReceiptScanService],
      useFactory: (scanner: ReceiptScanService) =>
        new PdfReceiptService(new HttpPdfTextRepository(), scanner),
    },
    {
      provide: PhotoReceiptService,
      deps: [ReceiptScanService],
      useFactory: (scanner: ReceiptScanService) =>
        new PhotoReceiptService(new TesseractImageTextRepository(), scanner),
    },
  ],
};
