import { Component, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { UserService } from './../services/user.service';
import { StaffService } from './../services/staff.service';
import { StoreService } from './../services/store.service';
import { ClosedayService } from './../services/closeday.service';
import { loadExcelJs } from './../services/busy.service';
import { SheetLike, sheetCells } from './../mstprice/price-parse';
import { parseCsv, readText } from './../frmnyukin/nyu-csv';
import { HGN_NUMBER, HgnDen, HgnLine, HgndenService } from './hgnden.service';
import { HgnSrc, findHgnHeader, ignoredCols, readHgn } from './hgn-parse';

/** 取り込む明細 1 行。errs があると登録できない */
interface ImpLine { src: HgnSrc; l: HgnLine; errs: string[]; warns: string[] }

/**
 * 発注外入荷取込（仕入関連 → 発注外入荷取込。kaizen 発注・仕入 35）。商品コード・数量・備考の CSV か Excel を読み、
 * 画面で入れた入庫日・倉庫・担当者で発注外入荷伝票を 1 枚作り、在庫の入庫を足す
 */
@Component({
  selector: 'app-hgncsv',
  templateUrl: './hgncsv.component.html',
  styleUrls: ['./../mstprice/mstprice.scss', './../mstprice/newgoods.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, MatToolbar, MatButton, MatIcon]
})
export class HgncsvComponent {
  private usrsrv = inject(UserService);
  stfsrv = inject(StaffService);
  strsrv = inject(StoreService);
  private closesrv = inject(ClosedayService);
  private hgnsrv = inject(HgndenService);
  private cdRef = inject(ChangeDetectorRef);

  day = this.usrsrv.formatDate(new Date());
  scode = '';
  tcode = '';

  fileName = '';
  lines: ImpLine[] = [];
  /** ファイルにあるが読まない列（入庫日・倉庫・担当者） */
  ignored: string[] = [];
  /** 同じ日付・倉庫・内容の、登録済みの伝票番号 */
  same: number[] = [];
  saved: HgnDen | null = null;
  busy = false;
  error = '';
  message = '';

  constructor() {
    inject(Title).setTitle('発注外入荷取込(MWSystem)');
    this.work('倉庫と担当者を読めませんでした', async () => {
      await this.usrsrv.staffReady;
      await Promise.all([this.strsrv.getStore(), this.stfsrv.tcds.length ? null : this.stfsrv.getStaff(), this.closesrv.load()]);
      this.scode = this.usrsrv.staff?.scode ?? '';
      this.tcode = this.usrsrv.staff?.code ?? '';
    });
  }

  get envName(): string {
    return localStorage.getItem('MWSYS_DB') != null ? 'テスト環境' : '本番環境';
  }

  storeName(scode: string): string {
    return this.strsrv.scds.find(s => s.value == scode)?.viewval ?? '';
  }

  total(lines: HgnLine[]): number {
    return lines.reduce((a, l) => a + l.suu, 0);
  }

  get hgnLines(): HgnLine[] {
    return this.lines.map(e => e.l);
  }

  /** 登録できない理由（空なら登録できる） */
  get why(): string {
    if (!this.day) {
      return '入庫日を入れてください';
    } else if (this.closesrv.isClosed(this.day)) {
      return '入庫日が締め日（' + this.closesrv.closeday + '）以前です';
    } else if (this.day > this.usrsrv.formatDate(new Date())) {
      return '入庫日が今日より先です';
    } else if (!this.scode) {
      return '倉庫を選んでください';
    } else if (!this.tcode) {
      return '担当者を選んでください';
    }
    const ng = this.lines.filter(l => l.errs.length).length;
    return ng ? '直すところが ' + ng + ' 行あります。ファイルを直して、もう一度選んでください' : '';
  }

  async onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) {
      return;
    }
    this.lines = [];
    this.ignored = [];
    this.same = [];
    this.saved = null;
    this.fileName = f.name;
    await this.work('ファイルを読めませんでした', async () => {
      const sheets = /\.csv$/i.test(f.name) ? [parseCsv(await readText(f))] : await this.excel(f);
      const cells = sheets.find(c => findHgnHeader(c) >= 0);
      if (!cells) {
        throw new Error('見出しの行（商品コード・数量）が見つかりません');
      }
      const header = findHgnHeader(cells);
      const src = readHgn(cells, header);
      if (src.length == 0) {
        throw new Error('見出しの下に明細がありません');
      }
      const goods = await this.hgnsrv.goods(src.map(s => s.gcode));
      this.lines = src.map((s, i) => this.build(s, i, src, goods));
      this.ignored = ignoredCols(cells[header]);
      this.message = src.length + ' 行・' + this.total(this.hgnLines) + ' 点を読みました';
      await this.findSame();
    });
  }

  private async excel(f: File): Promise<string[][][]> {
    const lib = await loadExcelJs();
    const ExcelJS = (lib as unknown as { default?: typeof lib }).default ?? lib;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await f.arrayBuffer());
    const ret: string[][][] = [];
    wb.eachSheet(ws => ret.push(sheetCells(ws as unknown as SheetLike)));
    return ret;
  }

  private build(s: HgnSrc, i: number, src: HgnSrc[], goods: Awaited<ReturnType<HgndenService['goods']>>): ImpLine {
    const g = goods.get(s.gcode);
    const errs: string[] = [], warns: string[] = [];
    if (!s.gcode) {
      errs.push('商品コードがありません');
    } else if (!g) {
      errs.push('商品コードは登録されていません');
    } else if (g.gskbn == '1' ? g.zais.length == 0 : g.gskbn != '0') {
      warns.push('在庫を数えない商品です。伝票には残りますが、在庫は増えません');
    }
    if (s.suu == null) {
      errs.push(s.suuText ? '数量「' + s.suuText + '」は 1 以上の整数ではありません' : '数量がありません');
    }
    if (s.memo.length > 100) {
      errs.push('備考は 100 文字までです');
    }
    if (s.gcode && src.some(e => e != s && e.gcode == s.gcode)) {
      warns.push('同じ商品が 2 行以上あります');
    }
    return {
      src: s, errs, warns, l: {
        line: i + 1, gcode: s.gcode, suu: s.suu ?? 0, memo: s.memo, gtext: g?.gtext ?? '', unit: g?.unit ?? '', gskbn: g?.gskbn ?? '0', zais: g?.zais ?? [], stock: null
      }
    };
  }

  /** 入庫日・倉庫を変えたら、同じ内容の伝票を調べ直す */
  async headChanged() {
    await this.work('登録済みの伝票を調べられませんでした', () => this.findSame(), true);
  }

  /** 二重の取込を防ぐ: 日付・倉庫・商品と数量が同じ伝票が、もう登録されていないか */
  private async findSame() {
    this.same = [];
    if (!this.day || !this.scode || this.lines.length == 0) {
      return;
    }
    const key = (ls: HgnLine[]) => ls.map(l => l.gcode + ' ' + l.suu).sort().join('\t');
    const mine = key(this.hgnLines);
    this.same = (await this.hgnsrv.sameDay(this.day, this.scode)).filter(d => key(d.lines) == mine).map(d => d.denno);
  }

  async save() {
    if (this.busy || this.why || this.lines.length == 0) {
      return;
    }
    await this.work('登録できませんでした', async () => {
      // ファイルを選んだあとに同じ伝票が登録されていないか、直前にもう一度見る
      await this.findSame();
      if (!confirm(this.envName + 'に、発注外入荷伝票を登録し、在庫を増やします。\n入庫日 ' + this.day + '\n倉庫 ' + this.scode + ' ' + this.storeName(this.scode)
        + '\n' + this.lines.length + ' 行・' + this.total(this.hgnLines) + ' 点'
        + (this.same.length ? '\n\n同じ内容の伝票がもう登録されています（' + this.same.join('・') + '）。登録すると、在庫が二重に増えます。' : '') + '\n\nよろしいですか？')) {
        return;
      }
      const denno = Number(await this.usrsrv.getNumber(HGN_NUMBER, 1));
      if (!denno) {
        throw new Error('発注外入荷伝票番号を採番できませんでした（採番の種別 ' + HGN_NUMBER + '）');
      }
      const d: HgnDen = {
        denno, day: this.day, scode: this.scode, tcode: this.tcode, created_at: null, created_by: null, updated_at: null, updated_by: null, lines: this.hgnLines
      };
      try {
        await this.hgnsrv.save(d, this.hgnsrv.zaikoOf(d.scode, d.day, d.lines));
      } catch (e) {
        // DB が返したエラーなら何も変わっていない。応答が無いときは、裏で終わっていることがある
        throw new Error((e as Error).message + ((e as { errors?: unknown }).errors ? '（伝票も在庫も変わっていません）'
          : '（応答がありません。登録が終わっていることがあるので、ファイルを選び直して「もう登録されています」と出ないか見てください）'));
      }
      this.saved = d;
      this.lines = [];
      this.ignored = [];
      this.same = [];
      this.message = '発注外入荷伝票 ' + denno + ' を登録しました';
      this.usrsrv.toastSuc(this.message);
    }, true);
  }

  private async work(ng: string, fn: () => Promise<void>, keep = false) {
    this.busy = true;
    this.error = '';
    this.message = keep ? this.message : '';
    this.cdRef.markForCheck();
    try {
      await fn();
    } catch (e) {
      this.error = ng + '：' + (e as Error).message;
      console.log('error hgncsv', e);
    }
    this.busy = false;
    this.cdRef.markForCheck();
  }
}
