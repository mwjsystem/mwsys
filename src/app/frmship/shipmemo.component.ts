import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogTitle, MatDialogContent, MatDialogActions } from '@angular/material/dialog';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ShipMemo, ShipService } from './ship.service';

/**
 * 備考の入力（受注一覧・出荷指示から）。受注伝票の出荷指示書備考（ヘッダ）と明細備考を直す。
 * 出荷指示書備考は出荷指示書だけ、明細備考は出荷指示書と納品書の両方に出る。
 * 保存したら { smemo } を返す（中止は undefined）
 */
@Component({
  selector: 'app-shipmemo',
  template: `
    <h2 mat-dialog-title>備考の入力（受注伝票 {{denno}}）</h2>
    <mat-dialog-content>
      @if (memo; as m) {
        <label class="head">出荷指示書備考<span class="hint">（出荷指示書だけに出ます。納品書には出ません）</span>
          <textarea name="smemo" rows="3" [(ngModel)]="m.smemo" [disabled]="busy"></textarea>
        </label>
        <div class="head">明細備考<span class="warn">（出荷指示書と、お客様の納品書の両方に出ます）</span></div>
        <table>
          <tr><th>行</th><th>商品コード</th><th>商品名</th><th>数量</th><th>明細備考</th></tr>
          @for (l of m.lines; track l.line) {
            <tr>
              <td class="num">{{l.line}}</td><td>{{l.gcode}}</td><td>{{l.gtext}}</td><td class="num">{{l.suu}}</td>
              <td><input class="mmemo" [name]="'mmemo' + l.line" [(ngModel)]="l.mmemo" [disabled]="busy"></td>
            </tr>
          }
        </table>
      } @else if (!error) {
        <p>読み込んでいます…</p>
      }
      @if (error) {
        <div class="err">{{error}}</div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="ref.close()" [disabled]="busy">中止</button>
      <button mat-flat-button color="primary" type="button" (click)="save()" [disabled]="busy || !memo"><mat-icon>save</mat-icon>保存</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .head { display: block; font-weight: bold; margin: 8px 0 4px; }
    .hint { font-weight: normal; font-size: 12px; color: #555555; }
    .warn { font-weight: normal; font-size: 12px; color: #c62828; }
    textarea { display: block; width: 100%; box-sizing: border-box; font-size: 15px; padding: 6px; margin-top: 4px; border: 1px solid #999999; border-radius: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: #eeeeee; font-weight: normal; text-align: left; }
    th, td { padding: 3px 6px; border-bottom: 1px solid #dddddd; }
    .num { text-align: right; }
    .mmemo { width: 100%; min-width: 16em; box-sizing: border-box; font-size: 14px; padding: 3px; border: 1px solid #999999; border-radius: 3px; }
    .err { color: #c62828; margin-top: 8px; }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatDialogTitle, MatDialogContent, MatDialogActions, MatButton, MatIcon]
})
export class ShipmemoComponent implements OnInit {
  readonly denno = inject<{ denno: number }>(MAT_DIALOG_DATA).denno;
  ref = inject<MatDialogRef<ShipmemoComponent, { smemo: string }>>(MatDialogRef);
  private shipsrv = inject(ShipService);
  private cdRef = inject(ChangeDetectorRef);

  memo: ShipMemo | null = null;
  /** 読み込んだときの内容（変えた所だけ保存する） */
  private old: ShipMemo | null = null;
  busy = false;
  error = '';

  async ngOnInit() {
    try {
      this.memo = await this.shipsrv.loadMemo(this.denno);
      this.old = structuredClone(this.memo);
    } catch (e) {
      this.error = '受注伝票を読めませんでした：' + (e as Error).message;
    }
    this.cdRef.detectChanges();
  }

  async save() {
    const m = this.memo;
    const old = this.old;
    if (!m || !old) {
      return;
    }
    const smemo = m.smemo != old.smemo ? m.smemo : null;
    const lines = m.lines.filter((l, i) => l.mmemo != old.lines[i].mmemo);
    if (smemo == null && lines.length == 0) {
      this.ref.close();
      return;
    }
    this.busy = true;
    this.error = '';
    this.cdRef.detectChanges();
    try {
      await this.shipsrv.saveMemo(this.denno, smemo, lines);
      this.ref.close({ smemo: m.smemo });
    } catch (e) {
      this.error = '保存できませんでした：' + (e as Error).message;
      console.log('error save shipmemo', e);
    }
    this.busy = false;
    this.cdRef.detectChanges();
  }
}
