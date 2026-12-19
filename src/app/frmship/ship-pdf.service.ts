import { Injectable, inject } from '@angular/core';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { PdfService } from './../services/pdf.service';
import { CHECKERS, DenForm, isObi, shipNote } from './ship-forms';
import { AMAZON_BILL, AMAZON_VENDOR, amazonWindow, isAmazon } from './../share/amazon';
import { barcodeCanvas, code39 } from './../services/barcode';
import { AmazonLabel, LabelOption, amazonLabelDoc } from './amazon-label';

/** 住所（msmadr） */
export interface ShipAdr { mcode: string; eda: number; zip: string | null; region: string | null; local: string | null; street: string | null; extend: string | null; extend2: string | null; adrname: string | null; tel?: string | null }
/** 受注明細（trjyumei + 商品マスタの単位・棚番） */
export interface ShipLine { line: number; gcode: string; gtext: string; suu: number; touttanka: number; toutmoney: number; taxrate: string | null; mmemo: string | null; unit: string | null; tanano: string | null; jan?: string | null; spec?: string | null; scode?: string | null; tinmoney?: number }
/** 会社情報（mssystem） */
export interface ShipSystem { kname: string | null; invno: string | null; zip: string | null; adr: string | null; tel: string | null; fax: string | null }

/** 帳票 1 件分のデータ（ShipService が組み立てる） */
export interface ShipDoc {
  denno: number;
  mcode: string;
  ncode: string;
  /** 受注先・納品先が違う（または別納品先の住所）か */
  betsuno: boolean;
  /** 受注先の名前・住所 */
  orderer: { name: string; adr?: ShipAdr };
  /** 納品先の名前・住所 */
  nsaki: { name: string; adr?: ShipAdr };
  /** 依頼主（受注伝票の依頼主住所）。無ければ undefined */
  irai?: { name: string; adr?: ShipAdr };
  /** 出荷日（yyyy-mm-dd。出荷指示の日付） */
  sday: string;
  /** 出荷予定日（yyyy-mm-dd） */
  yday?: string | null;
  /** 受付日（yyyy-mm-dd） */
  day?: string | null;
  /** 商品の税抜合計（送料・手数料・値引きを除く） */
  gtotal?: number;
  /** 担当者コード */
  tcode?: string | null;
  /** 売上日（yyyy-mm-dd） */
  uday: string | null;
  okurino: string | null;
  okurisuu: number | null;
  /** 配送コード・配送伝票名 */
  hcode: string;
  hname: string;
  /** 担当者名（姓名） */
  staffName: string;
  /** 支払方法 */
  payName: string;
  /** キープ（キープ表FAX済 など） */
  keep: string;
  /** キープ表を倉庫に FAX した伝票（trkeep がある）。出荷指示書に「キープ表FAX済」と出す */
  keepFax?: boolean;
  dmemo: string;
  nmemo: string;
  /** 出荷指示書備考。出荷指示書の注意書きだけに出す（納品書には出さない） */
  smemo?: string;
  /** 金額（返品は負の値にしてある） */
  total: number;
  taxtotal: number;
  zeinuki: number;
  total8: number;
  total10: number;
  lines: ShipLine[];
  system: ShipSystem;
  /** 出荷指示書の QR コード（倉庫のスマホでピッキングの画面を開く URL）。空なら出さない */
  pickUrl?: string;
  /** 客先伝票番号（Amazon は PO 番号） */
  cusden?: string | null;
  /** 同梱の注意（「123 を同梱」「123 に同梱」）。出荷指示書の注意書きに出す */
  dokon?: string;
  /** 送り状 CSV に使う値（配達指定日・時間帯・送り状備考・代引・営業所止め） */
  okuri?: { hday: string | null; htime: string | null; omemo: string | null; daibiki: number | null; daibzei: number | null; eidome: string | boolean | null; eicode: string | null };
}

