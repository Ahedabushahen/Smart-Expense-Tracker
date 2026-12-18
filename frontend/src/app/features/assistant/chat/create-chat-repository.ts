import { ExpenseService } from '../../expenses/services/expense-service';
import { DownloadRegistry } from '../exports/services/download-registry';
import { ChunkSearch } from '../documents/services/chunk-search';
import { ChatAgent } from './agent/chat-agent';
import { HttpChatBackendClient } from './agent/http-chat-backend-client';
import { ChatRepository } from './repository/chat-repository';
import { FakeChatRepository } from './repository/fake-chat-repository';
import { FallbackChatRepository } from './repository/fallback-chat-repository';
import { HttpChatRepository } from './repository/http-chat-repository';
import { ChatTool, ChatToolRegistry } from './tools/chat-tool';
import { createDocumentTools } from './tools/document-tools';
import { createExportTools } from './tools/export-tools';
import { createSpendingTools } from './tools/spending-tools';

/** The tools the model can ask for. Each one runs in the browser, under the person's own sign-in. */
export function createChatTools(expenses: ExpenseService, downloads: DownloadRegistry, search: ChunkSearch): ChatTool[] {
  return [...createSpendingTools(expenses), ...createExportTools(expenses, downloads), ...createDocumentTools(search)];
}

/**
 * The real assistant (the model behind the backend, with the tools above). When the backend is off,
 * the offline greeting answers instead, so the chat never breaks.
 */
export function createChatRepository(tools: ChatTool[]): ChatRepository {
  const agent = new ChatAgent(new HttpChatBackendClient(), new ChatToolRegistry(tools));
  return new FallbackChatRepository(new HttpChatRepository(agent), new FakeChatRepository());
}
