/**
 * 伝票の削除を操作ログ（tropelog）に残す行。削除のミューテーション（insert_tropelog_one）で伝票の削除と一緒に書く。
 * DB の DELETE トリガーでは削除した担当者が分からないため、画面から書く。
 * Hasura の権限（staff）: tropelog の insert（id, keycode, subkeycd, extype, memo, created_by）が要る
 */
export function delLogRow(id: number, extype: string, keycode: number | string, subkeycd: string | null | undefined,
  memo: string, by: string | null | undefined) {
  return { id, keycode: String(keycode), subkeycd: subkeycd ?? null, extype, memo: memo.slice(0, 2000), created_by: by ?? '' };
}

/** 明細の要約（品番×数量 をカンマ区切り） */
export function delLogLines(lines: { gcode: string | null; suu: number | string | null }[]): string {
  return lines.map(l => (l.gcode ?? '') + '×' + (l.suu ?? '')).join(',');
}
