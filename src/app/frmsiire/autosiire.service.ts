import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import gql from 'graphql-tag';
import { Apollo } from 'apollo-angular';
import { UserService } from './../services/user.service';
import { ClosedayService } from './../services/closeday.service';
import { HatmeiService } from './../frmsupply/hatmei.service';
import { SiimeiService, SiireGroup } from './siimei.service';

/** 在庫種別: 発注（受発注） */
const SPEC_HATCHU = '3';

/** 自動で作った仕入伝票 */
export interface AutoSiireResult {
  made: { denno: number; hdenno: number }[];
  /** 仕入伝票は作ったが、気をつけること（発注残が残った・発注伝票の状況を直せなかった） */
  notes: string[];
}

/**
 * 自動仕入処理: 倉庫で受注伝票のピッキングが完了したときに、その受注の受発注から作った発注伝票のうち、
 * 「自動仕入処理」（trhatden.autoproc）が On で発注残のあるものから、仕入伝票を作る（仕入登録を省くため）。
 *   ・数量は、ピッキングした数（受注明細の受発注の行）と発注残の少ない方。発注残が残ったものは知らせる（仕入登録で処理する）
 *   ・手で仕入登録を済ませた発注は発注残が無いので、何も作らない（何度呼んでも二重には作らない）
 *   ・入荷日は今日、担当者は発注伝票の担当者、作成者はピッキングした人
 */
@Injectable({
  providedIn: 'root'
})
export class AutosiireService {
  private usrsrv = inject(UserService);
  private closesrv = inject(ClosedayService);
  private hmisrv = inject(HatmeiService);
  private smisrv = inject(SiimeiService);
  private apollo = inject(Apollo);

  /** @param lines 受注明細（在庫種別が受発注の行だけを使う） */
  async run(jdenno: number, lines: { gcode: string | null; suu: number | null; spec?: string | null }[]): Promise<AutoSiireResult> {
    const ret: AutoSiireResult = { made: [], notes: [] };
    // ピッキングした数（商品ごと）
    const picked = new Map<string, number>();
    for (const l of lines) {
      const g = (l.gcode ?? '').trim();
      if (g && l.spec == SPEC_HATCHU && Number(l.suu) > 0) {
        picked.set(g, (picked.get(g) ?? 0) + Number(l.suu));
      }
    }
    if (picked.size == 0) {
      return ret;
    }
    const Get = gql`
      query get_autosiire($id: smallint!, $jdno: Int!) {
        trhatden(where: {id: {_eq: $id}, autoproc: {_eq: true}, trhatmeis: {jdenno: {_eq: $jdno}}}, order_by: {denno: asc}) { denno }
      }`;
    const res = await firstValueFrom(this.apollo.query<{ trhatden: { denno: number }[] }>({
      query: Get, fetchPolicy: 'network-only', variables: { id: this.usrsrv.compid, jdno: jdenno }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('発注伝票を読めませんでした');
    }
    if (res.data.trhatden.length == 0) {
      return ret;
    }
    const { heads, lines: open } = await this.smisrv.openOrders(res.data.trhatden.map(h => h.denno));
    const groups: SiireGroup[] = [];
    const rest: number[] = [];
    for (const head of heads.sort((a, b) => a.denno - b.denno)) {
      const ls = open.filter(l => l.denno == head.denno && Number(l.jdenno) == jdenno && l.hatzn > 0).map(l => {
        const g = l.gcode.trim();
        const recv = Math.min(l.hatzn, picked.get(g) ?? 0);
        picked.set(g, (picked.get(g) ?? 0) - recv);
        if (recv < l.hatzn && !rest.includes(head.denno)) {
          rest.push(head.denno);
        }
        return { ...l, recv };
      }).filter(l => l.recv > 0);
      if (ls.length) {
        groups.push({ head, lines: ls });
      }
    }
    if (rest.length) {
      ret.notes.push('発注伝票 ' + rest.join('・') + ' に発注残があります');
    }
    if (groups.length == 0) {
      return ret;
    }

    const inday = this.usrsrv.formatDate(new Date());
    await this.closesrv.load();
    if (this.closesrv.isClosed(inday)) {
      throw new Error('今日は締め日（' + this.closesrv.closeday + '）以前です');
    }
    const last = Number(await this.usrsrv.getNumber('sdenno', groups.length));
    if (!last) {
      throw new Error('仕入伝票番号を採番できませんでした');
    }
    const by = this.usrsrv.staff?.code ?? '';
    const { siiden, siimei, zaiko, made } = this.smisrv.buildSiire(last - groups.length + 1, groups, inday,
      g => g.head.tcode || by, g => '受注伝票' + jdenno + 'のピッキング完了で発注伝票' + g.head.denno + 'から自動作成');
    await this.smisrv.insSiiden(siiden, siimei, zaiko);
    ret.made = made;
    // 発注明細の入荷済の印・発注伝票の状況
    try {
      await this.smisrv.refreshHatden(made.map(m => m.hdenno), inday, m => this.hmisrv.getHdsta(m));
    } catch (e) {
      console.log('error autosiire refreshHatden', e);
      ret.notes.push('発注伝票 ' + made.map(m => m.hdenno).join('・') + ' の状況を直せませんでした');
    }
    return ret;
  }
}
