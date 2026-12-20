import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { MatToolbar } from '@angular/material/toolbar';
import { MatIcon } from '@angular/material/icon';

/** 業務マニュアルのフォルダ（OneDrive の mwjsystem\マニュアル）の共有リンク */
const FOLDER_LINK = 'https://mwj001-my.sharepoint.com/:f:/g/personal/asago00_mwj001_onmicrosoft_com/IgDqhFSvYz9JQ5n6_qdSCJ8OATX-R85GJHp3rmE1WweuMDM?e=58zDUq';
const SITE = 'https://mwj001-my.sharepoint.com/personal/asago00_mwj001_onmicrosoft_com';
const ROOT = '/personal/asago00_mwj001_onmicrosoft_com/Documents/mwjsystem/マニュアル';

interface ManualItem { name: string; file: string; note?: string }
interface ManualGroup { title: string; icon: string; dir: string; items: ManualItem[] }

/**
 * マニュアルの目次。OneDrive のファイル名を変えたり、ファイルを足したりしたら、ここも直す
 * （dir は マニュアル フォルダからの場所）
 */
const GROUPS: ManualGroup[] = [
  {
    title: '業務マニュアル（Excel）', icon: 'menu_book', dir: '', items: [
      { name: '受注', file: '内勤業務マニュアル（受注）.xlsx' },
      { name: '受注取込', file: '内勤業務マニュアル（受注取込）.xlsx' },
      { name: '出荷', file: '内勤業務マニュアル（出荷）.xlsx' },
      { name: '発注・仕入', file: '内勤業務マニュアル（発注・仕入）.xlsx' },
      { name: '請求・入金', file: '内勤業務マニュアル（請求・入金）.xlsx' },
      { name: '在庫', file: '業務マニュアル（在庫）.xlsx' },
      { name: 'マスタ', file: '業務マニュアル（マスタ）.xlsx' },
      { name: 'その他', file: '業務マニュアル（その他）.xlsx' },
    ]
  },
  {
    title: '動画：業務フロー（いくつもの画面・拠点をまたぐ流れ）', icon: 'account_tree', dir: '/動画/業務の流れ', items: [
      { name: '通常の受注・出荷（受注→出荷指示→出荷）', file: '【業務フロー】通常の受注・出荷（受注→出荷指示→出荷）.mp4', note: '基本の流れ。内勤 → 朝来倉庫 → 内勤' },
      { name: '在庫が少ないときのキープ表', file: '【業務フロー】在庫が少ないときのキープ表.mp4', note: '内勤 → 朝来倉庫 → 内勤' },
      { name: '刺繍がある注文（朝来→養父→朝来→出荷）', file: '【業務フロー】刺繍がある注文（朝来→養父→朝来→出荷）.mp4', note: '受注から加工指示・養父工場・出荷まで' },
      { name: '在庫がないときの展開伝票（別の号数から作り替え）', file: '【業務フロー】在庫がないときの展開伝票（別の号数から作り替え）.mp4', note: '内勤 → 朝来倉庫 → 内勤 → 朝来倉庫' },
      { name: '在庫がないときの移動伝票（他の倉庫から取り寄せ）', file: '【業務フロー】在庫がないときの移動伝票（他の倉庫から取り寄せ）.mp4', note: '内勤 → 博多店 → 内勤 → 朝来倉庫' },
      { name: '受発注の商品（受注→発注→入庫→出荷）', file: '【業務フロー】受発注の商品（受注→発注→入庫→出荷）.mp4', note: '受注から発注書・出荷まで。仕入伝票は自動でできる' },
      { name: '入荷待ちの商品（受注→入荷待ち一覧→入荷→引当）', file: '【業務フロー】入荷待ちの商品（受注→入荷待ち一覧→入荷→引当）.mp4', note: '内勤 → 貿易 → 内勤 → 貿易。入荷待ち一覧の見かた、発注の割り当て、入荷したときの引当まで' },
      { name: '掛売の請求（締め請求登録→一括請求書処理→営業へ確認→お客様へ送付）', file: '【業務フロー】掛売の請求（締め請求登録→一括請求書処理→営業へ確認→お客様へ送付）.mp4', note: '内勤 → 営業 → 内勤' },
    ]
  },
  {
    title: '動画：機能説明（1 つの画面の使いかた）', icon: 'smart_display', dir: '/動画', items: [
      { name: '受注伝票の入力', file: '【機能説明】受注伝票の入力.mp4' },
      { name: '受注履歴の見かた', file: '【機能説明】受注履歴の見かた.mp4' },
      { name: '出荷指示のしかた', file: '【機能説明】出荷指示のしかた.mp4' },
      { name: '帳票の出しかた（納品書・請求書など）', file: '【機能説明】帳票の出しかた（納品書・請求書など）.mp4' },
      { name: '入金伝票（都度）の入れかた', file: '【機能説明】入金伝票（都度）の入れかた.mp4' },
      { name: '佐川代引消込のしかた', file: '【機能説明】佐川代引消込のしかた.mp4' },
      { name: '発注伝票の入れかた', file: '【機能説明】発注伝票の入れかた.mp4' },
      { name: '発注勧告の使いかた', file: '【機能説明】発注勧告の使いかた.mp4', note: 'Excel と行き来して、発注伝票をまとめて作る' },
      { name: '刺繍指示書のマスタ（作り方・使い方）', file: '【機能説明】刺繍指示書のマスタ（作り方・使い方）.mp4' },
    ]
  },
];

