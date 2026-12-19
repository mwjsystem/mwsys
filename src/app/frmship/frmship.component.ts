import { Component, OnInit, AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { FormGroup, FormBuilder, FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, ParamMap } from '@angular/router';
import { ShipService, ShipRow, ShipResult } from './ship.service';
import { ShipmemoComponent } from './shipmemo.component';
import { JDST, DenForm, findForm } from './ship-forms';
import { PdfService } from './../services/pdf.service';
import { UserService } from './../services/user.service';
import { BunruiService } from './../services/bunrui.service';
import { OkuriService } from './../services/okuri.service';
import { StaffService } from './../services/staff.service';
import { NasService } from './../services/nas.service';
import { MembsService } from './../mstmember/membs.service';
import { MatDialog } from '@angular/material/dialog';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { MatFormField, MatLabel, MatInput, MatSuffix } from '@angular/material/input';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow } from '@angular/material/table';
import { DecimalPipe, DatePipe } from '@angular/common';
import { McdtxtPipe } from '../core/pipes/mcdtxt.pipe';

/**
 * 受注一覧（出荷指示）。出荷予定日・担当者で受注伝票を抽出し、チェックした伝票の出荷指示フォルダ
 * （納品書・出荷指示書）を NAS にまとめて作る。作成後は受注ステータスが「出荷指示フォルダ作成済」になる。
 * 受注伝票の「出荷指示」ボタンからは /frmship/1/伝票番号 で開き、その伝票だけを表示する。
 */
