import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import * as FileSaver from 'file-saver';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatFormField, MatLabel, MatInput, MatSuffix } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { BunruiService } from './../services/bunrui.service';
import { StaffService } from './../services/staff.service';
import { StoreService } from './../services/store.service';
import { FILE_DEFS, FileDef } from './repfile-defs';
import { FileCond, RepfileService } from './repfile.service';

/** 条件の入力欄 */
interface Field {
  key: string; mode: number; label: string; type: 'date' | 'select' | 'text';
  dfrom: Date | null; dto: Date | null; from: string; to: string;
}
const DAY_LABEL: Record<string, string> = { uday: '売上日', yday: '出荷予定日', day: '受付日', sday: '出荷日' };
const LABEL: Record<string, string> = {
  ...DAY_LABEL, mdai: '大分類（受注先の顧客マスタ）', dai: '大分類（伝票）', chu: '中分類（伝票）', tcode1: '営業担当', tcode: '担当者', mcode: '受注先コード', scde: '請求先コード',
  scode: '倉庫', gcode: '商品コード', category: 'カテゴリ', dantai: '団体組織', hdenno: '発注伝票番号'
};
const SELECTS = ['mdai', 'dai', 'chu', 'tcode1', 'tcode', 'scode', 'category', 'dantai'];
/** 画面に出す行数 */
const PREVIEW = 20;

const iso = (d: Date | null): string => d ? d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) : '';

/** ファイル出力（現行の通販Pro の「ファイル出力」の置き換え）。番号を選び、条件を入れて CSV を出す */
@Component({
  selector: 'app-repfile',
  templateUrl: './repfile.component.html',
  styleUrls: ['./repfile.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatToolbar, MatButton, MatIcon, MatFormField, MatLabel, MatInput, MatSuffix, MatSelect, MatOption, MatDatepickerInput, MatDatepickerToggle, MatDatepicker, FormsModule]
})
export class RepfileComponent implements OnInit {
  private srv = inject(RepfileService);
  private bunsrv = inject(BunruiService);
  private stfsrv = inject(StaffService);
  private strsrv = inject(StoreService);
  private cdRef = inject(ChangeDetectorRef);

  readonly defs = FILE_DEFS;
  find = '';
  def?: FileDef;
  fields: Field[] = [];
  busy = false;
  msg = '';
  error = '';
  warn = '';
  preview: (string | number | null)[][] = [];

  constructor() {
    inject(Title).setTitle('ファイル出力(MWSystem)');
  }

  async ngOnInit() {
    await Promise.all([this.bunsrv.qryBunrui(), this.stfsrv.getStaff(), this.strsrv.getStore()]);
    this.cdRef.detectChanges();
  }

  /** 番号・名前で絞った一覧 */
  get list(): FileDef[] {
    const f = this.find.trim().toLowerCase();
    return f ? this.defs.filter(d => String(d.code).startsWith(f) || d.name.toLowerCase().includes(f)) : this.defs;
  }

  select(d: FileDef) {
    if (this.busy) {
      return;
    }
    this.def = d;
    const old = this.fields;
    const now = new Date();
    this.fields = d.filters.filter(f => f[1] != 2).map(([key, mode]) => {
      const type = DAY_LABEL[key] ? 'date' : SELECTS.includes(key) ? 'select' : 'text';
      // 前の番号で入れた同じ条件は引き継ぐ。日付は、はじめは先月（範囲）・今日（単独）
      const prev = old.find(e => e.key == key && e.mode == mode);
      return prev ?? {
        key, mode, type, label: LABEL[key] ?? key, from: '', to: '',
        dfrom: type != 'date' ? null : mode == 1 ? new Date(now.getFullYear(), now.getMonth() - 1, 1) : now,
        dto: type != 'date' || mode != 1 ? null : new Date(now.getFullYear(), now.getMonth(), 0)
      };
    });
    this.msg = this.error = this.warn = '';
    this.preview = [];
  }

  options(key: string): mwI.Sval[] {
    switch (key) {
      case 'mdai': case 'dai': return this.bunsrv.kbn['daibunrui'] ?? [];
      case 'chu': return this.bunsrv.kbn['chubunrui'] ?? [];
      case 'category': return this.bunsrv.kbn['category'] ?? [];
      case 'dantai': return this.bunsrv.kbn['dantai'] ?? [];
      case 'scode': return this.strsrv.scds;
      default: return this.stfsrv.tcds.filter(e => e.value);
    }
  }

  async run() {
    const def = this.def;
    if (!def || this.busy) {
      return;
    }
    this.error = this.warn = '';
    this.preview = [];
    const bad = this.fields.find(f => f.type == 'date' && (!f.dfrom || (f.mode == 1 && !f.dto)));
    if (bad) {
      this.error = bad.label + 'を入れてください';
      return;
    }
    const conds: FileCond[] = [
      ...this.fields.map(f => f.type == 'date' ? { key: f.key, mode: f.mode, from: iso(f.dfrom), to: iso(f.dto) } : { key: f.key, mode: f.mode, from: f.from ?? '', to: f.to ?? '' }),
      ...def.filters.filter(f => f[1] == 2).map(f => ({ key: f[0], mode: 2, from: f[2] ?? '', to: '' }))
    ];
    const rev = conds.find(c => c.mode == 1 && DAY_LABEL[c.key] && c.from > c.to);
    if (rev) {
      this.error = LABEL[rev.key] + 'の範囲が逆になっています';
      return;
    }
    this.busy = true;
    this.msg = '読んでいます…';
    this.cdRef.detectChanges();
    try {
      const rows = await this.srv.rows(def, conds, n => {
        this.msg = '読んでいます… 伝票 ' + n.toLocaleString() + ' 件';
        this.cdRef.detectChanges();
      });
      if (rows.length == 0) {
        this.msg = '条件に合うデータがありません（ファイルは作っていません）';
      } else {
        const { blob, lost } = await this.srv.csv(def, rows);
        FileSaver.saveAs(blob, def.file);
        this.msg = def.file + ' を出しました（' + rows.length.toLocaleString() + ' 行）';
        if (lost.length > 0) {
          this.warn = 'CSV（Shift_JIS）に無い字は「?」になっています: ' + lost.join(' ');
        }
        this.preview = rows.slice(0, PREVIEW);
      }
    } catch (e) {
      const m = (e as Error).message;
      this.msg = '';
      this.error = /dantai/.test(m) ? '商品マスタに「団体組織」の項目がまだ無いので、この番号は出せません' : '出せませんでした：' + m;
      console.log('error repfile', e);
    }
    this.busy = false;
    this.cdRef.detectChanges();
  }
}
