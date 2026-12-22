import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DownloadRegistry } from '../../exports/services/download-registry';
import { ChatAttachment, ChatMessage } from '../models/chat-message';
import { AiAvatar } from './ai-avatar';
import { ChatChartView } from './chat-chart';
import { FormattedText } from './formatted-text';

/** Shows the conversation. It only displays what it is given. */
@Component({
  selector: 'app-chat-message-list',
  imports: [AiAvatar, ChatChartView, FormattedText, RouterLink],
  templateUrl: './chat-message-list.html',
  styleUrl: './chat-message-list.css',
})
export class ChatMessageList {
  private readonly downloads = inject(DownloadRegistry);

  readonly messages = input.required<ChatMessage[]>();
  /** True while an answer is being made: shows the animated "Thinking…" row. */
  readonly typing = input(false);

  /** The time of day a message was sent, in the person's own locale, for example "10:32". */
  protected timeOf(sentAt: string): string {
    const date = new Date(sentAt);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  /** A download button is shown only for a link the app made itself in this session. */
  protected canDownload(attachment: ChatAttachment | undefined): attachment is ChatAttachment {
    return attachment !== undefined && this.downloads.owns(attachment.url);
  }

  /**
   * The expense a source belongs to, or an empty string for a source without one (a file, for example).
   * Labels come from what the app's own tools returned, so a made-up name from the model never gets here.
   */
  protected expenseIdFor(message: ChatMessage, label: string): string {
    const links = message.sourceExpenseIds;
    return links && Object.hasOwn(links, label) ? links[label] : '';
  }

  protected download(attachment: ChatAttachment): void {
    if (!this.downloads.owns(attachment.url)) {
      return;
    }

    const link = document.createElement('a');
    link.href = attachment.url;
    link.download = attachment.name;
    link.rel = 'noopener';
    document.body.append(link);
    link.click();
    link.remove();
  }
}
