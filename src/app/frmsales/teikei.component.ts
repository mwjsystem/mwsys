import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogTitle, MatDialogContent, MatDialogActions } from '@angular/material/dialog';
import { MatButton } from '@angular/material/button';

/** 全角・半角、大文字・小文字の違いを無視して探す */
const norm = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/\s/g, '');

/** 備考の後ろに、選んだ文を 1 行ずつ足す */
export const appendLines = (memo: string | null | undefined, lines: string[]): string =>
  [(memo ?? '').replace(/\s+$/, ''), ...lines].filter(e => e).join('\n');

/**
 * 伝票備考の定型文（現行の「伝票備考マスター」）を選ぶ。
 * 振込先は「銀行」「口座」「お願い」の文を組み合わせて使うので、いくつでも選べる。選んだ順に返す
 */
@Component({
  selector: 'app-teikei',
  template: `
    <h2 mat-dialog-title>伝票備考の定型文</h2>
    <mat-dialog-content>
      <input class="find" type="search" placeholder="検索文字" aria-label="検索文字" [value]="find" (input)="find = $any($event.target).value">
      @for (t of rows; track t.value) {
        <label class="line">
          <input type="checkbox" [checked]="picked.includes(t)" (change)="toggle(t)">
          <span class="no">{{t.value}}</span><span>{{t.viewval}}</span>
        </label>
      } @empty {
        <p>{{data.length ? '見つかりません' : '定型文が登録されていません'}}</p>
      }
      @if (picked.length) {
        <div class="pre">{{lines.join('\\n')}}</div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="ref.close()">閉じる</button>
      <button mat-flat-button [disabled]="!picked.length" (click)="ref.close(lines)">伝票備考に入れる</button>
    </mat-dialog-actions>`,
  styles: [`
    .find { width: 100%; box-sizing: border-box; padding: 6px 8px; margin-bottom: 8px; border: 1px solid #999; border-radius: 4px; }
    .line { display: flex; align-items: center; gap: 8px; padding: 4px; cursor: pointer; }
    .line:hover { background: #eef4fb; }
    .no { width: 2em; text-align: right; color: #666; }
    .pre { white-space: pre-wrap; margin-top: 8px; padding: 8px; background: #f5f5f5; border-radius: 4px; }
  `],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [MatDialogTitle, MatDialogContent, MatDialogActions, MatButton]
})
export class TeikeiComponent {
  readonly ref = inject<MatDialogRef<TeikeiComponent, string[]>>(MatDialogRef);
  readonly data = inject<mwI.Sval[]>(MAT_DIALOG_DATA);
  find = '';
  picked: mwI.Sval[] = [];

  get rows(): mwI.Sval[] {
    const f = norm(this.find);
    return this.data.filter(t => norm(t.value + ' ' + t.viewval).includes(f));
  }

  get lines(): string[] {
    return this.picked.map(t => t.viewval);
  }

  toggle(t: mwI.Sval): void {
    this.picked = this.picked.includes(t) ? this.picked.filter(e => e != t) : [...this.picked, t];
  }
}
