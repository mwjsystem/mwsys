import { Component, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import * as FileSaver from 'file-saver';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { UserService } from './../services/user.service';
import { JanService } from './../services/jan.service';
import { excelBuffer, loadExcelJs } from './../services/busy.service';
import { SheetLike, sheetCells } from './price-parse';
import { NewGroup, NewRow, buildNew, findNewHeader, keysOf, newTanka, readNewRows } from './newgoods-parse';
import { NewgoodsService } from './newgoods.service';

/** 画面の 1 行 */
type Row = NewRow & { on: boolean; tanka: ReturnType<typeof newTanka> };

/**
 * 新規品番取込（各マスタ → 新規品番取込。kaizen マスタ 8）。商品規格書の「登録用」シートを読み、
 * 商品グループ・商品・価格・在庫の構成品（自分自身）を商品マスタに登録する。登録済みの商品は変えない
 */
@Component({
  selector: 'app-newgoods',
  templateUrl: './newgoods.component.html',
  styleUrls: ['./mstprice.scss', './newgoods.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, MatToolbar, MatButton, MatIcon, DecimalPipe]
})
export class NewgoodsComponent {
  private usrsrv = inject(UserService);
  private srv = inject(NewgoodsService);
  private jansrv = inject(JanService);
  private cdRef = inject(ChangeDetectorRef);

  fileName = '';
  rows: Row[] = [];
  groups: NewGroup[] = [];
  /** 登録が終わった商品（JAN の一覧を出す） */
  saved: Row[] = [];
  busy = false;
  error = '';
  message = '';

  constructor() {
    inject(Title).setTitle('新規品番取込(MWSystem)');
  }

  get envName(): string {
    return localStorage.getItem('MWSYS_DB') != null ? 'テスト環境' : '本番環境';
  }

  get checked(): Row[] {
    return this.rows.filter(r => r.on);
  }

  can(r: Row): boolean {
    return !r.exists && r.errs.length == 0;
  }

  setAll(on: boolean) {
    this.rows.forEach(r => r.on = on && this.can(r));
  }

  tankaName(k: string): string {
    const sys = this.usrsrv.system as unknown as Record<string, string> | undefined;
    return String(sys?.['tnk' + k.slice(5) + 'txt'] ?? k);
  }

  kbn(g: NewGroup): string {
    return [g.category, g.subcat].filter(v => v).join(' / ');
  }

  async onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) {
      return;
    }
    this.rows = [];
    this.groups = [];
    this.saved = [];
    this.fileName = f.name;
    await this.work('規格書を読めませんでした', async () => {
      const wb = await this.workbook();
      await wb.xlsx.load(await f.arrayBuffer());
      const sheets: string[][][] = [];
      wb.eachSheet(ws => sheets.push(sheetCells(ws as unknown as SheetLike)));
      const cells = sheets.find(c => findNewHeader(c) >= 0);
      if (!cells) {
        throw new Error('「商品コード」と「定価(税抜)」の見出しがある「登録用」シートが見つかりません');
      }
      const src = readNewRows(cells, findNewHeader(cells));
      if (src.length == 0) {
        throw new Error('「登録用」シートに商品がありません');
      }
      const ret = buildNew(src, await this.srv.master(keysOf(src)));
      this.groups = ret.groups;
      this.rows = ret.rows.map(r => ({ ...r, on: !r.exists && r.errs.length == 0, tanka: newTanka(r) }));
      const n = (fn: (r: Row) => boolean) => this.rows.filter(fn).length;
      this.message = this.rows.length + ' 商品を読みました（登録できる ' + n(r => this.can(r)) + '・直すところがある ' + n(r => r.errs.length > 0) + '・登録済み ' + n(r => r.exists) + '）';
    });
  }

  async save() {
    const rows = this.checked;
    const codes = new Set(rows.map(r => r.code));
    const news = this.groups.filter(g => codes.has(g.code)).length;
    const auto = rows.filter(r => r.autoJan);
    if (rows.length == 0 || !confirm(this.envName + 'の商品マスタに、' + rows.length + ' 商品を登録します。'
      + (news ? '\n新しい品番（グループ）: ' + news : '') + (auto.length ? '\nJAN を自動で付ける商品: ' + auto.length : '') + '\nよろしいですか？')) {
      return;
    }
    await this.work('登録できませんでした（何も変わっていません）', async () => {
      const jans = await this.jansrv.next(auto.length, this.rows.map(r => r.jan));
      const data = rows.map(r => r.autoJan ? { ...r, jan: jans[auto.indexOf(r)] } : r);
      await this.srv.save(data, this.groups);
      this.saved = data;
      this.rows = [];
      this.groups = [];
      this.message = data.length + ' 商品を登録しました';
      this.usrsrv.toastSuc(this.message);
    });
  }

  /** 登録した商品の JAN の一覧（JAN 管理表に貼れる並び: 品番・名称・JAN・基本連番・定価） */
  async janList() {
    await this.work('Excel を作れませんでした', async () => {
      const wb = await this.workbook();
      const ws = wb.addWorksheet('JAN');
      ws.columns = [20, 44, 16, 15, 10].map(width => ({ width }));
      ws.addRow(['品番', '名称', 'JAN', '基本連番', '定価']).font = { bold: true };
      this.saved.forEach(r => ws.addRow([r.gcode, r.gtext, r.jan, r.jan.slice(0, 12), r.teika]));
      FileSaver.saveAs(new Blob([await excelBuffer(wb)]), 'JAN一覧_' + this.usrsrv.formatDate(new Date()).replace(/\D/g, '') + '.xlsx');
    });
  }

  private async workbook() {
    const lib = await loadExcelJs();
    const ExcelJS = (lib as unknown as { default?: typeof lib }).default ?? lib;
    return new ExcelJS.Workbook();
  }

  private async work(ng: string, fn: () => Promise<void>) {
    this.busy = true;
    this.error = '';
    this.message = '';
    this.cdRef.markForCheck();
    try {
      await fn();
    } catch (e) {
      this.error = ng + '：' + (e as Error).message;
      console.log('error newgoods', e);
    }
    this.busy = false;
    this.cdRef.markForCheck();
  }
}