const yen = (v: number | null | undefined): string => Number(v ?? 0).toLocaleString('ja-JP');
const jday = (day: string | null): string => {
  if (!day) {
    return '';
  }
  const [y, m, d] = day.split('-');
  return y + '年' + Number(m) + '月' + Number(d) + '日';
};
const zip = (z: string | null | undefined): string => z ? '〒' + z.replace(/^(\d{3})(\d{4})$/, '$1-$2') : '';
/** 住所を 2 行（都道府県～番地 / 建物）にする */
const adrLines = (a?: ShipAdr): string[] => a
  ? [[a.region, a.local, a.street].filter(e => e).join(''), [a.extend, a.extend2].filter(e => e).join(' ')].filter(e => e)
  : [];
const lines = (s: string): string[] => (s ?? '').split(/\r?\n/).filter(e => e.trim());

/** 細い罫線の表 */
const thin = {
  hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: '#555555', vLineColor: '#555555',
  paddingLeft: () => 3, paddingRight: () => 3, paddingTop: () => 1, paddingBottom: () => 1
};

/**
 * 出荷指示の帳票（PDF）の作成。様式は現行の Excel マクロ「伝票一括処理.xlsm」に合わせる。
 *   ・納品書（A5 横。form1 / form2）: 帳票タイプ（受注伝票の納品書タイプ）でタイトル・文言・金額の有無が変わる
 *   ・出荷指示書（A4 縦。form3）: 倉庫の作業用
 */
@Injectable({
  providedIn: 'root'
})
export class ShipPdfService {
  private pdfsrv = inject(PdfService);

  /** 納品書（帳票タイプ form の様式） */
  async nohin(d: ShipDoc, form: DenForm): Promise<Blob> {
    return this.pdfsrv.createPdf(this.nohinDoc(d, form));
  }

  /** 出荷指示書 */
  async shiji(d: ShipDoc, form: DenForm | undefined): Promise<Blob> {
    return this.pdfsrv.createPdf(this.shijiDoc(d, form));
  }

  /** Amazon 用の納品書（A4 縦。現行の「amazon納品書作成バーコードフォントバージョン.xlsm」の様式） */
  async amazon(d: ShipDoc): Promise<Blob> {
    return this.pdfsrv.createPdf(this.amazonDoc(d));
  }

  /** Amazon 納品の JAN シール（エーワン 65 面）。frame = true は位置合わせ用の枠だけ */
  async amazonLabel(labels: AmazonLabel[], opt: LabelOption, frame = false): Promise<Blob> {
    return this.pdfsrv.createPdf(amazonLabelDoc(labels, opt, frame));
  }

