#!/usr/bin/env python3
"""データ移行: 現行システムの CSV を新システムに投入する（load.ps1 の WSL 版。入れ方は load.ps1 と同じ）

実行例（db/migration で。接続先は環境変数 PGHOST など、パスワードは ~/.pgpass）:
  python3 load.py --dir /mnt/c/temp/20261226 --schema test --comp 1 --check          # CSV を調べるだけ（DB は列名を読むだけ）
  python3 load.py --dir /mnt/c/temp/20261226 --schema test --comp 1 --only msgoods,msgtanka

・前提: 00_clear.sql と 01_before_load.sql を同じ schema / comp で実行済み（--check は前でもよい）
・--schema と --comp は必ず指定する
・文字コードは自動判定（ファイル全体が UTF-8 として読めなければ SJIS）。--encoding で指定もできる
・1 ファイルずつ 1 トランザクション（USER トリガーを止めて \\copy、終わったら戻す。失敗したら元に戻って止まる）
・入れた行数が CSV の行数と違えば止まる。同じファイルを 2 回入れると重複する（そのときは 00 からやり直す）
"""
import argparse, codecs, csv, os, re, subprocess, sys, time

SHIP = 'denku shipdir ship_at ship_by print_at print_by pick_at pick_by keep_at keep_by kpchk_at kpchk_by'.split()
MEMBER = ('id,mcode,sei,kana,tankakbn,mtax,pcode,daibunrui,chubunrui,tcode1,del,dmemo,memo,torikbn,'
          'sime,site,inday,scde,sscode,mail,mail2,mail3,mail4,seikyuu,daihyo,tanto').split(',')
# (ファイル, 表, 列の当て方, そのほか)  header: ヘッダの列名 / fixed: 決まった列 / ordinal: 表の先頭の列から順
JOBS = [
    ('msgoods', 'mig_msgoods', 'header', {}),
    ('msgtanka', 'mig_msgtanka', 'header', {}),
    ('msgzai', 'mig_msgzai', 'header', {}),
    ('msmember', 'mig_msmember', 'fixed', {}),
    ('msmadr', 'mig_msmadr', 'ordinal', {'like': 'msmadr'}),
    ('msvendor', 'msvendor', 'ordinal', {}),
    ('trchoden', 'trchoden', 'ordinal', {}),
    ('trgtana1', 'trgtana', 'ordinal', {'comp': 1}),
    ('trgtana2', 'trgtana', 'ordinal', {'comp': 2}),
    ('trhatden', 'trhatden', 'ordinal', {}),
    ('trhatmei', 'trhatmei', 'ordinal', {}),
    ('trhgnden', 'trhgnden', 'ordinal', {}),
    ('trjyuden', 'trjyuden', 'ordinal', {'comp': 1, 'exclude': SHIP}),
    ('trjyuden2', 'trjyuden', 'ordinal', {'comp': 2, 'exclude': SHIP}),
    ('trjyumei1', 'trjyumei', 'ordinal', {}),
    ('trjyumei2', 'trjyumei', 'ordinal', {'optional2': True}),  # 東海堂は trjyumei1 の 1 本でよい
    ('trjyumei3', 'trjyumei', 'ordinal', {'optional': True}),
    ('trsiiden', 'trsiiden', 'ordinal', {}),
    ('trsiimei', 'trsiimei', 'ordinal', {}),
    ('trmovsub', 'trmovsub', 'ordinal', {}),
    ('trmovden', 'trmovden', 'ordinal', {}),
    ('trtenden', 'trtenden', 'ordinal', {}),
    ('trzaiko1', 'trzaiko', 'ordinal', {}),
    ('trzaiko2', 'trzaiko', 'ordinal', {}),
    ('trzaiko3', 'trzaiko', 'ordinal', {}),
    ('trseikyu', 'trseikyu_load', 'ordinal', {}),
    ('trnyuden', 'trnyuden', 'ordinal', {}),
    ('trnyusub', 'trnyusub', 'ordinal', {'exclude': ['kdenno']}),
]


