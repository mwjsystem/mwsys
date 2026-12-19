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
import { HgnSrc, findHgnHeader, matchCode, readHgn, splitDens } from './hgn-parse';

/** 取り込む伝票 1 枚。errs があると登録できない */
interface ImpDen {
  den: HgnDen;
  lines: { src: HgnSrc; l: HgnLine; errs: string[]; warns: string[] }[];
  /** ファイルに書いてある倉庫（決められないときに画面で選ぶ） */
  scodeText: string;
  /** 倉庫を画面で選ぶ（01 と 001 のように決められない） */
  choices: string[];
  errs: string[];
  /** 同じ日付・倉庫・内容の、登録済みの伝票番号 */
  same: number[];
  on: boolean;
}

/**
 * 発注外入荷取込（仕入関連 → 発注外入荷取込。kaizen 発注・仕入 35）。入庫日・倉庫・担当者・品番・数量の CSV か Excel を読み、
 * 発注外入荷伝票にして、在庫の入庫を足す。全部の伝票を 1 つのトランザクションで書く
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
  private stfsrv = inject(StaffService);
  private strsrv = inject(StoreService);
  private closesrv = inject(ClosedayService);
  private hgnsrv = inject(HgndenService);
  private cdRef = inject(ChangeDetectorRef);

  fileName = '';
  dens: ImpDen[] = [];
  saved: HgnDen[] = [];
  busy = false;
  error = '';
  message = '';

  constructor() {
    inject(Title).setTitle('発注外入荷取込(MWSystem)');
  }

  get envName(): string {
    return localStorage.getItem('MWSYS_DB') != null ? 'テスト環境' : '本番環境';
  }

  storeName(scode: string): string {
    return this.strsrv.scds.find(s => s.value == scode)?.viewval ?? '';
  }

  staffName(tcode: string): string {
    return this.stfsrv.tcds.find(s => s.value == tcode)?.viewval ?? '';
  }

  total(d: HgnDen): number {
    return d.lines.reduce((a, l) => a + l.suu, 0);
  }

  can(d: ImpDen): boolean {
    return !!d.den.scode && d.errs.length == 0 && d.lines.every(l => l.errs.length == 0);
  }

  get checked(): ImpDen[] {
    return this.dens.filter(d => d.on && this.can(d));
  }

  async onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) {
      return;
    }
    this.dens = [];
    this.saved = [];
    this.fileName = f.name;
    await this.work('ファイルを読めませんでした', async () => {
      const sheets = /\.csv$/i.test(f.name) ? [parseCsv(await readText(f))] : await this.excel(f);
      const cells = sheets.find(c => findHgnHeader(c) >= 0);
      if (!cells) {
        throw new Error('見出しの行（入庫日・倉庫コード・商品コード・数量）が見つかりません');
      }
      const src = readHgn(cells, findHgnHeader(cells));
      if (src.length == 0) {
        throw new Error('見出しの下に明細がありません');
      }
      await Promise.all([this.strsrv.getStore(), this.stfsrv.tcds.length ? null : this.stfsrv.getStaff(), this.closesrv.load()]);
      const goods = await this.hgnsrv.goods(src.map(s => s.gcode));
      this.dens = splitDens(src).map(d => this.build(d, goods));
      await this.findSame(this.dens);
      this.dens.forEach(d => d.on = this.can(d) && d.same.length == 0);
      const ng = this.dens.filter(d => !this.can(d)).length;
      this.message = this.dens.length + ' 伝票・' + src.length + ' 行を読みました' + (ng ? '（直すところがある伝票 ' + ng + '）' : '');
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

  private build(src: HgnSrc[], goods: Awaited<ReturnType<HgndenService['goods']>>): ImpDen {
    const h = src[0];
    const errs: string[] = [];
    if (!h.day) {
      errs.push(h.dayText ? '入庫日「' + h.dayText + '」を日付として読めません' : '入庫日がありません');
    } else if (this.closesrv.isClosed(h.day)) {
      errs.push('入庫日が締め日（' + this.closesrv.closeday + '）以前です');
    } else if (h.day > this.usrsrv.formatDate(new Date())) {
      errs.push('入庫日が今日より先です');
    }
    const ids = [...new Set(src.map(s => s.id).filter(v => v && v != String(this.usrsrv.compid)))];
    if (ids.length) {
      errs.push('会社の番号 ' + ids.join('・') + ' は、今開いている会社（' + this.usrsrv.compid + '）と違います');
    }
    const sc = matchCode(h.scode, this.strsrv.scds.map(s => String(s.value)));
    if (sc.length == 0) {
      errs.push(h.scode ? '倉庫コード「' + h.scode + '」は倉庫マスタにありません' : '倉庫コードがありません');
    }
    const tc = h.tcode ? matchCode(h.tcode, this.stfsrv.tcds.filter(s => s.value).map(s => String(s.value))) : [this.usrsrv.staff?.code ?? ''];
    if (tc.length != 1 || !tc[0]) {
      errs.push('担当者「' + h.tcode + '」は担当者マスタにありません');
    }
    const lines = src.map((s, i) => {
      const g = goods.get(s.gcode);
      const le: string[] = [], lw: string[] = [];
      if (!s.gcode) {
        le.push('商品コードがありません');
      } else if (!g) {
        le.push('商品コードは登録されていません');
      } else if (g.gskbn == '1' ? g.zais.length == 0 : g.gskbn != '0') {
        lw.push('在庫を数えない商品です。伝票には残りますが、在庫は増えません');
      }
      if (s.suu == null) {
        le.push(s.suuText ? '数量「' + s.suuText + '」は 1 以上の整数ではありません' : '数量がありません');
      }
      if (s.memo.length > 100) {
        le.push('備考は 100 文字までです');
      }
      if (s.gcode && src.some(e => e != s && e.gcode == s.gcode)) {
        lw.push('同じ商品が、この伝票に 2 行以上あります');
      }
      const l: HgnLine = {
        line: i + 1, gcode: s.gcode, suu: s.suu ?? 0, memo: s.memo, gtext: g?.gtext ?? '', unit: g?.unit ?? '', gskbn: g?.gskbn ?? '0', zais: g?.zais ?? [], stock: null
      };
      return { src: s, l, errs: le, warns: lw };
    });
    return {
      den: {
        denno: 0, day: h.day ?? '', scode: sc.length == 1 ? sc[0] : '', tcode: tc[0] ?? '', created_at: null, created_by: null, updated_at: null, updated_by: null,
        lines: lines.map(e => e.l)
      },
      lines, scodeText: h.scode, choices: sc.length > 1 ? sc : [], errs, same: [], on: false
    };
  }

  /** 二重の取込を防ぐ: 日付・倉庫・商品と数量が同じ伝票が、もう登録されていないか */
  private async findSame(list: ImpDen[]) {
    const key = (d: HgnDen) => [d.day, d.scode, ...d.lines.map(l => l.gcode + ' ' + l.suu).sort()].join('\t');
    const ok = list.filter(d => d.den.day && d.den.scode);
    const olds = await this.hgnsrv.sameDay([...new Set(ok.map(d => d.den.day))], [...new Set(ok.map(d => d.den.scode))]);
    ok.forEach(d => d.same = olds.filter(o => key(o) == key(d.den)).map(o => o.denno));
  }

  /** 決められなかった倉庫を選ぶ */
  async setScode(d: ImpDen, scode: string) {
    d.den.scode = scode;
    d.same = [];
    d.on = false;
    await this.work('登録済みの伝票を調べられませんでした', async () => {
      await this.findSame([d]);
      d.on = this.can(d) && d.same.length == 0;
    }, true);
  }

  async save() {
    const list = this.checked;
    const same = list.filter(d => d.same.length).length;
    if (list.length == 0 || !confirm(this.envName + 'に、発注外入荷伝票を ' + list.length + ' 枚登録し、在庫を増やします。\n'
      + list.slice(0, 10).map(d => d.den.day + '　' + this.storeName(d.den.scode) + '　' + d.lines.length + ' 行・' + this.total(d.den) + ' 点').join('\n')
      + (list.length > 10 ? '\nほか ' + (list.length - 10) + ' 枚' : '')
      + (same ? '\n\n同じ内容の伝票がもう登録されているものが ' + same + ' 枚あります。在庫が二重に増えます。' : '') + '\n\nよろしいですか？')) {
      return;
    }
    await this.work('登録できませんでした', async () => {
      const last = Number(await this.usrsrv.getNumber(HGN_NUMBER, list.length));
      if (!last) {
        throw new Error('発注外入荷伝票番号を採番できませんでした（採番の種別 ' + HGN_NUMBER + '）');
      }
      const dens = list.map((d, i) => ({ ...d.den, denno: last - list.length + 1 + i }));
      try {
        await this.hgnsrv.saveNew(dens);
      } catch (e) {
        // DB が返したエラーなら何も変わっていない。応答が無いときは、裏で終わっていることがある
        throw new Error((e as Error).message + ((e as { errors?: unknown }).errors ? '（伝票も在庫も変わっていません）'
          : '（応答がありません。登録が終わっていることがあるので、ファイルを選び直して「もう登録されています」と出ないか見てください）'));
      }
      this.saved = dens;
      this.dens = this.dens.filter(d => !list.includes(d));
      this.message = dens.length + ' 枚の発注外入荷伝票を登録しました';
      this.usrsrv.toastSuc(this.message);
    });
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
