import { Injectable, inject } from '@angular/core';
import { BusyService } from './busy.service';

/*
 * File System Access API（Chrome / Edge）の型。TypeScript の標準の型定義に無い部分だけを宣言する。
 * https://developer.mozilla.org/docs/Web/API/File_System_API
 */
type PermissionMode = { mode: 'read' | 'readwrite' };
interface FsDirHandle extends FileSystemDirectoryHandle {
  queryPermission(desc: PermissionMode): Promise<PermissionState>;
  requestPermission(desc: PermissionMode): Promise<PermissionState>;
  values(): AsyncIterableIterator<FileSystemDirectoryHandle | FileSystemFileHandle>;
}
declare global {
  interface Window {
    showDirectoryPicker?(options?: { id?: string; mode?: 'read' | 'readwrite'; startIn?: string }): Promise<FileSystemDirectoryHandle>;
  }
}

/**
 * Shift_JIS（CP932）に無い文字のうち、よく使われるものの置き換え先。
 * 繡（U+7E61）は「刺繍」の旧字体。〜 − ‖ ¢ £ ¬ — は Mac や Unicode の文書から入りやすい記号
 */
const SJIS_VARIANTS: Record<string, string> = {
  '繡': '繍', '𠮷': '吉',
  '〜': '～', '−': '－', '‖': '∥', '¢': '￠', '£': '￡', '¬': '￢', '—': '―'
};

/** Shift_JIS（CP932）で表せる文字の集合（初めて使うときに作る） */
let sjisChars: Set<string> | undefined;

/**
 * Shift_JIS（CP932）で表せる文字の集合を作る。ブラウザの TextDecoder('shift_jis') は Windows の CP932 と同じ対応表
 * （NEC・IBM 拡張文字を含む）なので、2 バイトの全コードを読んで集める。外字（F040〜F9FC）は除く
 */
function getSjisChars(): Set<string> {
  if (sjisChars) {
    return sjisChars;
  }
  const set = new Set<string>();
  const dec = new TextDecoder('shift_jis', { fatal: true });
  for (let b = 0x20; b < 0x7F; b++) {
    set.add(String.fromCharCode(b));
  }
  for (let b = 0xA1; b <= 0xDF; b++) {
    set.add(dec.decode(new Uint8Array([b])));
  }
  for (let l = 0x81; l <= 0xEF; l++) {
    if (l >= 0xA0 && l <= 0xDF) {
      continue;
    }
    for (let t = 0x40; t <= 0xFC; t++) {
      try {
        set.add(dec.decode(new Uint8Array([l, t])));
      } catch {
        // 割り当ての無いコード
      }
    }
  }
  for (let l = 0xFA; l <= 0xFC; l++) {   // IBM 拡張文字
    for (let t = 0x40; t <= 0xFC; t++) {
      try {
        set.add(dec.decode(new Uint8Array([l, t])));
      } catch {
        // 割り当ての無いコード
      }
    }
  }
  return sjisChars = set;
}

/** Shift_JIS（CP932）で表せない文字を、SJIS_VARIANTS の字（無ければ「_」）に置き換える */
export function toSjisName(s: string): string {
  const set = getSjisChars();
  return Array.from(s).map(c => set.has(c) ? c : SJIS_VARIANTS[c] ?? '_').join('');
}

const DB_NAME = 'mwsys-nas';
const STORE = 'handles';

/**
 * カットオーバー（本番稼働）が済んだら true にしてデプロイする。
 * false のあいだは本番環境でも、テスト環境と同じく「TEST」の入ったフォルダにしか保存しない
 * （プロトタイプとして使ってもらう間に、現行の NAS のフォルダへ書いてしまわないように）
 */
export const CUTOVER_DONE = false;

/** フォルダ名に TEST（大文字・小文字・全角を問わない）が入っているか */
const hasTest = (name: string): boolean => /test|ｔｅｓｔ/i.test(name);

/**
 * LAN（VPN 含む）内の NAS などのフォルダへ、ブラウザから直接ファイルを保存する。
 * File System Access API を使うため Chrome / Edge のみ（https または localhost）。
 *   ・用途（key。例: 'ship' = 出荷）ごとに、各 PC で最初に一度フォルダを選ぶ。選んだフォルダはブラウザ内（IndexedDB）に記憶する
 *   ・書き込みの許可はブラウザを開き直すと消えるので、作業のたびに「編集を許可」を求める（ボタンを押した処理の中で呼ぶこと）
 */
@Injectable({
  providedIn: 'root'
})
export class NasService {
  private busy = inject(BusyService);

  /** このブラウザでフォルダへの保存が使えるか */
  get supported(): boolean {
    return typeof window.showDirectoryPicker === 'function';
  }

  /** テスト環境（または本番稼働前）で、フォルダ名に TEST が入っていることを求めるか */
  get requireTest(): boolean {
    return localStorage.getItem('MWSYS_DB') != null || !CUTOVER_DONE;
  }

  /** TEST が要るのに、フォルダ名に入っていなければエラー */
  private checkTest(dir: FileSystemDirectoryHandle): void {
    if (this.requireTest && !hasTest(dir.name)) {
      const env = localStorage.getItem('MWSYS_DB') != null ? 'テスト環境' : '本番稼働の前';
      throw new Error(env + 'なので、名前に「TEST」が入ったフォルダにしか保存できません（選んだフォルダ「' + dir.name
        + '」）。設定メニューのフォルダの設定で、TEST の入ったフォルダ（例: asago出荷TEST）を選び直してください');
    }
  }