def die(msg):
    sys.exit('中止: ' + msg)


def psql(cmds, single=False):
    args = ['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-At'] + (['-1'] if single else [])
    for c in cmds:
        args += ['-c', c]
    r = subprocess.run(args, stdout=subprocess.PIPE, text=True)
    if r.returncode:
        die(f'psql が失敗しました（終了コード {r.returncode}）。上のエラーを見てください。このファイルの分は入っていません')
    return r.stdout.splitlines()


def encoding(path):
    dec = codecs.getincrementaldecoder('utf-8')()
    try:
        with open(path, 'rb') as f:
            while b := f.read(1 << 22):
                dec.decode(b)
            dec.decode(b'', True)
        return 'UTF8'
    except UnicodeDecodeError:
        return 'SJIS'


def scan(path, enc):
    """ヘッダ・行数・列数の違う行・会社 ID ごとの行数・SJIS で読めない行"""
    ids, bad, broken, n = {}, [], [], 0
    py = 'utf-8-sig' if enc == 'UTF8' else 'cp932'
    with open(path, encoding=py, errors='surrogateescape', newline='') as f:
        r = csv.reader(f)
        header = next(r, None)
        if not header:
            die(f'{path}: 空のファイルです')
        for row in r:
            if not row:
                continue
            n += 1
            if len(row) != len(header):
                bad.append(r.line_num)
            if any('\udc80' <= c <= '\udcff' for v in row if not v.isascii() for c in v):
                broken.append(r.line_num)
            k = row[0].strip()
            ids[k] = ids.get(k, 0) + 1
    return header, n, ids, bad, broken


