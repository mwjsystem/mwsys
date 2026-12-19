import { Component, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { DecimalPipe } from '@angular/common';
import * as FileSaver from 'file-saver';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { GcdhelpComponent } from './../share/gcdhelp/gcdhelp.component';
import { McdhelpComponent } from './../share/mcdhelp/mcdhelp.component';
import { VcdhelpComponent } from './../share/vcdhelp/vcdhelp.component';
import { MstrecodeService, RecodeKind, RecodeRow } from './mstrecode.service';

/** ファイルの 1 行。state: 空 未確認 / ok 実行できる / ng できない / done 済 / err エラー */
interface FileRow { no: number; from: string; to: string; state: '' | 'ok' | 'ng' | 'done' | 'err'; cnt: number; msg: string }

const KINDS: { value: RecodeKind; label: string; unit: string; note: string }[] = [
  { value: 'goods', label: '商品コード', unit: '商品', note: '商品マスタ・商品価格・すべての伝票・在庫・棚卸の品番を、新しい品番に変えます。もう使っている品番には変えられません（2 つの商品をまとめることはできません）。' },
  { value: 'member', label: '顧客コード', unit: '顧客', note: '顧客マスタ・住所・すべての伝票の顧客コードを、新しいコードに変えます。もう使っている顧客コードには変えられません。' },
  { value: 'merge', label: '顧客の統合', unit: '顧客', note: '二重に登録した顧客などを 1 つにまとめます。伝票と住所は残す顧客に移り、まとめた顧客は削除済になります（備考に、まとめ先を書きます）。名前や請求の条件は、残す顧客のままです。' },
  { value: 'vendor', label: '仕入先コード', unit: '仕入先', note: '仕入先マスタ・商品マスタの仕入先・発注伝票・仕入伝票・加工指示の加工先を、新しいコードに変えます。もう使っているコードには変えられません。' }
];

/** コード付け替え（現行の通販Pro の「顧客コード付替」「商品コード付替」の置き換え。仕入先も）。確認してから実行する */
@Component({
  selector: 'app-mstrecode',
  templateUrl: './mstrecode.component.html',
  styleUrls: ['./../frmocnk/frmocnk.component.scss', './mstrecode.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatToolbar, MatButton, MatIconButton, MatIcon, FormsModule, DecimalPipe]
})
export class MstrecodeComponent {
  private srv = inject(MstrecodeService);
  private dialog = inject(MatDialog);
  private cdRef = inject(ChangeDetectorRef);

  readonly kinds = KINDS;
  kind: RecodeKind = 'goods';
  mode: 'one' | 'file' = 'one';

  from = '';
  to = '';
  names = new Map<string, string>();
  /** 確認の結果と、確認したときのコード（変えたら確認し直す） */
  rows: RecodeRow[] = [];
  private checked?: { from: string[]; to: string };
  /** 実行が終わった表示 */
  done = false;

  fileName = '';
  files: FileRow[] = [];

  busy = false;
  progress = '';
  error = '';
  message = '';

  constructor() {
    inject(Title).setTitle('コード付け替え(MWSystem)');
  }

  get envName(): string {
    return localStorage.getItem('MWSYS_DB') != null ? 'テスト環境' : '本番環境';
  }

  get def() {
    return KINDS.find(k => k.value == this.kind)!;
  }

  get fromList(): string[] {
    const l = this.from.split(/[\s,、]+/).filter(e => e);
    return this.kind == 'merge' ? [...new Set(l)] : l;
  }

  get toCode(): string {
    const t = this.to.trim();
    return this.kind == 'goods' ? t.toUpperCase() : t;
  }

  get ngs(): RecodeRow[] { return this.rows.filter(r => r.kbn == 'ng'); }
  get warns(): RecodeRow[] { return this.rows.filter(r => r.kbn == 'warn'); }
  get counts(): RecodeRow[] { return this.rows.filter(r => r.kbn == 'cnt' && r.cnt > 0); }
  get total(): number { return this.counts.reduce((a, r) => a + r.cnt, 0); }

  get canRun(): boolean {
    return !this.busy && !this.done && this.checked != null && this.ngs.length == 0;
  }

  get fileOks(): FileRow[] { return this.files.filter(f => f.state == 'ok'); }
  get fileNgs(): FileRow[] { return this.files.filter(f => f.state == 'ng' || f.state == 'err'); }

  /** 種類・コードを変えたら、確認の結果を消す */
  reset() {
    this.rows = [];
    this.checked = undefined;
    this.done = false;
    this.error = '';
    this.message = '';
  }

  changeKind() {
    this.from = '';
    this.to = '';
    this.files = [];
    this.fileName = '';
    this.names = new Map();
    this.reset();
  }

  help(target: 'from' | 'to') {
    const cfg = new MatDialogConfig();
    cfg.width = '100vw';
    cfg.height = '98%';
    cfg.panelClass = 'full-screen-modal';
    const set = (code?: string) => {
      if (code) {
        if (target == 'to') {
          this.to = code;
        } else {
          this.from = this.kind == 'merge' && this.from.trim() ? this.from.trim() + ', ' + code : code;
        }
        this.reset();
        this.cdRef.detectChanges();
      }
    };
    if (this.kind == 'goods') {
      cfg.data = { gcode: this.from, tkbn: ['0', '1', '2', '3', '9'] };
      this.dialog.open(GcdhelpComponent, cfg).afterClosed().subscribe(d => set(d?.gcode));
    } else if (this.kind == 'vendor') {
      this.dialog.open(VcdhelpComponent, cfg).afterClosed().subscribe(d => set(d?.code == null ? undefined : String(d.code)));
    } else {
      this.dialog.open(McdhelpComponent, cfg).afterClosed().subscribe(d => set(d?.mcode == null ? undefined : String(d.mcode)));
    }
  }

  private errText(e: unknown): string {
    const m = (e as Error).message ?? String(e);
    if (/field '(test_)?fcode_/.test(m)) {
      return '付け替えの関数（fcode_check・fcode_change）がまだ使えません。DB と Hasura の設定が要ります';
    }
    return m;
  }

  /** 同じ文を 2 回出さないよう、Postgres のエラーの文だけを取り出す */
  private runErr(e: unknown): string {
    const g = e as { errors?: { extensions?: { internal?: { error?: { message?: string } } } }[] };
    return g.errors?.[0]?.extensions?.internal?.error?.message ?? this.errText(e);
  }

  private waiting(pre: string) {
    this.progress = pre + '件数が多いので、時間がかかっています。終わるのを待っています…（閉じないでください）';
    this.cdRef.detectChanges();
  }

  private async work(f: () => Promise<void>) {
    if (this.busy) {
      return;
    }
    this.busy = true;
    this.cdRef.detectChanges();
    try {
      await f();
    } finally {
      this.busy = false;
      this.progress = '';
      this.cdRef.detectChanges();
    }
  }

  // ===================== 1 件ずつ =====================
  async check() {
    const from = this.fromList;
    const to = this.toCode;
    this.reset();
    if (from.length == 0 || !to) {
      this.error = '今のコードと新しいコードを入れてください';
      return;
    }
    await this.work(async () => {
      try {
        const [rows, names] = await Promise.all([this.srv.check(this.kind, from, to), this.srv.names(this.kind, [...from, to])]);
        this.rows = rows;
        this.names = names;
        this.checked = { from, to };
      } catch (e) {
        this.error = '確認できませんでした：' + this.errText(e);
        console.log('error mstrecode check', e);
      }
    });
  }

  private label(code: string): string {
    const n = this.names.get(code);
    return code + (n ? ' ' + n : '');
  }

  get shownFrom(): string[] { return (this.checked?.from ?? []).map(c => this.label(c)); }
  get shownTo(): string { return this.checked ? this.label(this.checked.to) + (this.kind == 'merge' ? '' : '（新しいコード）') : ''; }

  async run() {
    const c = this.checked;
    if (!c || !this.canRun) {
      return;
    }
    const what = this.kind == 'merge'
      ? '次の顧客を、' + this.label(c.to) + ' にまとめます。\n\n' + c.from.map(e => '・' + this.label(e)).join('\n')
      : this.def.label + 'を変えます。\n\n' + this.label(c.from[0]) + '\n　→ ' + c.to;
    if (!confirm('接続先：' + this.envName + '\n\n' + what + '\n\n書き換える行：' + this.total.toLocaleString() + ' 行\n'
      + (this.kind == 'merge' ? 'まとめたあと、元の 2 つに分けることはできません。' : '') + '実行してよろしいですか？')) {
      return;
    }
    this.error = '';
    await this.work(async () => {
      this.progress = '書き換えています…';
      this.cdRef.detectChanges();
      try {
        this.rows = await this.srv.change(this.kind, c.from, c.to, () => this.waiting('')) ?? this.rows;
        this.done = true;
        this.message = '終わりました。' + this.total.toLocaleString() + ' 行を書き換えました。ほかの画面を開いている人は、画面を読み直してください。';
      } catch (e) {
        this.error = '実行できませんでした：' + this.runErr(e);
        console.log('error mstrecode run', e);
      }
    });
  }

  // ===================== ファイルで =====================
  async readFile(ev: Event) {
    const inp = ev.target as HTMLInputElement;
    const f = inp.files?.[0];
    inp.value = '';
    if (!f) {
      return;
    }
    this.reset();
    this.fileName = f.name;
    const text = (await f.text()).replace(/^\uFEFF/, '');
    const cell = (s: string | undefined) => (s ?? '').trim().replace(/^"(.*)"$/, '$1').trim();
    const list = text.split(/\r\n|\r|\n/).map((l, i) => ({ l, no: i + 1 })).filter(e => e.l.trim());
    this.files = list.map(({ l, no }) => {
      const c = l.split(l.includes('\t') ? '\t' : ',');
      const to = cell(c[1]);
      return { no, from: cell(c[0]), to: this.kind == 'goods' ? to.toUpperCase() : to, state: '' as const, cnt: 0, msg: '' };
    }).filter((r, i) => !(i == 0 && /コード/.test(r.from + r.to) || i == 0 && /[^\x20-\x7e]/.test(r.from + r.to)));  // 見出しの行
    if (this.files.length == 0) {
      this.error = 'ファイルに行がありません';
    }
    this.cdRef.detectChanges();
  }

  /** 1 行ずつ確かめる。同じコードが 2 回出てくる行は、順番で結果が変わるので止める */
  async checkFile() {
    this.error = '';
    this.message = '';
    const nf = new Map<string, number>();
    const nt = new Map<string, number>();
    this.files.forEach(r => { nf.set(r.from, (nf.get(r.from) ?? 0) + 1); nt.set(r.to, (nt.get(r.to) ?? 0) + 1); });
    await this.work(async () => {
      const todo = this.files.filter(r => r.state != 'done');
      for (const [i, r] of todo.entries()) {
        this.progress = '確認しています… ' + (i + 1) + ' / ' + todo.length;
        this.cdRef.detectChanges();
        r.cnt = 0;
        if (!r.from || !r.to) {
          r.state = 'ng';
          r.msg = 'コードが 2 つありません';
        } else if ((nf.get(r.from) ?? 0) > 1) {
          r.state = 'ng';
          r.msg = '今のコードが、ファイルの中に 2 回出てきます';
        } else if (nf.has(r.to) || (this.kind != 'merge' && (nt.get(r.to) ?? 0) > 1)) {
          r.state = 'ng';
          r.msg = '新しいコードが、ファイルのほかの行にも出てきます';
        } else {
          try {
            const rows = await this.srv.check(this.kind, [r.from], r.to);
            const ng = rows.filter(e => e.kbn == 'ng');
            r.cnt = rows.filter(e => e.kbn == 'cnt').reduce((a, e) => a + e.cnt, 0);
            r.state = ng.length ? 'ng' : 'ok';
            r.msg = (ng.length ? ng : rows.filter(e => e.kbn == 'warn')).map(e => e.label).join(' ／ ');
          } catch (e) {
            this.error = '確認できませんでした：' + this.errText(e);
            console.log('error mstrecode checkFile', e);
            return;
          }
        }
      }
      this.message = '実行できる行 ' + this.fileOks.length + '、できない行 ' + this.fileNgs.length;
    });
  }

  async runFile() {
    const todo = this.fileOks;
    if (todo.length == 0 || !confirm('接続先：' + this.envName + '\n\n' + this.def.label + '：' + todo.length + ' 件を実行します'
      + (this.fileNgs.length ? '（できない ' + this.fileNgs.length + ' 行は飛ばします）' : '') + '。\n'
      + (this.kind == 'merge' ? 'まとめたあと、元に分けることはできません。\n' : '') + 'よろしいですか？')) {
      return;
    }
    this.error = '';
    await this.work(async () => {
      for (const [i, r] of todo.entries()) {
        this.progress = '書き換えています… ' + (i + 1) + ' / ' + todo.length + '（閉じないでください）';
        this.cdRef.detectChanges();
        try {
          const rows = await this.srv.change(this.kind, [r.from], r.to, () => this.waiting((i + 1) + ' / ' + todo.length + ' 行目：'));
          r.cnt = rows?.filter(e => e.kbn == 'cnt').reduce((a, e) => a + e.cnt, 0) ?? r.cnt;
          r.state = 'done';
          r.msg = '';
        } catch (e) {
          r.state = 'err';
          r.msg = this.runErr(e);
          console.log('error mstrecode runFile', r.from, e);
        }
      }
      this.message = '終わりました。実行した行 ' + todo.filter(r => r.state == 'done').length + '、できなかった行 ' + this.fileNgs.length + '。ほかの画面を開いている人は、画面を読み直してください。';
    });
  }

  stateName(r: FileRow): string {
    return { '': '未確認', ok: '実行できます', ng: 'できません', done: '済', err: 'エラー' }[r.state];
  }

  /** できなかった行を CSV で出す（現行の「エラーログ」。直して読み直せるよう、1・2 列目は元のコード） */
  errFile() {
    const q = (s: string) => '"' + s.replace(/"/g, '""') + '"';
    const body = this.fileNgs.map(r => [r.from, r.to, r.msg].map(q).join(',')).join('\r\n') + '\r\n';
    FileSaver.saveAs(new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8' }), 'コード付け替え_できなかった行.csv');
  }
}