  /** フォルダを選んで、用途 key のフォルダとして記憶する。キャンセルしたときは undefined */
  async pick(key: string): Promise<FileSystemDirectoryHandle | undefined> {
    if (!this.supported) {
      throw new Error('このブラウザはフォルダへの保存に対応していません（Chrome または Edge を使ってください）');
    }
    try {
      const dir = await window.showDirectoryPicker!({ id: 'mwsys-' + key, mode: 'readwrite' });
      this.checkTest(dir);
      await this.idb('readwrite', s => s.put(dir, key));
      return dir;
    } catch (e) {
      if ((e as DOMException)?.name == 'AbortError') {
        return undefined;
      }
      throw e;
    }
  }

  /** 用途 key のフォルダとして記憶しているフォルダ（未設定は undefined） */
  async get(key: string): Promise<FileSystemDirectoryHandle | undefined> {
    return await this.idb<FileSystemDirectoryHandle | undefined>('readonly', s => s.get(key));
  }

  /**
   * 用途 key のフォルダを、書き込みできる状態で返す。
   * 許可が無ければ「編集を許可」を求める（ボタンを押した処理の中で呼ぶこと。ブラウザの制限で、操作の直後でないと聞けない）。
   * 未設定・許可されなかったときは理由つきのエラー。
   */
  async open(key: string): Promise<FileSystemDirectoryHandle> {
    const dir = await this.get(key) as FsDirHandle | undefined;
    if (!dir) {
      const name = key == 'fax' ? '倉庫宛FAXフォルダ（NAS）' : key == 'okuricsv' ? '送り状CSVフォルダ（この PC）'
        : key == 'hikae' ? '納品書控フォルダ（この PC）' : '出荷フォルダ（NAS）';
      throw new Error('保存先のフォルダが設定されていません（設定メニューの「' + name + 'の設定」で選んでください）');
    }
    // 前に選んであったフォルダも、保存のたびに確かめる（テスト環境と本番を切り替えたとき・本番稼働の前）
    this.checkTest(dir);
    const mode: PermissionMode = { mode: 'readwrite' };
    if (await dir.queryPermission(mode) != 'granted' && await dir.requestPermission(mode) != 'granted') {
      throw new Error('保存先のフォルダ「' + dir.name + '」への書き込みが許可されませんでした');
    }
    return dir;
  }

  /** dir の下の path（'/' 区切り）のフォルダを返す。無ければ作る */
  async folder(dir: FileSystemDirectoryHandle, path: string): Promise<FileSystemDirectoryHandle> {
    let cur = dir;
    for (const name of path.split('/').filter(e => e)) {
      cur = await cur.getDirectoryHandle(this.safeName(name), { create: true });
    }
    return cur;
  }

  /** dir の下の path（'/' 区切り）のフォルダを返す。無ければ undefined（作らない） */
  async find(dir: FileSystemDirectoryHandle, path: string): Promise<FileSystemDirectoryHandle | undefined> {
    let cur = dir;
    try {
      for (const name of path.split('/').filter(e => e)) {
        cur = await cur.getDirectoryHandle(this.safeName(name));
      }
      return cur;
    } catch (e) {
      if ((e as DOMException)?.name == 'NotFoundError' || (e as DOMException)?.name == 'TypeMismatchError') {
        return undefined;
      }
      throw e;
    }
  }

  /** フォルダ dir の中のフォルダ（kind = 'directory'）またはファイルの名前の一覧 */
  async names(dir: FileSystemDirectoryHandle, kind: FileSystemHandleKind): Promise<string[]> {
    const ret: string[] = [];
    for await (const h of (dir as FsDirHandle).values()) {
      if (h.kind == kind) {
        ret.push(h.name);
      }
    }
    return ret.sort();
  }

  /** フォルダ dir にファイルを書く（同じ名前があれば上書き） */
  async write(dir: FileSystemDirectoryHandle, fileName: string, data: Blob | string): Promise<void> {
    const end = this.busy.begin('NAS に保存しています…');
    try {
      const file = await dir.getFileHandle(this.safeName(fileName), { create: true });
      const w = await file.createWritable();
      try {
        await w.write(data);
      } finally {
        await w.close();
      }
    } finally {
      end();
    }
  }

  /** フォルダ dir のファイルを読む（無ければ undefined） */
  async read(dir: FileSystemDirectoryHandle, fileName: string): Promise<File | undefined> {
    try {
      return await (await dir.getFileHandle(this.safeName(fileName))).getFile();
    } catch {
      return undefined;
    }
  }

  /** フォルダ dir のファイル（またはフォルダ）を削除する。無ければ何もしない */
  async remove(dir: FileSystemDirectoryHandle, name: string, recursive = false): Promise<void> {
    try {
      await dir.removeEntry(this.safeName(name), { recursive: recursive });
    } catch (e) {
      if ((e as DOMException)?.name != 'NotFoundError') {
        throw e;
      }
    }
  }

  /**
   * ファイル名・フォルダ名に使えない文字を全角に置き換える。
   * あわせて Shift_JIS（CP932）で表せない文字を直す（倉庫の FAX 代替マクロなど Excel VBA は、ファイル名を
   * Shift_JIS で扱うため、たとえば「刺繡」の「繡」があると印刷後の名前の変更でエラーになる）:
   *   ・よくある異体字・記号は Shift_JIS にある字に置き換える（繡 → 繍 など。SJIS_VARIANTS）
   *   ・それ以外の表せない文字は「_」にする
   * NEC・IBM 拡張文字（①・㈱・髙 など）は Shift_JIS（CP932）で表せるのでそのまま
   */
  safeName(name: string): string {
    return toSjisName(name.replace(/[\\/:*?"<>|]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xFEE0))).trim();
  }

  /** フォルダの記憶（IndexedDB） */
  private idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(DB_NAME, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const req = fn(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => { resolve(req.result as T); db.close(); };
        req.onerror = () => { reject(req.error); db.close(); };
      };
    });
  }
}
