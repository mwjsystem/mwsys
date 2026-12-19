import { Injectable, inject } from '@angular/core';
import { Apollo } from 'apollo-angular';
import gql from 'graphql-tag';
import { firstValueFrom } from 'rxjs';
import { UserService } from './../services/user.service';
import { BunruiService } from './../services/bunrui.service';
import { Master, NewGroup, NewRow, newTanka } from './newgoods-parse';

/** 新規品番取込（/mstprice/new）の読み書き */
@Injectable({
  providedIn: 'root'
})
export class NewgoodsService {
  private apollo = inject(Apollo);
  private usrsrv = inject(UserService);
  private bunsrv = inject(BunruiService);

  /** シートの品番・商品コード・JAN について、マスタの今の中身を読む */
  async master(keys: { codes: string[]; gcodes: string[]; jans: string[] }): Promise<Master> {
    await this.usrsrv.compidReady;
    const kbn = await this.bunsrv.qryBunrui();
    const Get = gql`
      query newgoods_master($id: smallint!, $codes: [String!]!, $gcodes: [String!]!, $jans: [String!]!) {
        msggroup(where: {id: {_eq: $id}, code: {_in: $codes}}) { code name }
        msgoods(where: {id: {_eq: $id}, _or: [{gcode: {_in: $gcodes}}, {jan: {_in: $jans}}]}) { gcode code jan }
        msvendor(where: {id: {_eq: $id}}) { code }
      }`;
    type Res = { msggroup: { code: string; name: string | null }[]; msgoods: { gcode: string; code: string; jan: string | null }[]; msvendor: { code: string }[] };
    const res = await firstValueFrom(this.apollo.query<Res>({
      query: Get, fetchPolicy: 'no-cache', variables: { id: this.usrsrv.compid, ...keys }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('商品マスタを読めませんでした');
    }
    const map = (k: string) => new Map((kbn[k] ?? []).map(e => [String(e.value ?? '').trim(), String(e.viewval ?? '').trim()] as const));
    const kata = (s: string) => s.normalize('NFKC').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
    return {
      category: map('category'), subcat: map('subcat'), vendors: new Set(res.data.msvendor.map(e => String(e.code).trim())),
      groups: new Map(res.data.msggroup.map(e => [e.code, e.name ?? ''])),
      goods: new Map(res.data.msgoods.map(e => [e.gcode, e.code])),
      jans: new Map(res.data.msgoods.filter(e => e.jan).map(e => [String(e.jan).trim(), e.gcode])),
      // カナだけを半角にして、英数字や記号は残す
      kana: s => kata(s).replace(/[ァ-ヴー・]+/g, t => this.usrsrv.convKana(t))
    };
  }

  /** 登録する。1 つのトランザクションで書く（エラーなら何も変わらない） */
  async save(rows: NewRow[], groups: NewGroup[]): Promise<void> {
    const id = this.usrsrv.compid;
    const by = this.usrsrv.staff?.code;
    const now = new Date();
    const codes = new Set(rows.map(r => r.code));
    const news = groups.filter(g => codes.has(g.code));
    const olds = [...codes].filter(c => !news.some(g => g.code == c));
    // 登録済みのグループは更新者だけ書く（商品マスタの操作ログの記録者になる）
    const Save = gql`
      mutation newgoods_save($id: smallint!, $olds: [String!]!, $upd: msggroup_set_input!, $grps: [msggroup_insert_input!]!,
        $gds: [msgoods_insert_input!]!, $tnk: [msgtanka_insert_input!]!, $zai: [msgzai_insert_input!]!) {
        update_msggroup(where: {id: {_eq: $id}, code: {_in: $olds}}, _set: $upd) { affected_rows }
        insert_msggroup(objects: $grps) { affected_rows }
        insert_msgoods(objects: $gds) { affected_rows }
        insert_msgtanka(objects: $tnk) { affected_rows }
        insert_msgzai(objects: $zai) { affected_rows }
      }`;
    const res = await firstValueFrom(this.apollo.mutate<{ insert_msgoods: mwI.AffectedRows }>({
      mutation: Save, fetchPolicy: 'no-cache', variables: {
        id, olds, upd: { updated_by: by, updated_at: now },
        grps: news.map(g => ({ id, ...g, gkbn: '0', created_at: now, created_by: by, updated_at: now, updated_by: by })),
        gds: rows.map(r => ({
          id, code: r.code, gcode: r.gcode, gtext: r.gtext, size: r.size, color: r.color, unit: r.unit, jan: r.jan || null, gskbn: '0', tkbn: '0',
          send: r.send, koguchi: r.koguchi, max: r.max, weight: r.weight, lot: r.lot, vgcode: r.vgcode
        })),
        tnk: rows.map(r => ({ id, gcode: r.gcode, day: r.day, ...newTanka(r) })),
        // 在庫品は、自分自身を構成品に持つ（受注の在庫の引き当てに使う）
        zai: rows.map(r => ({ id, gcode: r.gcode, zcode: r.gcode, irisu: 1 }))
      }
    }));
    if (res.error || !res.data) {
      throw res.error ?? new Error('結果がありません');
    }
  }
}