  /**
   * Amazon 用の納品書。上の点線の枠は箱に貼るラベル（梱包商品の種類・納品先・PO 番号のバーコード）。
   * 明細の SKU・モデル番号は JAN（取込で JAN から商品を探しているので、発注 CSV の製品コード・モデル番号と同じ）
   */
  private amazonDoc(d: ShipDoc): TDocumentDefinitions {
    const po = (d.cusden ?? '').trim();
    if (!po) {
      throw new Error('PO 番号（客先伝票番号）がありません');
    }
    const bar = code39(po);
    const adr = d.nsaki.adr;
    // pdfmake は描いた要素を書き換えるので、2 か所に出す住所は毎回作る
    const shipTo = (): Content[] => [
      { text: adr?.zip ? adr.zip.replace(/^(\d{3})(\d{4})$/, '$1-$2') : '' },
      ...adrLines(adr).map(t => ({ text: t }))
    ];
    const box = (t: string): Content => ({ text: '□ ' + t, margin: [0, 1, 0, 1] });
    const blank = (w: number): Content => ({ canvas: [{ type: 'line', x1: 0, y1: 10, x2: w, y2: 10, lineWidth: 0.6 }] });
    const field = (label: string): Content => ({
      columns: [{ text: label, width: 50, alignment: 'right', margin: [0, 2, 4, 0] }, { width: 80, stack: [blank(80)] },
        { text: '発売日', width: 34, alignment: 'right', margin: [0, 2, 4, 0] }, { width: 70, stack: [blank(70)] }]
    });
    const items = d.lines.filter(l => Number(l.suu ?? 0) > 0);
    const total = items.reduce((s, l) => s + Number(l.suu ?? 0), 0);
    const head: TableCell[] = ['SKU', 'モデル番号', '商品名', '確認済み']
      .map((t, i) => ({ text: t, bold: true, alignment: i == 3 ? 'right' : 'left' }));
    const body: TableCell[][] = items.map(l => [
      l.jan ?? l.gcode, l.jan ?? l.gcode, l.gtext ?? '', { text: yen(l.suu), alignment: 'right' }
    ]);
    body.push([{ text: 'Total', bold: true }, '', '', { text: yen(total), bold: true, alignment: 'right' }]);
    const dot = { hLineWidth: () => 0.6, vLineWidth: () => 0.6, hLineColor: '#5577aa', vLineColor: '#5577aa',
      hLineStyle: () => ({ dash: { length: 1, space: 2 } }), vLineStyle: () => ({ dash: { length: 1, space: 2 } }),
      paddingLeft: () => 12, paddingRight: () => 12, paddingTop: () => 10, paddingBottom: () => 10 };

    return {
      pageSize: 'A4',
      pageMargins: [36, 30, 36, 30],
      info: { title: 'Amazon 納品書 ' + po },
      defaultStyle: { fontSize: 9, lineHeight: 1.15 },
      header: (page: number, pages: number) => ({ text: 'page ' + page + ' of ' + pages, alignment: 'right', fontSize: 8, margin: [0, 10, 20, 0] }),
      content: [
        {
          table: {
            widths: ['*'],
            body: [[{
              stack: [
                {
                  columns: [
                    { width: 150, stack: [{ text: '【梱包商品】', margin: [0, 0, 0, 4] }, { columns: [
                      { width: 70, stack: ['書籍', 'ミュージック', 'DVD/VHS', 'ソフトウェア', 'TVゲーム'].map(box) },
                      { width: 70, stack: ['家電', 'キッチン', 'おもちゃ', 'スポーツ', 'ビューティー', '時計', 'ベビー', 'アパレル'].map(box) }
                    ] }] },
                    { width: '*', stack: [
                      { text: '【発売日前商品を含む場合】', margin: [0, 0, 0, 4] },
                      { columns: [{ width: 130, stack: [box('すべて')] }, { text: '発売日', width: 34, alignment: 'right', margin: [0, 2, 4, 0] }, { width: 70, stack: [blank(70)] }] },
                      box('一部含む'),
                      field('ISBN/JAN'), field('ISBN/JAN'), field('ISBN/JAN'),
                      { stack: shipTo(), margin: [0, 18, 0, 0], fontSize: 10 }
                    ] }
                  ]
                },
                {
                  margin: [0, 10, 0, 0],
                  columns: [
                    { width: 230, stack: [barcodeCanvas(bar, 210, 34)] },
                    { width: '*', text: d.nsaki.name, bold: true, fontSize: 12 }
                  ]
                },
                { text: [{ text: 'PO番号　　　', bold: true }, { text: po, bold: true }], fontSize: 11, margin: [0, 12, 0, 0] }
              ]
            }]]
          },
          layout: dot
        },
        {
          margin: [40, 14, 0, 6],
          columns: [
            { width: 160, text: [{ text: 'PO番号　　', bold: true }, { text: po, bold: true }], fontSize: 12, margin: [0, 10, 0, 0] },
            { width: '*', stack: [barcodeCanvas(bar, 260, 34)] }
          ]
        },
        { text: 'POの詳細：', margin: [0, 4, 0, 2] },
        {
          margin: [20, 0, 0, 8],
          table: {
            widths: [80, '*'],
            body: [
              ['PO番号', po],
              ['着荷ウィンドウ：', amazonWindow(d.dmemo)],
              ['出荷日：', jday(d.sday)]
            ]
          },
          layout: 'noBorders'
        },
        { text: [{ text: '送信者：　　', bold: true, fontSize: 11 }, (d.system.kname ?? '') + ' (' + AMAZON_VENDOR + ')'], margin: [40, 0, 0, 10] },
        {
          columns: [
            { width: '*', stack: [{ text: '配送先住所：', margin: [20, 0, 0, 6] }, ...shipTo(),{ text: d.nsaki.name, margin: [0, 10, 0, 0] }] },
            { width: '*', stack: [{ text: '請求先住所：', margin: [20, 0, 0, 6] }, { text: AMAZON_BILL.zip },
              ...AMAZON_BILL.lines.map(t => ({ text: t })), { text: AMAZON_BILL.name, margin: [0, 10, 0, 0] }] }
          ],
          margin: [0, 0, 0, 20]
        },
        {
          table: { headerRows: 1, dontBreakRows: true, widths: [100, 100, '*', 40], body: [head, ...body] },
          layout: {
            hLineWidth: (i: number, node: { table: { body: unknown[] } }) => i == 1 || i == node.table.body.length - 1 ? 0.6 : 0,
            vLineWidth: () => 0, paddingTop: () => 4, paddingBottom: () => 4
          }
        }
      ]
    };
  }

