import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { DecimalPipe, PercentPipe } from '@angular/common';
import { UserService } from './../services/user.service';
import { RateService } from './../services/rate.service';
import { CostGoods, PriceService } from './price.service';

/** 輸入経費（20% で固定） */
export const IMPORT_COST = 1.2;
/** 一度に表に出す行数（登録は、表に出ていない行も対象） */
const SHOW_MAX = 300;

interface CostRow extends CostGoods { next: number; on: boolean }

/** 営業原価 = ドルの仕入原価 × レート × 輸入経費（円未満は四捨五入） */
export function newCost(genka: number, rate: number): number {
  return Math.round(Math.round(genka * rate * IMPORT_COST * 1000) / 1000);
}

/**
 * 営業原価の更新（各マスタ → 営業原価の更新）。海外仕入の商品（原価通貨が USD）の営業原価を、
 * 仕入原価（$）× 今のレート × 1.2（輸入経費 20%）で計算し直し、確かめてから商品マスタに入れる。月に 1 回くらい使う。
 * 今の単価の行の営業原価だけを書き換える（定価・卸単価・仕入原価は変えない）。変更は商品マスタの操作ログに残る（DB のトリガー）
 */
@Component({
  selector: 'app-cost',
  styleUrls: ['./mstprice.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink, MatToolbar, MatButton, MatIcon, DecimalPipe, PercentPipe],
  template: `
<mat-toolbar color="primary" class="toolbar mat-elevation-z8">
  <div class="flex flex-nowrap items-center" style="gap: 6px;">
    <span style="font-size: 16px; margin-right: 12px;">営業原価の更新</span>
    <a mat-flat-button color="primary" routerLink="/mstetc/rate"><mat-icon>currency_exchange</mat-icon>為替レートマスタ</a>
    <a mat-flat-button color="primary" routerLink="/mstgoods"><mat-icon>inventory_2</mat-icon>商品マスタ</a>
  </div>
</mat-toolbar>
<div class="page">
  <div class="sub">海外仕入の商品（原価通貨が USD）の営業原価を、仕入原価（$）× レート × 1.2（輸入経費 20%）で計算し直します。今の単価の行の営業原価だけを変えます。</div>
  <div class="cond">
    <label>レート（1 ドル） <input type="number" step="0.01" min="0" style="width: 6em; text-align: right;" [(ngModel)]="rate" [disabled]="busy"> 円</label>
    @if (master) {
      <span class="sub">為替レートマスタ：{{master.rate | number:'1.0-2'}} 円（{{master.day}} から）</span>
    }
    <label><input type="checkbox" [(ngModel)]="zero" [disabled]="busy"> 営業原価が空（0）の商品にも入れる</label>
    <label><input type="checkbox" [(ngModel)]="ended" [disabled]="busy"> 廃盤の商品も含める</label>
    <button mat-flat-button color="primary" type="button" (click)="calc()" [disabled]="busy || !(rate > 0)"><mat-icon>calculate</mat-icon>計算する</button>
  </div>
  @if (oldRate) {
    <div class="err">為替レートマスタのレートが古いです（{{master?.day}} から）。今のレートか確かめてください。</div>
  }
  @if (error) {<div class="err">{{error}}</div>}
  @if (message) {<div class="msg">{{message}}</div>}
  @if (busy) {<div class="msg">{{done > 0 ? done + ' / ' + total + ' 商品を書きました…' : '処理しています…'}}</div>}
  @if (rows.length > 0) {
    <div class="bar">
      <label>絞り込み <input type="text" [(ngModel)]="find" placeholder="商品コード・商品名・仕入先"></label>
      <button mat-stroked-button type="button" (click)="setAll(true)" [disabled]="busy">絞り込んだ商品をすべて選ぶ</button>
      <button mat-stroked-button type="button" (click)="setAll(false)" [disabled]="busy">絞り込んだ商品を外す</button>
      <button mat-flat-button color="warn" type="button" (click)="save()" [disabled]="busy || checked.length == 0">
        <mat-icon>task_alt</mat-icon>営業原価を入れる（{{checked.length | number}} 商品）
      </button>
    </div>
    @if (shown.length > max) {
      <div class="sub">{{shown.length | number}} 商品のうち、はじめの {{max}} 商品を表に出しています（選んだ商品は、表に出ていなくても入れます）。</div>
    }
    <div class="scroll">
      <table class="tbl">
        <thead><tr><th></th><th>商品コード</th><th>商品名</th><th>仕入先</th><th>単価の有効開始日</th><th class="num">仕入原価（$）</th><th class="num">今の営業原価</th><th class="num">新しい営業原価</th><th class="num">増減</th></tr></thead>
        <tbody>
          @for (r of shown.slice(0, max); track r.gcode) {
            <tr [class.off]="!r.on">
              <td><input type="checkbox" [(ngModel)]="r.on" [disabled]="busy"></td>
              <td><b>{{r.gcode}}</b></td><td class="small">{{r.gtext}}</td><td>{{r.vcode}}</td><td>{{r.day}}</td>
              <td class="num">{{r.genka | number:'1.0-4'}}</td><td class="num">{{r.cost | number:'1.0-2'}}</td>
              <td class="num chg"><b>{{r.next | number}}</b></td>
              <td class="num">{{r.cost > 0 ? ((r.next / r.cost - 1) | percent:'1.0-1') : ''}}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  }
</div>`
})
export class CostComponent implements OnInit {
  private usrsrv = inject(UserService);
  private prcsrv = inject(PriceService);
  private ratesrv = inject(RateService);
  private title = inject(Title);
  private cdRef = inject(ChangeDetectorRef);

  readonly max = SHOW_MAX;
  rate = 0;
  /** 為替レートマスタの今日のレートと、その適用開始日 */
  master: { rate: number; day: string } | null = null;
  /** マスタのレートの適用開始日が 2 か月より前 */
  oldRate = false;
  zero = false;
  ended = false;
  rows: CostRow[] = [];
  /** 計算に使ったレート（計算のあとにレートの欄を変えても、確認の文には計算に使ったレートを出す） */
  private usedRate = 0;
  find = '';
  busy = false;
  error = '';
  message = '';
  done = 0;
  total = 0;

  constructor() {
    this.title.setTitle('営業原価の更新(MWSystem)');
  }

  async ngOnInit() {
    const today = this.usrsrv.formatDate(new Date());
    try {
      const r = (await this.ratesrv.load(true)).find(e => e.currency == 'USD' && e.day <= today);
      if (r) {
        this.master = { rate: r.rate, day: r.day };
        this.rate = r.rate;
        const lim = new Date();
        lim.setMonth(lim.getMonth() - 2);
        this.oldRate = r.day < this.usrsrv.formatDate(lim);
      }
    } catch {
      this.error = '為替レートマスタを読めませんでした。レートを入れてください';
    }
    this.cdRef.detectChanges();
  }

  async calc() {
    this.busy = true;
    this.error = '';
    this.message = '';
    this.rows = [];
    this.done = 0;
    this.cdRef.detectChanges();
    try {
      const rate = Number(this.rate);
      const all = await this.prcsrv.usdGoods(this.usrsrv.formatDate(new Date()));
      const list = all.filter(g => (this.ended || g.tkbn != '9') && (this.zero || g.cost > 0));
      const nogenka = list.filter(g => g.genka <= 0).length;
      this.usedRate = rate;
      this.rows = list.filter(g => g.genka > 0).map(g => ({ ...g, next: newCost(g.genka, rate), on: true })).filter(r => r.next != r.cost);
      const up = this.rows.filter(r => r.next > r.cost).length;
      this.message = '対象 ' + list.length.toLocaleString() + ' 商品のうち、変わるのは ' + this.rows.length.toLocaleString() + ' 商品です（上がる ' + up.toLocaleString()
        + '・下がる ' + (this.rows.length - up).toLocaleString() + '）。' + (nogenka ? '仕入原価が空の ' + nogenka.toLocaleString() + ' 商品は計算していません。' : '');
    } catch (e) {
      this.error = '商品マスタを読めませんでした：' + (e as Error).message;
      console.log('error cost calc', e);
    }
    this.busy = false;
    this.cdRef.detectChanges();
  }

  get shown(): CostRow[] {
    const f = this.find.normalize('NFKC').trim().toUpperCase();
    return f ? this.rows.filter(r => (r.gcode + ' ' + r.gtext.normalize('NFKC') + ' ' + r.vcode).toUpperCase().includes(f)) : this.rows;
  }

  get checked(): CostRow[] {
    return this.rows.filter(r => r.on);
  }

  setAll(on: boolean) {
    this.shown.forEach(r => r.on = on);
  }

  async save() {
    const list = this.checked;
    if (list.length == 0 || !confirm(list.length.toLocaleString() + ' 商品の営業原価を、1 ドル ' + this.usedRate + ' 円 × 1.2 で計算した金額に書き換えます。\n'
      + '前の営業原価は、商品マスタの操作ログに残ります。よろしいですか？')) {
      return;
    }
    this.busy = true;
    this.error = '';
    this.done = 0;
    this.total = list.length;
    this.cdRef.detectChanges();
    try {
      const n = await this.prcsrv.saveCosts(list.map(r => ({ gcode: r.gcode, code: r.code, day: r.day, cost: r.next })), d => {
        this.done = d;
        this.cdRef.detectChanges();
      });
      this.message = n.toLocaleString() + ' 商品の営業原価を入れました（1 ドル ' + this.usedRate + ' 円）';
      this.usrsrv.toastSuc(this.message);
      this.rows = [];
    } catch (e) {
      this.error = '営業原価を入れられませんでした：' + (e as Error).message;
      console.log('error cost save', e);
    }
    this.busy = false;
    this.cdRef.detectChanges();
  }
}
