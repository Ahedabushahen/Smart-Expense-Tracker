import { Component, input } from '@angular/core';
import { barPercent, linePath, linePoints, pieBackground, pieSlices } from '../models/chat-chart';
import { ChatChart, ChatChartBar } from '../models/chat-message';

/** Draws one comparison graph from tool numbers: a line, a pie, or bars. */
@Component({
  selector: 'app-chat-chart',
  templateUrl: './chat-chart.html',
  styleUrl: './chat-chart.css',
})
export class ChatChartView {
  readonly chart = input.required<ChatChart>();

  protected widthOf(bar: ChatChartBar): number {
    return barPercent(bar, this.chart());
  }

  protected slices() {
    return pieSlices(this.chart());
  }

  protected pieFill(): string {
    return pieBackground(this.chart());
  }

  protected points() {
    return linePoints(this.chart());
  }

  protected path(): string {
    return linePath(this.chart());
  }

  protected shareLabel(share: number): string {
    return `${Math.round(share * 100)}%`;
  }

  protected description(): string {
    const chart = this.chart();
    return `${chart.title}, ${chart.currency}: ${chart.bars.map((bar) => `${bar.label} ${bar.amount}`).join(', ')}`;
  }
}