@Component({
    selector: 'app-frmship',
    templateUrl: './frmship.component.html',
    styleUrls: ['./../app.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatToolbar, MatButton, MatIcon, MatTooltip, MatFormField, MatLabel, MatInput, MatSuffix, FormsModule, ReactiveFormsModule, MatCard, MatCardContent, MatCheckbox, MatSelect, MatOption, MatDatepickerInput, MatDatepickerToggle, MatDatepicker, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow, DecimalPipe, DatePipe, McdtxtPipe]
})
export class FrmshipComponent implements OnInit, AfterViewInit {
    usrsrv = inject(UserService);
    stfsrv = inject(StaffService);
    bunsrv = inject(BunruiService);
    okrsrv = inject(OkuriService);
    nassrv = inject(NasService);
    private memsrv = inject(MembsService);
    private shipsrv = inject(ShipService);
    private pdfsrv = inject(PdfService);
    private dialog = inject(MatDialog);
    private fb = inject(FormBuilder);
    private title = inject(Title);
    private route = inject(ActivatedRoute);
    private cdRef = inject(ChangeDetectorRef);

    form!: FormGroup;
    rows: ShipRow[] = [];
    /** 直前の保存結果 */
    results: ShipResult[] = [];
    busy = false;
    /** 処理中の進み具合 */
    progress = '';
    /** 伝票番号を指定して開いたときの伝票番号 */
    denno = 0;
    readonly JDST = JDST;
    /** 納品書タイプの様式（一覧の名前の表示用） */
    forms: DenForm[] = [];
    columns = ['chk', 'denno', 'jdstatus', 'sday', 'mcode', 'ncode', 'hcode', 'okurisuu', 'buntype', 'smemo', 'total', 'daibiki', 'okurino', 'shipdir'];

    constructor() {
        this.title.setTitle('受注一覧・出荷指示(MWSystem)');
    }

    ngOnInit(): void {
        const today = new Date();
        this.form = this.fb.group({
            from: new FormControl(today),
            to: new FormControl(this.usrsrv.getNextday(today)),
            tcode: new FormControl(this.usrsrv.staff?.code ?? null),
            // 配送方法（空 = すべて）
            hcode: new FormControl(null),
            // 'todo' = 出荷指示フォルダ未作成（受注登録）だけ、'' = すべて
            status: new FormControl('todo')
        });
        if (this.stfsrv.tcds.length == 0) {
            this.stfsrv.getStaff().then(() => this.cdRef.detectChanges());
        }
        if (this.okrsrv.hokuri.length == 0) {
            this.okrsrv.getHokuri();
            this.okrsrv.getHaisou();
        }
        this.bunsrv.qryBunrui().then(() => this.cdRef.detectChanges());
        this.shipsrv.loadForms().then(f => {
            this.forms = f;
            this.cdRef.detectChanges();
        }).catch(e => this.usrsrv.toastErr('納品書タイプを読めませんでした', (e as Error).message));
    }

    ngAfterViewInit(): void {
        this.usrsrv.staffReady.then(staff => {
            if (!this.form.value.tcode && staff?.code && !this.denno) {
                this.form.patchValue({ tcode: staff.code });
                this.cdRef.detectChanges();
            }
        });
        this.memsrv.getMembers().then(() => {
            this.route.paramMap.subscribe((params: ParamMap) => {
                if (params.get('denno') !== null) {
                    this.denno = Number(params.get('denno'));
                    this.search();
                } else {
                    this.cdRef.detectChanges();
                }
            });
        });
    }

    /** 抽出（伝票番号を指定して開いたときは、その伝票だけ） */
    async search() {
        this.busy = true;
        this.results = [];
        this.cdRef.detectChanges();
        try {
            if (this.denno) {
                this.rows = await this.shipsrv.list({ from: '', to: '', tcode: null, jdstatus: [], denno: this.denno });
            } else {
                const v = this.form.value;
                this.rows = await this.shipsrv.list({
                    from: this.usrsrv.formatDate(v.from), to: this.usrsrv.formatDate(v.to ?? v.from),
                    tcode: v.tcode || null,
                    hcode: v.hcode || null,
                    jdstatus: v.status == 'todo' ? [JDST.TOROKU, JDST.KEEP_FAX, JDST.KEEP_CHANGED, JDST.KEEP_OK, JDST.KEEP_SHORT] : []
                });
            }
            // 出荷指示フォルダが未作成（受注登録・キープ確認済）の伝票を初めからチェックする
            // （キープ表の確認待ち・FAX 後の変更・欠品は、確かめてから選ぶ）
            this.rows.forEach(e => e.chk = e.jdstatus == JDST.TOROKU || e.jdstatus == JDST.KEEP_OK || !!this.denno);
            if (this.rows.length == 0) {
                this.usrsrv.toastWar('条件に合う受注伝票がありません');
            }
        } catch (e) {
            this.usrsrv.toastErr('データベースエラー', '受注伝票を抽出できませんでした');
            console.log('error search frmship', e);
        }
        this.busy = false;
        this.cdRef.detectChanges();
    }

    /** 全件表示に戻す（伝票番号を指定して開いたとき） */
    clearDenno() {
        this.denno = 0;
        history.replaceState('', '', './frmship');
        this.rows = [];
        this.results = [];
        this.cdRef.detectChanges();
    }

    get selRows(): ShipRow[] {
        return this.rows.filter(e => e.chk);
    }

    get allChecked(): boolean {
        return this.rows.length > 0 && this.rows.every(e => e.chk);
    }

    checkAll(chk: boolean) {
        this.rows.forEach(e => e.chk = chk);
    }

    /** NAS に出荷指示フォルダを作る */
    async saveNas() {
        const sel = this.selRows;
        if (sel.length == 0) {
            return;
        }
        const again = sel.filter(e => e.jdstatus == JDST.FOLDER || e.jdstatus == JDST.PRINTED || e.jdstatus == JDST.PICKED);
        if (again.length > 0 && !confirm('出荷指示フォルダを作成済の伝票が ' + again.length + ' 件あります（' + again.map(e => e.denno).join(', ') +
            '）。\nもう一度作成しますか？（倉庫で出力済のときは「差替分」のフォルダになります）')) {
            return;
        }
        this.busy = true;
        this.progress = 'NAS に保存しています…';
        this.cdRef.detectChanges();
        try {
            const save = await this.shipsrv.saveToNas(sel.map(e => e.denno), (done, all) => {
                this.progress = 'NAS に保存しています…（' + done + ' / ' + all + '）';
                this.cdRef.detectChanges();
            });
            this.results = save.results;
            // e飛伝Ⅱ・CLOUD の送り状 CSV（送り状CSVフォルダに保存、フォルダを設定していない PC はダウンロード）
            save.downloads.forEach(f => this.pdfsrv.download(f.blob, f.name));
            const csvs = [...save.csvSaved, ...save.downloads.map(f => f.name + '（ダウンロード）')];
            if (csvs.length > 0) {
                this.usrsrv.toastSuc('送り状 CSV を保存しました：' + csvs.join('、') + '（e飛伝Ⅱ・BizLogi Cloud にアップロードしてください）');
            }
            if (save.notes.length > 0) {
                this.usrsrv.toastErr('納品書控・送り状 CSV', save.notes.join('\n'));
            }
            const ng = this.results.filter(e => e.error);
            if (ng.length == 0) {
                this.usrsrv.toastSuc(this.results.length + ' 件の出荷指示フォルダを作成しました');
            } else {
                this.usrsrv.toastErr('一部作成できませんでした', ng.length + ' 件（下の結果を確認してください）');
            }
        } catch (e) {
            this.usrsrv.toastErr('NAS に保存できませんでした', (e as Error).message);
            console.log('error saveNas', e);
        }
        this.progress = '';
        this.busy = false;
        // 状態の表示を更新する（結果の表示は残す）
        const results = this.results;
        await this.search();
        this.results = results;
        this.cdRef.detectChanges();
    }

    /** 納品書・出荷指示書の PDF を確認用にダウンロードする（NAS には保存しない・状態も変えない） */
    async downloadPdf() {
        const sel = this.selRows;
        if (sel.length == 0) {
            return;
        }
        this.busy = true;
        this.progress = 'PDF を作成しています…';
        this.cdRef.detectChanges();
        try {
            const files = await this.shipsrv.pdfs(sel.map(e => e.denno));
            if (files.length == 1) {
                this.pdfsrv.download(files[0].blob, files[0].name);
            } else {
                await this.pdfsrv.downloadZip(files, '出荷指示_' + this.usrsrv.formatDate(new Date()).replace(/-/g, '') + '.zip');
            }
        } catch (e) {
            this.usrsrv.toastErr('PDF を作成できませんでした', (e as Error).message);
            console.log('error downloadPdf', e);
        }
        this.progress = '';
        this.busy = false;
        this.cdRef.detectChanges();
    }

    statusName(value: string | null): string {
        return this.bunsrv.kbn['jdstatus']?.find(e => e.value == value)?.viewval ?? value ?? '';
    }

    statusColor(value: string | null): string {
        return value == JDST.PICKED || value == JDST.PRINTED ? '#2e7d32'
            : value == JDST.FOLDER || value == JDST.KEEP_OK ? '#1565c0'
            : value == JDST.KEEP_SHORT || value == JDST.KEEP_CHANGED ? '#c62828'
            : value == JDST.TOROKU || value == JDST.KEEP_FAX ? '#e65100' : '#666666';
    }

    findFormOf(buntype: string | null): DenForm | undefined {
        return findForm(this.forms, buntype);
    }

    /** 一覧で納品書タイプを変えた（受注伝票に保存する） */
    async changeBuntype(row: ShipRow, sel: HTMLSelectElement) {
        const v = sel.value;
        if (!v) {
            return;
        }
        const old = row.buntype;
        try {
            row.buntype = await this.shipsrv.setBuntype(row.denno, Number(v));
            this.usrsrv.toastInf('伝票 ' + row.denno + ' の納品書タイプを「' + this.formName(v) + '」にしました');
        } catch (e) {
            sel.value = old == null ? '' : String(Number(old));
            this.usrsrv.toastErr('納品書タイプを変えられませんでした', (e as Error).message);
        }
        this.cdRef.detectChanges();
    }

    /** 代引の伝票か（配送方法マスタの代引き、名前に「代」がある配送方法〈同梱代など〉、代引金額を入れた伝票） */
    isDaibiki(row: ShipRow): boolean {
        const h = this.okrsrv.hokuri.find(e => e.code == row.hcode);
        return Number(row.daibiki ?? 0) > 0 || !!(h?.daibiki ?? '').toString().trim() || /代/.test(h?.name ?? '');
    }

    /** 一覧で代引金額を変えた（受注伝票に保存する）。空にすると未入力に戻る */
    async changeDaibiki(row: ShipRow, inp: HTMLInputElement) {
        const show = () => inp.value = Number(row.daibiki ?? 0) > 0 ? String(Number(row.daibiki)) : '';
        const s = inp.value.normalize('NFKC').replace(/[,，円¥\s]/g, '');
        if (s != '' && !/^\d+$/.test(s)) {
            this.usrsrv.toastErr('代引金額', '数字で入れてください');
            show();
            return;
        }
        const v = Number(s) > 0 ? Number(s) : null;
        if (v == (Number(row.daibiki ?? 0) || null)) {
            show();
            return;
        }
        try {
            await this.shipsrv.setDaibiki(row, v);
            row.daibiki = v;
            this.usrsrv.toastSuc('伝票 ' + row.denno + ' の代引金額を' + (v == null ? '未入力に戻しました' : ' ' + v.toLocaleString() + ' 円にしました'));
            if (row.jdstatus == JDST.FOLDER || row.jdstatus == JDST.PRINTED || row.jdstatus == JDST.PICKED) {
                this.usrsrv.toastWar('作成済の送り状 CSV には、変えた代引金額が入っていません。出荷指示フォルダを作り直してください');
            }
        } catch (e) {
            this.usrsrv.toastErr('代引金額を変えられませんでした', (e as Error).message);
        }
        show();
        this.cdRef.detectChanges();
    }

    /** 備考の入力（出荷指示書備考と明細備考。受注伝票に保存する） */
    editMemo(row: ShipRow) {
        this.dialog.open<ShipmemoComponent, { denno: number }, { smemo: string }>(ShipmemoComponent, {
            width: '860px', maxWidth: '96vw', data: { denno: row.denno }
        }).afterClosed().subscribe(r => {
            if (!r) {
                return;
            }
            row.smemo = r.smemo;
            this.usrsrv.toastSuc('伝票 ' + row.denno + ' の備考を保存しました');
            if (row.jdstatus == JDST.FOLDER || row.jdstatus == JDST.PRINTED || row.jdstatus == JDST.PICKED) {
                this.usrsrv.toastWar('作成済の出荷指示書には、変えた備考が入っていません。出荷指示フォルダを作り直してください');
            }
            this.cdRef.detectChanges();
        });
    }

    formName(buntype: string | null): string {
        return findForm(this.forms, buntype)?.name ?? (buntype ? buntype + '（未登録）' : '未設定');
    }

    hokuriName(hcode: string | null): string {
        return this.okrsrv.hokuri.find(e => e.code == hcode)?.name ?? hcode ?? '';
    }

    openSales(denno: number) {
        this.usrsrv.openMst('frmsales', String(denno));
    }

    get total(): number {
        return this.selRows.reduce((s, e) => s + Number(e.total ?? 0), 0);
    }
}
