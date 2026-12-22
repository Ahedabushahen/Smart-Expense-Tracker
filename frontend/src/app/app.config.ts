import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AuthSession } from './core/auth-session';
import './core/firebase';
import { HttpAiSuggestionRepository } from './features/expenses/ai/repository/http-ai-suggestion-repository';
import { HttpPdfTextRepository } from './features/expenses/ai/repository/http-pdf-text-repository';
import { HttpPhotoVisionRepository } from './features/expenses/ai/repository/http-photo-vision-repository';
import { TesseractImageTextRepository } from './features/expenses/ai/repository/tesseract-image-text-repository';
import { AiSuggestionService } from './features/expenses/ai/services/ai-suggestion-service';
import { PdfReceiptService } from './features/expenses/ai/services/pdf-receipt-service';
import { PhotoReceiptService } from './features/expenses/ai/services/photo-receipt-service';
import { ReceiptScanService } from './features/expenses/ai/services/receipt-scan-service';
import { CHAT_REPOSITORY } from './features/assistant/chat/repository/chat-repository';
import { createChatRepository, createChatTools } from './features/assistant/chat/create-chat-repository';
import { FirestoreExpenseRepository } from './features/expenses/repository/firestore-expense-repository';
import { ExpenseService } from './features/expenses/services/expense-service';
import { DownloadRegistry } from './features/assistant/exports/services/download-registry';
import { FirestoreChunkRepository } from './features/assistant/documents/repository/firestore-chunk-repository';
import { HttpEmbeddingClient } from './features/assistant/documents/repository/http-embedding-client';
import { ChunkSearch } from './features/assistant/documents/services/chunk-search';
import { DocumentLibrary } from './features/assistant/documents/services/document-library';
import { IndexingService } from './features/assistant/documents/services/indexing-service';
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
    // Searchable notes, receipts, and files. The embeddings come from the backend; the chunks live in
    // the person's own Firestore area, where only they can read them.
    {
      provide: IndexingService,
      deps: [AuthSession],
      useFactory: (session: AuthSession) =>
        new IndexingService(new HttpEmbeddingClient(), new FirestoreChunkRepository(session)),
    },
    {
      provide: ChunkSearch,
      deps: [AuthSession],
      useFactory: (session: AuthSession) =>
        new ChunkSearch(new HttpEmbeddingClient(), new FirestoreChunkRepository(session)),
    },
    {
      provide: DocumentLibrary,
      deps: [AuthSession],
      useFactory: (session: AuthSession) =>
        new DocumentLibrary(
          new FirestoreChunkRepository(session),
          new HttpEmbeddingClient(),
          new HttpPdfTextRepository(),
        ),
    },
    {
      provide: CHAT_REPOSITORY,
      deps: [ExpenseService, DownloadRegistry, ChunkSearch],
      useFactory: (expenses: ExpenseService, downloads: DownloadRegistry, search: ChunkSearch) =>
        createChatRepository(createChatTools(expenses, downloads, search)),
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
        new PhotoReceiptService(new TesseractImageTextRepository(), scanner, new HttpPhotoVisionRepository()),
    },
  ],
};
