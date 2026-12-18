import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { formatMessage } from './message-format';

/**
 * Shows an assistant answer with headings, lists, tables, bold words, and highlighted amounts.
 * Everything is shown as text by the template, so no markup from the answer is ever run.
 * `dir="auto"` on each block lets a Hebrew paragraph read right-to-left next to an English one.
 */
@Component({
  selector: 'app-formatted-text',
  imports: [NgTemplateOutlet],
  templateUrl: './formatted-text.html',
  styleUrl: './formatted-text.css',
})
export class FormattedText {
  readonly text = input.required<string>();

  protected readonly blocks = computed(() => formatMessage(this.text()));
}
