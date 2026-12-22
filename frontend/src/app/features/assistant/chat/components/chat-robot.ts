import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChatMemory } from '../chat-memory';

const hiddenKey = 'chat-robot-hidden';

/**
 * A friendly robot that peeks up from the bottom corner, waves, and invites the person
 * to chat about their spending. It is only a shortcut to the chat page.
 * Pressing the small "x" hides it until the browser tab is closed.
 */
@Component({
  selector: 'app-chat-robot',
  imports: [RouterLink],
  templateUrl: './chat-robot.html',
  styleUrl: './chat-robot.css',
})
export class ChatRobot {
  private readonly chat = inject(ChatMemory);
  protected readonly hidden = signal(readHidden());
  protected readonly openChat = this.chat.messages;
  /** True while the pointer is over the robot, so it stays fully up and does not vanish. */
  protected readonly up = signal(false);

  protected stayUp(): void {
    this.up.set(true);
  }

  protected resumePeek(): void {
    this.up.set(false);
  }

  protected hide(): void {
    this.hidden.set(true);
    this.up.set(false);
    try {
      sessionStorage.setItem(hiddenKey, '1');
    } catch {
      // Storage can be blocked. The robot is still hidden until the page reloads.
    }
  }
}

function readHidden(): boolean {
  try {
    return sessionStorage.getItem(hiddenKey) === '1';
  } catch {
    return false;
  }
}
