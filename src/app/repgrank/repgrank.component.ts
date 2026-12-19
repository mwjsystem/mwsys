import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { DecimalPipe } from '@angular/common';
import * as FileSaver from 'file-saver';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatLabel, MatInput, MatSuffix } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { loadExcelJs, excelBuffer } from './../services/busy.service';
import { BunruiService } from './../services/bunrui.service';
import { StaffService } from './../services/staff.service';
import { RankCond, RankGoods, RepgrankService } from './repgrank.service';

/** 表の 1 行 */
interface RankRow extends RankGoods { rank: number; tsuu: number; tmoney: number; rate: number }

const KINDS = [{ value: 'day', viewval: '受付日' }, { value: 'uday', viewval: '売上日' }, { value: 'sday', viewval: '出荷日' }];
const TORIS = [{ value: '', viewval: '全体' }, { value: '0', viewval: '都度請求' }, { value: '1', viewval: '月締め請求' }];
const HEADS = ['順位', '商品コード', '商品名称', '売上数', '返品数', '合計数', '売上額', '返品額', '合計額', '構成率(%)'];

const iso = (d: Date | null): string => d ? d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) : '';

/** 商品別順位表（現行の通販Pro の「商品別順位表」の置き換え）。期間の受注を商品ごとに合計し、金額か数量の順に並べる */
@Component({
  selector: 'app-repgrank',
  templateUrl: './repgrank.component.html',
  styleUrls: ['./repgrank.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatToolbar, MatButton, MatIcon, MatCheckbox, MatFormField, MatLabel, MatInput, MatSuffix, MatSelect, MatOption, MatDatepickerInput, MatDatepickerToggle, MatDatepicker, FormsModule, DecimalPipe]
})
export class RepgrankComponent implements OnInit {
  private srv = inject(RepgrankService);
  private bunsrv = inject(BunruiService);
  private stfsrv = inject(StaffService);
  private cdRef = inject(ChangeDetectorRef);

  readonly kinds = KINDS;
  readonly toris = TORIS;
  readonly heads = HEADS;

  from: Date | null;
  to: Date | null;
  cond: RankCond = { kind: 'day', from: '', to: '', tori: '', dai: '', chu: '', category: '', subcat: '', dantai: '', tcode: '', gcode: '', normal: true };
  /** 順位の対象（money 金額 / suu 数量）・並び（true ワースト）・何位まで（空は全部） */
  target: 'money' | 'suu' = 'money';
  worst = false;
  limit: number | null = 50;

  busy = false;
  error = '';
  /** 集計したときの条件の説明（表の上と Excel に出す） */
  shown: string[] = [];
  private shownTo = '';
  private goods?: RankGoods[];
  rows: RankRow[] = [];
  total = { count: 0, suu: 0, money: 0 };

  constructor() {
    inject(Title).setTitle('商品別順位表(MWSystem)');
    // はじめは先月
    const now = new Date();
    this.from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    this.to = new Date(now.getFullYear(), now.getMonth(), 0);
  }

  async ngOnInit() {
    await Promise.all([this.bunsrv.qryBunrui(), this.stfsrv.getStaff()]);
    this.cdRef.detectChanges();
  }

  opts(k: string): mwI.Sval[] {
    return this.bunsrv.kbn[k] ?? [];
  }

  get staffs(): mwI.Sval[] {
    return this.stfsrv.tcds.filter(e => e.value);
  }

  /** サブカテゴリは、選んだカテゴリのものだけ（コードの先頭 2 桁がカテゴリ） */
  get subcats(): mwI.Sval[] {
    const c = this.cond.category;
    return c ? this.opts('subcat').filter(e => e.value?.slice(0, 2) == c) : this.opts('subcat');
  }

  categoryChanged() {
    if (this.cond.subcat && !this.subcats.some(e => e.value == this.cond.subcat)) {
      this.cond.subcat = '';
    }
  }

  get done(): boolean {
    return this.goods != null;
  }

  async show() {
    if (this.busy) {
      return;
    }
    const c: RankCond = { ...this.cond, from: iso(this.from), to: iso(this.to), gcode: this.cond.gcode.trim().toUpperCase() };
    this.error = '';
    if (!c.from || !c.to || c.from > c.to) {
      this.error = '期間を正しく入れてください';
      return;
    }
    this.busy = true;
    this.goods = undefined;
    this.rows = [];
    this.cdRef.detectChanges();
    try {
      this.goods = await this.srv.read(c);
      this.shownTo = c.from.replace(/-/g, '') + '-' + c.to.replace(/-/g, '');
      const nm = (k: string, v: string) => v ? v + ' ' + (this.opts(k).find(e => e.value == v)?.viewval ?? '') : '全体';
      this.shown = [
        KINDS.find(e => e.value == c.kind)!.viewval + ': ' + c.from.replace(/-/g, '/') + '〜' + c.to.replace(/-/g, '/'),
        'カテゴリ: ' + nm('category', c.category), 'サブカテゴリ: ' + nm('subcat', c.subcat), '団体組織: ' + nm('dantai', c.dantai),
        '商品の担当者: ' + (c.tcode ? this.stfsrv.tcds.find(e => e.value == c.tcode)?.viewval ?? c.tcode : '全体'),
        '大分類: ' + nm('daibunrui', c.dai), '部門: ' + nm('chubunrui', c.chu),
        '取引区分: ' + TORIS.find(e => e.value == c.tori)!.viewval, '商品: ' + (c.gcode || '全体'), '区分: ' + (c.normal ? '通常のみ' : '送料・手数料・値引も含む')
      ];
      this.build();
    } catch (e) {
      const m = (e as Error).message;
      this.error = /fgoodsrank|tgoodsrank/.test(m) ? '集計の関数（fgoodsrank）がまだ使えません。DB と Hasura の設定が要ります' : '集計できませんでした：' + m;
      console.log('error repgrank', e);
    }
    this.busy = false;
    this.cdRef.detectChanges();
  }

  /** 並べて順位と構成率を付ける。構成率は、条件に合う商品すべての合計に対する割合（順位で切る前。現行と同じ） */
  build() {
    const gs = this.goods;
    if (!gs) {
      return;
    }
    const all = gs.map(g => ({ ...g, rank: 0, tsuu: g.suu - g.rsuu, tmoney: g.money - g.rmoney, rate: 0 }));
    this.total = { count: all.length, suu: all.reduce((a, r) => a + r.tsuu, 0), money: all.reduce((a, r) => a + r.tmoney, 0) };
    const val = (r: RankRow): number => this.target == 'money' ? r.tmoney : r.tsuu;
    const sum = this.target == 'money' ? this.total.money : this.total.suu;
    all.sort((a, b) => (this.worst ? val(a) - val(b) : val(b) - val(a)) || (a.gcode < b.gcode ? -1 : 1));
    all.forEach((r, i) => {
      // 同じ値は同じ順位
      r.rank = i > 0 && val(all[i - 1]) == val(r) ? all[i - 1].rank : i + 1;
      r.rate = sum ? val(r) / sum * 100 : 0;
    });
    const n = Number(this.limit);
    this.rows = n > 0 ? all.filter(r => r.rank <= n) : all;
  }

  get rankText(): string {
    return '対象: ' + (this.target == 'money' ? '金額' : '数量') + '　順位: ' + (this.worst ? 'ワースト' : 'トップ') + (Number(this.limit) > 0 ? this.limit + ' 位まで' : '（全部）');
  }

  async excel() {
    if (this.rows.length == 0 || this.busy) {
      return;
    }
    this.busy = true;
    this.cdRef.detectChanges();
    try {
      const lib = await loadExcelJs();
      const Workbook = lib.Workbook ?? lib.default.Workbook;
      const wb = new Workbook();
      const ws = wb.addWorksheet('商品別順位表', {
        pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
        headerFooter: { oddFooter: '&P / &N' }
      });
      [6, 18, 44, 10, 8, 10, 14, 12, 14, 10].forEach((w, i) => ws.getColumn(i + 1).width = w);
      ws.getCell('A1').value = '商品別順位表';
      ws.getCell('A1').font = { bold: true, size: 14 };
      ws.getCell('A2').value = this.shown.slice(0, 1).concat(this.rankText).join('　');
      ws.getCell('A3').value = this.shown.slice(1, 5).join('　');
      ws.getCell('A4').value = this.shown.slice(5).join('　');
      const head = ws.getRow(6);
      HEADS.forEach((h, i) => {
        const c = head.getCell(i + 1);
        c.value = h;
        c.font = { bold: true };
        c.alignment = { horizontal: 'center' };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };
      });
      this.rows.forEach((r, i) => {
        const row = ws.getRow(7 + i);
        [r.rank, r.gcode, r.gtext, r.suu, r.rsuu, r.tsuu, r.money, r.rmoney, r.tmoney, Math.round(r.rate * 100) / 100].forEach((v, k) => {
          const c = row.getCell(k + 1);
          c.value = v;
          if (k >= 3) {
            c.numFmt = k == 9 ? '0.00' : '#,##0';
          }
        });
      });
      for (let i = 6; i < 7 + this.rows.length; i++) {
        for (let k = 1; k <= HEADS.length; k++) {
          ws.getRow(i).getCell(k).border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        }
      }
      ws.views = [{ state: 'frozen', ySplit: 6 }];
      ws.pageSetup.printTitlesRow = '6:6';
      const buf = await excelBuffer(wb);
      FileSaver.saveAs(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), '商品別順位表' + this.shownTo + '.xlsx');
    } catch (e) {
      this.error = 'Excel を作成できませんでした：' + (e as Error).message;
      console.log('error repgrank excel', e);
    }
    this.busy = false;
    this.cdRef.detectChanges();
  }
}