def main():
    p = argparse.ArgumentParser(description='現行の CSV を新システムに投入する')
    p.add_argument('--dir', required=True)
    p.add_argument('--schema', required=True, choices=['test', 'public'])
    p.add_argument('--comp', required=True, type=int, choices=[1, 2])
    p.add_argument('--only', default='')
    p.add_argument('--encoding', default='auto', choices=['auto', 'UTF8', 'SJIS'])
    p.add_argument('--check', action='store_true', help='CSV を調べるだけで、DB には入れない')
    a = p.parse_args()

    if not os.path.isdir(a.dir):
        die(f'フォルダがありません: {a.dir}')
    if "'" in a.dir:
        die("フォルダ名に ' は使えません")
    jobs = [j for j in JOBS if j[3].get('comp', a.comp) == a.comp]
    only = [o.strip() for o in a.only.split(',') if o.strip()]
    unknown = [o for o in only if o not in [j[0] for j in jobs]]
    if unknown:
        die(f'--only の {", ".join(unknown)} は、会社 {a.comp} で入れるファイルにありません')
    if only:
        jobs = [j for j in jobs if j[0] in only]

    table_cols = {}
    for line in psql([f"SELECT table_name || ':' || string_agg(column_name, ',' ORDER BY ordinal_position) "
                      f"FROM information_schema.columns WHERE table_schema = '{a.schema}' GROUP BY table_name"]):
        t, c = line.split(':', 1)
        table_cols[t] = c.split(',')

    # 先に全部のファイルを調べる（途中まで入れてから名前の間違いなどに気付くのを防ぐ）
    plan, problems = [], []
    for name, table, mode, opt in jobs:
        path = os.path.join(os.path.abspath(a.dir), name + '.csv')
        if not os.path.exists(path):
            if opt.get('optional') or (opt.get('optional2') and a.comp == 2):
                print(f'  -  {name:<10} ファイルなし（無くてよい）')
            else:
                problems.append(f'{name}.csv がありません')
            continue
        enc = encoding(path) if a.encoding == 'auto' else a.encoding
        header, n, ids, bad, broken = scan(path, enc)
        cols, rest = [], []
        if mode == 'header':
            cols = [h.strip().lower() for h in header]
            extra = [c for c in cols if c not in table_cols.get(table[4:], [])]
            if extra:
                problems.append(f'{name}.csv: 表に無い列名 {", ".join(extra)}')
        elif mode == 'fixed':
            cols = MEMBER
            if len(header) != len(cols):
                problems.append(f'{name}.csv: 列数 {len(header)}（{len(cols)} のはず。oracle/member_{a.comp}.sql で出し直してください）')
        else:
            allc = [c for c in table_cols.get(opt.get('like', table), []) if c not in opt.get('exclude', [])]
            if not allc and table != 'trseikyu_load':
                problems.append(f'{a.schema}.{table} がありません')
            elif len(header) > len(allc) and allc:
                problems.append(f'{name}.csv: 列数 {len(header)} が {table} の {len(allc)} より多い')
            cols, rest = allc[:len(header)], allc[len(header):]
        if header[0].strip().isdigit():
            problems.append(f'{name}.csv: 1 行目に見出しが無い（1 行目は読み飛ばすので、データが 1 行欠ける）')
        if n == 0:
            problems.append(f'{name}.csv: 1 行もありません')
        if bad:
            problems.append(f'{name}.csv: 列数の違う行 {len(bad)} 行（ファイルの {bad[:3]} 行目あたり）')
        if broken:
            problems.append(f'{name}.csv: {enc} で読めない文字のある行 {len(broken)} 行（ファイルの {broken[:3]} 行目あたり）')
        if set(ids) - {str(a.comp)}:
            problems.append(f'{name}.csv: 会社 {a.comp} 以外の行がある {dict(list(ids.items())[:5])}')
        stamp = time.strftime('%m/%d %H:%M', time.localtime(os.path.getmtime(path)))
        print(f'  {name:<10} → {table:<14} {n:>9,} 行 {len(header):>3} 列 {enc} 作成 {stamp}'
              + (f'  CSV に無い列: {", ".join(rest)}' if rest else ''), flush=True)
        plan.append((name, table, mode, path, enc, cols, n))

    if problems:
        print('\n確認が必要なもの:')
        for x in problems:
            print('  ・' + x)
        die('DB には何も入れていません')
    if a.check:
        print('\nCSV に問題は見つかりませんでした（確認だけ。DB には入れていません）')
        return

    print(f'\n{a.schema} の会社 {a.comp} に入れます')
    loaded = []
    for name, table, mode, path, enc, cols, n in plan:
        bad = [c for c in cols if not re.fullmatch(r'[a-z_][a-z0-9_]*', c)]
        if bad or not cols or table not in table_cols:
            die(f'{name}: 入れる列が決まりません {bad}（01_before_load.sql は流しましたか）')
        target, real = f'{a.schema}.{table}', not (table.startswith('mig_') or table == 'trseikyu_load')
        cmds = [f'ALTER TABLE {target} DISABLE TRIGGER USER'] if real else []
        cmds.append(f"\\copy {target} ({', '.join(cols)}) FROM '{path}' WITH (FORMAT csv, HEADER true, ENCODING '{enc}')")
        if real:
            cmds.append(f'ALTER TABLE {target} ENABLE TRIGGER USER')
        if mode == 'header':
            t = table[4:]
            cmds.append(f"DELETE FROM {a.schema}.mig_cols WHERE tbl = '{t}'")
            cmds.append(f'INSERT INTO {a.schema}.mig_cols (tbl, col, ord) VALUES '
                        + ', '.join(f"('{t}', '{c}', {i})" for i, c in enumerate(cols)))
        t0 = time.time()
        out = psql(cmds, single=True)
        got = next((int(x.split()[1]) for x in out if x.startswith('COPY ')), -1)
        print(f'  OK {name:<10} → {table:<14} {got:>9,} 行 {time.time() - t0:6.1f} 秒', flush=True)
        if got != n:
            die(f'{name}: 入った行数 {got} が CSV の {n} 行と違います')
        if table not in loaded:
            loaded.append(table)

    print('\n会社 ID ごとの件数（入れた表。ほかの会社の行は前からあるもの）')
    for t in loaded:
        print(f'  {t:<14}', '  '.join(psql([f"SELECT id || ':' || count(*) FROM {a.schema}.{t} GROUP BY id ORDER BY id"])))


if __name__ == '__main__':
    main()
