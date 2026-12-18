import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Apollo } from 'apollo-angular';
import gql from 'graphql-tag';
import { firstValueFrom } from 'rxjs';
import { UserService } from './../services/user.service';
import { CUTOVER_DONE } from './../services/nas.service';
import { JDST } from './ship-forms';

/** 出荷指示フォルダ未作成の受注（1 伝票） */
export interface ShipTodo {
  denno: number;
  mcode: string;
  /** 受注先の名前（顧客マスタ） */
  mname: string;
  hcode: string | null;
  jdstatus: string | null;
}

/** 出荷指示フォルダ未作成とみなす受注ステータス（受注一覧・出荷指示の「未作成」と同じ） */
export const SHIP_TODO_STATUS: string[] = [JDST.TOROKU, JDST.KEEP_FAX, JDST.KEEP_CHANGED, JDST.KEEP_OK, JDST.KEEP_SHORT];
/** デスクトップ通知を出す時間帯（現行の伝票一覧表マクロは 12:00 に、未作成の伝票を担当者にメールしていた） */
export const ALERT_FROM = '11:30';
export const ALERT_TO = '18:00';
/** 確かめる間隔 */
const INTERVAL_MS = 10 * 60 * 1000;
/** 最後に通知した内容（同じ内容は繰り返し通知しない。タブを複数開いていても 1 回にする） */
const NOTIFIED_KEY = 'MWSYS_SHIPALERT';

const ymd = (d: Date): string => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const hhmm = (d: Date): string => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');

/**
 * 出荷指示フォルダの作成漏れの知らせ（現行の「【チェック用】伝票一覧表.xlsm」の「出荷フォルダ未作成伝票一覧」メールの置き換え）。
 * NAS は見ずに DB で判定する: 出荷予定日が今日・自分の担当・受注ステータスが出荷指示フォルダ作成済（30）より前の受注。
 *   ・ホーム画面に一覧を出す（listMine）
 *   ・新システムを開いているあいだ、ALERT_FROM〜ALERT_TO に 10 分おきに確かめ、あればデスクトップ通知を出す（start）
 * デスクトップ通知は、テスト環境か本番稼働の後だけ（本番稼働の前は、出荷指示フォルダを現行のマクロで作っているため）
 */
@Injectable({
  providedIn: 'root'
})
export class ShipAlertService {
  private usrsrv = inject(UserService);
  private apollo = inject(Apollo);
  private router = inject(Router);
  private started = false;

  /** このブラウザでデスクトップ通知が使えるか */
  get supported(): boolean {
    return typeof window.Notification === 'function';
  }

  /** デスクトップ通知の許可（'granted' = 許可済、'denied' = ブロック、'default' = まだ聞いていない） */
  get permission(): NotificationPermission | 'unsupported' {
    return this.supported ? Notification.permission : 'unsupported';
  }

  /** デスクトップ通知を出す環境か（テスト環境、または本番稼働の後） */
  get enabled(): boolean {
    return localStorage.getItem('MWSYS_DB') != null || CUTOVER_DONE;
  }

  /** デスクトップ通知の許可を求める（ボタンを押した処理の中で呼ぶ） */
  async requestPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (!this.supported) {
      return 'unsupported';
    }
    const p = await Notification.requestPermission();
    if (p == 'granted') {
      this.check(true);
    }
    return p;
  }

  /** 自分の担当で、出荷予定日が今日・出荷指示フォルダ未作成の受注（返品・削除済を除く） */
  async listMine(): Promise<ShipTodo[]> {
    const staff = await this.usrsrv.staffReady;
    if (!staff?.code) {
      return [];
    }
    const id = this.usrsrv.compid;
    const Get = gql`
      query ship_todo($where: trjyuden_bool_exp!) {
        trjyuden(where: $where, order_by: {denno: asc}) { denno mcode hcode jdstatus denku }
      }`;
    const where = {
      _and: [
        { id: { _eq: id } },
        { sday: { _eq: ymd(new Date()) } },
        { tcode: { _eq: staff.code } },
        { jdstatus: { _in: SHIP_TODO_STATUS } },
        { _or: [{ del: { _is_null: true } }, { del: { _eq: false } }] }
      ]
    };
    type Row = { denno: number; mcode: string; hcode: string | null; jdstatus: string | null; denku: number | null };
    const res = await firstValueFrom(this.apollo.query<{ trjyuden: Row[] }>({
      query: Get, fetchPolicy: 'network-only', variables: { where }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('no data');
    }
    const rows = res.data.trjyuden.filter(r => r.denku != 2);
    const names = await this.memberNames([...new Set(rows.map(r => r.mcode).filter(m => !!m))]);
    return rows.map(r => ({ denno: r.denno, mcode: r.mcode, mname: names.get(r.mcode) ?? '', hcode: r.hcode, jdstatus: r.jdstatus }));
  }

  private async memberNames(mcds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    if (mcds.length == 0) {
      return map;
    }
    const Get = gql`query ship_todo_member($id: smallint!, $m: [String!]!) { msmember(where: {id: {_eq: $id}, mcode: {_in: $m}}) { mcode sei mei } }`;
    const res = await firstValueFrom(this.apollo.query<{ msmember: { mcode: string; sei: string | null; mei: string | null }[] }>({
      query: Get, variables: { id: this.usrsrv.compid, m: mcds }
    }));
    res.data?.msmember.forEach(m => map.set(m.mcode, ((m.sei ?? '') + ' ' + (m.mei ?? '')).trim()));
    return map;
  }

  /** 定期的な確認を始める（アプリの起動時に 1 回呼ぶ。ログインして担当者が分かってから動く） */
  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.usrsrv.staffReady.then(() => {
      this.check();
      window.setInterval(() => this.check(), INTERVAL_MS);
    });
  }

  /**
   * 確かめて、未作成があればデスクトップ通知を出す。
   * 前に通知したのと同じ伝票の組み合わせなら出さない（force のときは出す）
   */
  async check(force = false): Promise<void> {
    if (!this.enabled || this.permission != 'granted') {
      return;
    }
    const now = new Date();
    if (!force && (hhmm(now) < ALERT_FROM || hhmm(now) >= ALERT_TO)) {
      return;
    }
    try {
      const rows = await this.listMine();
      const key = ymd(now) + ':' + rows.map(r => r.denno).join(',');
      if (rows.length == 0 || (!force && localStorage.getItem(NOTIFIED_KEY) == key)) {
        return;
      }
      localStorage.setItem(NOTIFIED_KEY, key);
      const head = rows.slice(0, 5).map(r => r.denno + ' ' + r.mname).join('\n');
      const n = new Notification('出荷指示フォルダ未作成 ' + rows.length + ' 件（今日出荷）', {
        body: head + (rows.length > 5 ? '\nほか ' + (rows.length - 5) + ' 件' : '') + '\nクリックすると受注一覧・出荷指示を開きます',
        tag: 'mwsys-shipalert',
        requireInteraction: true
      });
      n.onclick = () => {
        window.focus();
        this.router.navigate(['/frmship']);
        n.close();
      };
    } catch (e) {
      // 知らせられなくても、ほかの画面には影響させない
      console.log('error shipalert', e);
    }
  }
}