  /** キープ表（A4 縦。倉庫へ FAX して在庫を確保してもらう。実物の商品だけを載せる） */
  async keep(d: ShipDoc, url: string): Promise<Blob> {
    return this.pdfsrv.createPdf(this.keepDoc(d, url));
  }

  private keepDoc(d: ShipDoc, url: string): TDocumentDefinitions {
    const now = new Date();
    // 実物の商品の明細はすべて載せる（数量が未入力の明細も、倉庫で確かめられるように載せる）
    const items = d.lines.filter(l => shipNote(l.gcode ?? '', l.gtext ?? '', d.mcode).check && Number(l.suu ?? 0) >= 0);
    const head: TableCell[] = ['No', '商品コード', '数量', '商品名', '棚番', '確保数', '備考']
      .map(t => ({ text: t, alignment: 'center', fillColor: '#bbbbbb', fontSize: 8 }));
    const body: TableCell[][] = items.map(l => [
      { text: String(l.line), fontSize: 8 },
      { text: l.gcode ?? '', fontSize: 12, bold: true },
      { text: l.suu ? yen(l.suu) : '', fontSize: Number(l.suu) != 1 ? 14 : 12, bold: Number(l.suu) != 1 },
      { text: (l.gtext ?? '') + (l.mmemo ? '\n' + l.mmemo : ''), fontSize: 8 },
      { text: l.tanano ? '棚' + l.tanano : '', fontSize: 11, bold: true },
      '',
      ''
    ]);
    if (body.length == 0) {
      body.push([{ text: '確保する商品がありません', colSpan: 7, alignment: 'center' }, '', '', '', '', '', '']);
    }
    const info: TableCell[][] = [
      [{ text: '伝票No:', alignment: 'right' }, { text: String(d.denno), fontSize: 14 }],
      [{ text: '出荷予定日:', alignment: 'right' }, { text: jday(d.yday ?? null), fontSize: 12 }],
      ...(d.sday ? [[{ text: '出荷日:', alignment: 'right' }, { text: jday(d.sday), fontSize: 12 }] as TableCell[]] : []),
      [{ text: '担当者:', alignment: 'right' }, { text: d.staffName, fontSize: 12 }],
      [{ text: '配送伝票:', alignment: 'right' }, { text: d.hname, fontSize: 12 }],
      [{ text: 'FAX日時:', alignment: 'right' }, now.toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })]
    ];
    return {
      pageSize: 'A4',
      pageMargins: [28, 30, 28, 40],
      info: { title: 'キープ表 ' + d.denno },
      defaultStyle: { fontSize: 9, lineHeight: 1.1 },
      header: (page: number, pages: number) => ({ text: 'Page : ' + page + '/' + pages, alignment: 'right', fontSize: 7, margin: [0, 10, 20, 0] }),
      footer: () => ({ columns: [{ text: d.orderer.name + '　　様' }, { text: 'キープ表　伝票No:' + d.denno, alignment: 'right' }], margin: [28, 10, 28, 0], fontSize: 9 }),
      content: [
        {
          columns: [
            {
              width: '*',
              stack: [
                { table: { widths: [140], body: [[{ text: 'キープ表', fontSize: 18, alignment: 'center' }]] } },
                { text: d.orderer.name + '　　様', fontSize: 15, bold: true, margin: [0, 10, 0, 2] },
                { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 300, y2: 0, lineWidth: 0.8 }] },
                d.betsuno ? { text: '納入先：' + d.nsaki.name + '　様', margin: [0, 4, 0, 0] } : { text: '' }
              ]
            },
            { width: 170, table: { widths: [56, '*'], body: info }, layout: 'noBorders' },
            { width: 80, stack: [{ qr: url, fit: 72, alignment: 'center', eccLevel: 'M' }, { text: 'キープ確認', fontSize: 7, alignment: 'center' }] }
          ]
        },
        {
          margin: [0, 8, 0, 6],
          table: { widths: ['*'], heights: [30], body: [[{ text: [...lines(d.dmemo), ...lines(d.nmemo)].join('\n'), fontSize: 10 }]] },
          layout: thin
        },
        { text: '在庫を確認して確保してください。スマホで右上の QR コードを読み、商品のバーコードを読んで確保数を入力してください。', fontSize: 8, margin: [0, 0, 0, 4] },
        {
          table: { headerRows: 1, dontBreakRows: true, widths: [14, 130, 36, '*', 46, 46, 70], heights: (i: number) => i == 0 ? 10 : 30, body: [head, ...body] },
          layout: thin
        }
      ]
    };
  }

  private nohinDoc(d: ShipDoc, form: DenForm): TDocumentDefinitions {
    const money = form.kingaku != '表示なし';
    // 宛先: 納品先宛の様式は納品先の名前、それ以外は受注先の住所と名前
    const to = form.ate == '納品先' ? d.nsaki : d.orderer;
    const toStack: Content[] = [
      ...(form.ate == '納品先' ? [] : [{ text: zip(to.adr?.zip) }, ...adrLines(to.adr).map(t => ({ text: t }))]),
      { text: to.name + '　　様', fontSize: 14, margin: [0, 4, 0, 1] },
      {
        canvas: [{ type: 'line', x1: 0, y1: 0, x2: 260, y2: 0, lineWidth: 0.8 }]
      },
      { text: 'お客様コード：　' + (form.ate == '納品先' ? d.ncode : d.mcode), margin: [10, 2, 0, 0] }
    ];
    // 消費税の内訳（現行と同じ計算: 両方あるときは 10% 対象の税込額 / 11 を 10% 分の税とする）
    let tax8 = 0;
    let tax10 = 0;
    if (!d.total8) {
      tax10 = d.taxtotal;
    } else if (!d.total10) {
      tax8 = d.taxtotal;
    } else {
      tax10 = Math.round(d.total10 / 11);
      tax8 = d.taxtotal - tax10;
    }
    if (money) {
      toStack.push({
        margin: [40, 2, 0, 0],
        table: {
          widths: [60, 70, '*'],
          body: [
            ['(8%対象)', { text: '¥' + yen(d.total8), alignment: 'right' }, '(消費税 ¥' + yen(tax8) + ' )'],
            ['(10%対象)', { text: '¥' + yen(d.total10), alignment: 'right' }, '(消費税 ¥' + yen(tax10) + ' )']
          ]
        },
        layout: { defaultBorder: false, paddingTop: () => 0, paddingBottom: () => 0 }
      });
    }
    // 発行元: 自社、または受注先・依頼主の住所
    const issuer = form.issuer == '受注先' ? d.orderer : form.issuer == '依頼主' ? d.irai : undefined;
    const fromStack: Content[] = [
      { text: form.dayText + ' ' + jday(d.uday ?? d.sday) },
      { text: '伝票No: ' + d.denno, margin: [0, 0, 0, 6] },
      ...(issuer
        ? [{ text: zip(issuer.adr?.zip) }, ...adrLines(issuer.adr).map(t => ({ text: t })), { text: issuer.name }] as Content[]
        : [
          { text: d.system.zip ? '〒' + d.system.zip : '' },
          { text: d.system.adr ?? '' },
          { text: d.system.kname ?? '', fontSize: 10 },
          { text: 'TEL：' + (d.system.tel ?? '') + '　FAX：' + (d.system.fax ?? '') },
          { text: d.system.invno ? '登録番号：' + d.system.invno : '', margin: [10, 2, 0, 0] },
          { text: '注)＊印は軽減税率(8%)適用商品', margin: [10, 0, 0, 0] }
        ] as Content[])
    ];
    const head: TableCell[] = ['No', '商品コード', '商品名', '商品備考', '数量', '単位', '単価', '金額', '']
      .map(t => ({ text: t, alignment: 'center', fillColor: '#cccccc' }));
    const body: TableCell[][] = d.lines.map(l => [
      String(l.line), l.gcode ?? '', l.gtext ?? '', { text: l.mmemo ?? '', fontSize: 7 },
      { text: yen(l.suu), alignment: 'right' }, l.unit ?? '',
      { text: money ? yen(l.touttanka) : '', alignment: 'right' },
      { text: money ? yen(l.toutmoney) : '', alignment: 'right' },
      money && String(l.taxrate) == '8' ? '＊' : ''
    ]);
    // 明細が少ないときは 10 行になるように空行を足す（現行の様式と同じ見た目）
    while (body.length < 10) {
      body.push(['', '', '', '', '', '', '', '', '']);
    }
    // 下段: 納入先（受注先と違うとき）・備考と、支払方法・送り状番号
    const showNsaki = d.betsuno && form.issuer != '受注先';
    const memo = [...lines(d.dmemo), ...lines(d.nmemo)].join('\n');
    const right: Content[] = [];
    if (form.issuer != '受注先') {
      right.push({ text: 'お支払方法：' + d.payName });
    }
    if (form.dokon != 'する' && d.okurino) {
      right.push({ text: '送り状№：' + d.okurino });
    }
    if (form.title == '受領書') {
      right.push({ table: { widths: [80], heights: [12, 50], body: [[{ text: '受領印', alignment: 'center' }], ['']] }, margin: [20, 4, 0, 0] });
    }
    let notice = '';
    if (form.kingaku == '御請求額' && /^銀振/.test(d.payName)) {
      notice = '※お振込みの際、お名前及びお客様コード(' + d.mcode + ')をご入力頂きますようお願い申し上げます';
    } else if (form.title.startsWith('領収書')) {
      notice = '領収書の再発行はできません。 大切に保管してください';
    }

    return {
      pageSize: 'A5',
      pageOrientation: 'landscape',
      pageMargins: [24, 20, 24, 14],
      info: { title: form.title + ' ' + d.denno },
      defaultStyle: { fontSize: 8, lineHeight: 1.0 },
      header: (page: number, pages: number) => ({ text: 'Page : ' + page + '/' + pages, alignment: 'right', fontSize: 7, margin: [0, 8, 16, 0] }),
      content: [
        { text: form.title, fontSize: 15, bold: true, alignment: 'center', margin: [0, 0, 0, 2] },
        { columns: [{ width: '*', stack: toStack }, { width: 200, stack: fromStack }], columnGap: 10 },
        { text: form.msg, margin: [0, 3, 0, 2] },
        money ? {
          table: {
            widths: [70, 110, 40, 60, 50, 60],
            body: [[
              { text: form.kingaku, bold: true, alignment: 'center', fontSize: 9 },
              { text: '¥' + yen(d.total), bold: true, alignment: 'right', fontSize: 12 },
              { text: '税抜き', alignment: 'center' }, { text: yen(d.zeinuki), alignment: 'right' },
              { text: '消費税額', alignment: 'center' }, { text: yen(d.taxtotal), alignment: 'right' }
            ]]
          },
          layout: thin,
          margin: [10, 0, 0, 4]
        } : { text: '' },
        {
          table: { headerRows: 1, dontBreakRows: true, widths: [14, 70, '*', 90, 28, 22, 44, 50, 8], body: [head, ...body] },
          layout: thin
        },
        {
          margin: [0, 4, 0, 0],
          columns: [
            {
              width: '*',
              table: {
                widths: [36, '*'],
                body: [
                  [{ text: '納入先', fillColor: '#cccccc', alignment: 'center' }, showNsaki ? d.nsaki.name + '　　様' : ''],
                  [{ text: '備考', fillColor: '#cccccc', alignment: 'center' }, { text: memo, rowSpan: 1 }]
                ]
              },
              layout: thin
            },
            { width: 150, stack: right, margin: [8, 0, 0, 0] }
          ]
        },
        notice ? { text: notice, color: form.kingaku == '御請求額' ? '#c00000' : '#000000', bold: form.kingaku == '御請求額', margin: [0, 4, 0, 0] } : { text: '' }
      ]
    };
  }

  private shijiDoc(d: ShipDoc, form: DenForm | undefined): TDocumentDefinitions {
    const name = d.orderer.name + '　　様';
    const checker: TableCell[][] = CHECKERS.map(r => [r[0], '□ □', r[1], '□ □']);
    // 箱の中の注意書き（現行マクロと同じ条件）
    const notes: string[] = [...lines(d.smemo ?? ''), ...lines(d.nmemo)];
    if (d.dokon) {
      notes.push(d.dokon);
    }
    if (d.hcode == '67' || d.hcode == '68') {
      notes.push('梱包の際下面に段ボールを敷いてください！');
    }
    if (d.betsuno) {
      if (d.hcode == '5') {
        notes.push('納入先要確認(福山代引き)！！');
      }
      if (!isAmazon(d.mcode)) {
        notes.push('チラシ同梱なし');
      }
    }
    // 1 枚目を同梱しなくても、2 枚目を同梱するとき（19 納品書と同梱無請求書など）は「同梱なし」を出さない
    const noDoc = form?.dokon == 'しない' && form?.second?.dokon != 'する';
    let obi = 0;
    const head: TableCell[] = ['No', '商品コード', '数量', '商品名', '棚番', '備考']
      .map(t => ({ text: t, alignment: 'center', fillColor: '#bbbbbb', fontSize: 7 }));
    const body: TableCell[][] = d.lines.map(l => {
      const n = shipNote(l.gcode ?? '', l.gtext ?? '', d.mcode);
      if (isObi(l.gcode ?? '')) {
        obi += Number(l.suu ?? 0);
      }
      const qty = Number(l.suu ?? 0);
      return [
        { text: String(l.line), fontSize: 7 },
        {
          columns: [
            { text: n.code, bold: n.bold, fontSize: 12, width: '*' },
            { text: n.check ? '□' : '', width: 12, fontSize: 12 }
          ]
        },
        {
          columns: [
            { text: yen(qty), bold: qty != 1 || n.memoOnly, fontSize: qty != 1 || n.memoOnly ? 14 : 12, width: '*' },
            { text: n.check ? '□' : '', width: 12, fontSize: 12 }
          ]
        },
        n.memoOnly
          ? { text: l.mmemo ?? '', bold: true, fontSize: 12 }
          : { text: (l.gtext ?? '') + (l.mmemo ? '\n' + l.mmemo : ''), fontSize: 8 },
        { text: l.tanano ? '棚' + l.tanano : '', bold: true, fontSize: 12 },
        { text: n.note, fontSize: 8 }
      ];
    });
    while (body.length < 10) {
      body.push(['', '', '', '', '', '']);
    }
    // 右上の大きな注意（納品書を同梱しない・帯の本数）
    const big: Content[] = [];
    if (d.pickUrl) {
      big.push({ qr: d.pickUrl, fit: 72, alignment: 'center', eccLevel: 'M' });
      big.push({ text: 'ピッキング', fontSize: 7, alignment: 'center', margin: [0, 1, 0, 2] });
    }
    if (noDoc) {
      big.push({ text: '納品書\n同梱なし', fontSize: 20, bold: true, alignment: 'center' });
    }
    if (obi > 20) {
      big.push({ text: '帯本数：' + obi + '本', fontSize: 12, bold: true, alignment: 'center' });
    }

    return {
      pageSize: 'A4',
      pageMargins: [28, 30, 28, 40],
      info: { title: '出荷指示書 ' + d.denno },
      defaultStyle: { fontSize: 9, lineHeight: 1.1 },
      header: (page: number, pages: number) => ({ text: 'Page : ' + page + '/' + pages, alignment: 'right', fontSize: 7, margin: [0, 10, 20, 0] }),
      footer: () => ({ columns: [{ text: name }, { text: '伝票No:' + d.denno, alignment: 'right' }], margin: [28, 10, 28, 0], fontSize: 9 }),
      content: [
        {
          columns: [
            {
              width: 330,
              stack: [
                {
                  columns: [
                    { width: 150, table: { widths: [32, 30, 36, 30], body: checker }, layout: 'noBorders', fontSize: 8 },
                    { width: 140, table: { widths: ['*'], body: [[{ text: '出荷指示書', fontSize: 16, alignment: 'center' }]] }, margin: [10, 0, 0, 0] }
                  ]
                },
                { text: name, fontSize: 15, bold: true, margin: [20, 2, 0, 0] },
                { canvas: [{ type: 'line', x1: 10, y1: 0, x2: 330, y2: 0, lineWidth: 0.8 }] },
                {
                  margin: [100, 2, 0, 6],
                  table: {
                    widths: [60, '*'],
                    body: [
                      [{ text: '送り状番号：', alignment: 'right' }, d.okurino ?? ''],
                      [{ text: '個口数：', alignment: 'right' }, String(d.okurisuu ?? '')]
                    ]
                  },
                  layout: 'noBorders'
                }
              ]
            },
            {
              width: '*',
              margin: [10, 24, 0, 0],
              table: {
                widths: [44, '*'],
                body: [
                  [{ text: '発送日:', alignment: 'right' }, { text: jday(d.sday), fontSize: 14 }],
                  [{ text: '伝票No:', alignment: 'right' }, { text: String(d.denno), fontSize: 14 }],
                  [{ text: '担当者:', alignment: 'right' }, { text: d.staffName, fontSize: 14 }],
                  [{ text: '配送伝票:', alignment: 'right' }, { text: d.hname, fontSize: 14, bold: true }]
                ]
              },
              layout: 'noBorders'
            }
          ]
        },
        {
          columns: [
            {
              width: 370,
              table: {
                widths: [10, 100, '*'],
                body: [
                  ['□', { text: '送り状宛先　　納入先', fillColor: '#cccccc' }, d.betsuno ? d.nsaki.name + '　　様' : ''],
                  ['□', { text: '納品書宛先　　　備考', fillColor: '#cccccc' }, lines(d.dmemo).join('\n')],
                  [{ text: [d.keepFax ? '【キープ表FAX済】' : '', d.keep].filter(e => e).join('　'), colSpan: 3, bold: true }, '', '']
                ]
              },
              layout: thin
            },
            { width: '*', stack: big, margin: [6, 0, 0, 0] }
          ]
        },
        {
          margin: [0, 0, 0, 8],
          table: { widths: ['*'], heights: [50], body: [[{ text: notes.join('\n'), fontSize: 13, margin: [8, 6, 0, 0] }]] },
          layout: thin
        },
        {
          table: { headerRows: 1, dontBreakRows: true, widths: [14, 150, 50, '*', 50, 100], heights: (i: number) => i == 0 ? 10 : 34, body: [head, ...body] },
          layout: thin
        }
      ]
    };
  }
}
