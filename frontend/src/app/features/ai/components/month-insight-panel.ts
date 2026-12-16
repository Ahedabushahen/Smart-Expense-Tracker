import { Component, input } from '@angular/core';
import { MonthInsight } from '../models/month-insight';

@Component({
  selector: 'app-month-insight-panel',
  templateUrl: './month-insight-panel.html',
  styleUrl: './month-insight-panel.css',
})
export class MonthInsightPanel {
  readonly insight = input<MonthInsight | null>(null);
  readonly error = input<string | null>(null);
}