/**
 * 業務マニュアルの目次（メニュー → 設定 → 業務マニュアル）。Excel のマニュアルと動画へのリンク、フォルダへのリンク。
 * ファイルは共有リンクのあるフォルダの中にあり、ファイルの場所を直接開くとサインインを求められる。
 * そのため、新しいタブでまずフォルダの共有リンクを開き（閲覧の許可が付く）、少し待ってからそのタブでファイルを開く
 */
@Component({
  selector: 'app-manual',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatToolbar, MatIcon],
  template: `
    <mat-toolbar color="primary" class="toolbar mat-elevation-z8">
      <span style="font-size: 16px;"><mat-icon style="vertical-align: middle;">menu_book</mat-icon> 業務マニュアル（目次）</span>
    </mat-toolbar>
    <div class="man">
      <p class="lead">
        見たいマニュアル・動画の名前を押すと、新しいタブで開きます（はじめにフォルダの画面が出て、数秒でファイルに切り替わります）。
      </p>
      <a class="folder" [href]="folderLink" target="_blank" rel="noopener">
        <mat-icon>folder_open</mat-icon>マニュアルのフォルダを開く（OneDrive）
      </a>
      @for (g of groups; track g.title) {
        <section>
          <h3><mat-icon>{{g.icon}}</mat-icon>{{g.title}}</h3>
          <ul>
            @for (m of g.items; track m.file) {
              <li>
                <a [href]="fileUrl(g, m)" (click)="open($event, g, m)">{{m.name}}</a>
                @if (m.note) {<span class="note">{{m.note}}</span>}
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: [`
    .man { padding: 12px 20px; max-width: 900px; }
    .lead { font-size: 14px; color: #444; margin: 4px 0 10px; }
    .folder { display: inline-flex; align-items: center; gap: 6px; font-size: 15px; padding: 6px 14px; border: 1px solid #1976d2;
      border-radius: 18px; color: #1976d2; text-decoration: none; margin-bottom: 8px; }
    .folder:hover { background: #e3f2fd; }
    h3 { display: flex; align-items: center; gap: 6px; font-size: 16px; margin: 16px 0 4px; border-bottom: 2px solid #1976d2; padding-bottom: 3px; }
    ul { margin: 0; padding-left: 28px; }
    li { font-size: 15px; line-height: 1.9; }
    li a { color: #1565c0; }
    .note { font-size: 12px; color: #777; margin-left: 10px; }
  `]
})
export class ManualComponent {
  readonly groups = GROUPS;
  readonly folderLink = FOLDER_LINK;

  constructor() {
    inject(Title).setTitle('業務マニュアル(MWSystem)');
  }

  /** OneDrive の画面でファイルを開く URL（動画は再生、Excel は表示） */
  fileUrl(g: ManualGroup, m: ManualItem): string {
    const parent = ROOT + g.dir;
    return SITE + '/_layouts/15/onedrive.aspx?id=' + encodeURIComponent(parent + '/' + m.file) + '&parent=' + encodeURIComponent(parent);
  }

  /** 新しいタブでフォルダの共有リンクを開いてから、そのタブでファイルを開く */
  open(ev: MouseEvent, g: ManualGroup, m: ManualItem) {
    const url = this.fileUrl(g, m);
    const w = window.open(FOLDER_LINK, '_blank');
    if (!w) {
      // ポップアップが止められたときは、ふつうのリンクとして開く
      return;
    }
    ev.preventDefault();
    setTimeout(() => {
      try {
        w.location.href = url;
      } catch (e) {
        console.log('error open manual', e);
      }
    }, 3000);
  }
}
