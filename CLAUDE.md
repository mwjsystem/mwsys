# mwsys（新基幹システム）引き継ぎメモ

Claude Code と開発の引き継ぎ先の人が最初に読むメモ。2026-12-24 作成（Vagrant の自宅 PC → 社内の新 PC・WSL2 への移行時）。

## システムの構成

| 部分 | 中身 | 場所 |
|---|---|---|
| 画面 | Angular 22 / Node 24 / Angular Material / Apollo（GraphQL） | このリポジトリの `src/` |
| 本番の配信 | `server.js`（Express。`dist/browser` を配る。ポートは `PORT`、無ければ 8080） | Heroku |
| API | Hasura v2.51.9（`graphql-engine-heroku/Dockerfile`） | Heroku |
| DB | PostgreSQL。スキーマ `public`（本番）と `test`（テスト・リハーサル用。staging の画面は test を見る） | Heroku Postgres |
| ログイン | Auth0（`mwjsystem.auth0.com`） | `src/environments/` |
| 画像 | `https://mwjapan.sakura.ne.jp/mwjsys/` | さくら |

Git のリモートと反映のしかた:

| 対象 | Heroku アプリ | 反映のしかた |
|---|---|---|
| 画面（staging） | `mwsys-stg` | このリポジトリで `git push origin master`（`git@github.com:mwjsystem/mwsys.git`）→ 自動デプロイ |
| 画面（本番） | `mwsys` | Heroku のパイプラインで「Promote to production」 |
| Hasura（API） | `mwjtables` | `graphql-engine-heroku/` の中で `git push heroku master`（`https://git.heroku.com/mwjtables.git`） |

**`mwjtables` は Hasura 専用。このリポジトリ（画面）から push しない**（Hasura が画面のプログラムで置き換わり、API が止まるおそれがある）。

## フォルダ

- `src/app/` … 画面。サービスは `src/app/services/`。
- `db/` … DB の変更 SQL（日付_内容.sql）。Hasura の SQL 画面か psql で手で流す。**test と public のどちらに適用したかを必ず確かめる**（Hasura の SQL 画面は 10 秒で切れるので、重いものは psql で）。
- `db/migration/` … 現行（Oracle）からのデータ移行。手順は `db/migration/README_rehearsal.md`。
- `batch/zaiko/` … Python のバッチ（在庫連携・抽出）。社内のバッチ用 PC のタスクスケジューラで動かす。環境変数は README 参照。
- `batch/hatkankoku/` … 発注勧告 xlsm 用の VBA（Module1.bas、Shift_JIS）。
- `graphql-engine-heroku/` … Hasura の Dockerfile。**別の Git リポジトリ**（origin は hasura 公式、push 先は heroku）。親の mwsys には中身が入らないので、移行時はフォルダごとコピーする。
- `.playwright-mcp/` … 操作マニュアル動画の台本と録画スクリプト（`video/<名前>/rec.js`、読み替え表 `video/yomi.tsv`）。**Git に入っていない**（中の `.gitignore` で全部除外。約 1.2GB、ほとんどが録画）。
- リポジトリの外の `../work/` … 作業資料（移行用 SQL、現行の Excel、マニュアル、`引継ぎ/mwsys-system-map.html` のシステム全体図など）。Git に入っていない。

## よく使うコマンド

```bash
npm ci
npx ng serve                       # http://localhost:4200（別 PC からは見られない。staging を使う）
npm run build                      # 本番ビルド（dist/browser）
psql -X -v schema=test -f db/<ファイル>.sql   # DB に SQL を流す（接続先は下記）
```

- `batch.sh "<メッセージ>"` は `git add -A` → commit → `git push origin master` まで一気にする。**余計なファイル（`.claude/`、`graphql-engine-heroku` の変更など）も入る**ので、使う前に `git status` を見る。
- psql の接続先は環境変数で渡す（パスワードはファイルに書かない。`~/.pgpass` を使う）。Heroku Postgres は SSL 必須。
  ```bash
  export PGHOST=<host> PGPORT=5432 PGUSER=<user> PGDATABASE=<db> PGSSLMODE=require
  ```

## 本番切り替え（カットオーバー）で忘れてはいけないこと

- `src/app/services/nas.service.ts` の `CUTOVER_DONE` を `true` にしてデプロイする（false の間は、名前に TEST が入ったフォルダにしか保存しない）。
- 移行の方針・手順・リハーサルで見つかった宿題は Claude の記憶（memory の `old-hatzn-cleanup-at-migration.md`）と `db/migration/README_rehearsal.md` にある。
- `batch/zaiko` の bat のパス・`MWSYS_CHATWORK_TOKEN`・スケジュールは未設定。

## 業務 PC 側の関連（朝来）

- FAX 代替マクロ（NAS 印刷）と VPN 自動再接続: `C:\fax-vpn\`、元ファイルは `../work/fax-vpn`。ログは `%USERPROFILE%\FAX代替_VPN.log` と `%USERPROFILE%\FAX代替_エラー.log`。
- VBA の Name/Dir は Shift_JIS なので、CP932 にない字（繡 など）は `nas.service.ts` の `safeName` で置き換えている。

## 新 PC（Windows 11 + WSL2 Ubuntu 24.04）への移行チェックリスト

旧: `C:\vagrant\v16`（Vagrant。`./src` が VM の `/mwjsys`）→ 新: WSL の `~/projects/v16`（リポジトリは `~/projects/v16/src`）。新 PC へは Chrome リモートデスクトップで入る。

旧 PC でやること
- [x] `/mwjsys` で `git status`。未コミットの変更を commit・push（`.claude/launch.json` とこの `CLAUDE.md` も）。
- [x] `graphql-engine-heroku/` をフォルダごとコピー（GitHub に無い）。置き場所は **`src/` の中**（`~/projects/v16/src/graphql-engine-heroku`。clone すると空のフォルダがあるので、それと入れ替える）。
- [x] `.playwright-mcp/` をコピー（GitHub に無い。`src/` の中）。録画が要らなければ `video/` の台本・`yomi.tsv`・`make.ps1` だけでよい。
- [x] `../work/`、`../.mcp.json`、`../.claude/settings.local.json` をコピー。
- [x] Claude の会話と記憶 `%USERPROFILE%\.claude\projects\C--vagrant-v16-src`（約 660MB）と `C--vagrant-v16` をコピー。ログイン情報（`.credentials.json`・`.claude.json`）はコピーしない。
- [x] 運ぶのは USB か社内 NAS（会話や `.env` に秘密が入っていることがあるので、共有の SharePoint には置かない）。

新 PC でやること
- [x] BIOS で SVM を有効 → `wsl --install -d Ubuntu-24.04`。`%USERPROFILE%\.wslconfig` に `memory=8GB` と `networkingMode=mirrored`。
- [x] WSL に nvm → Node 24、`git`、SSH 鍵（GitHub に登録）。`git clone git@github.com:mwjsystem/mwsys.git ~/projects/v16/src` → `npm ci`。
- [x] Vagrant で転送していたポート（4200・2020・3000・4000・4202・8080・5432）は、mirrored なら WSL でそのまま使える。**別 PC から `http://<新PC>:4200` を開いても画面は真っ白になる**（Auth0 が `https` か `localhost` でしか動かないため）。開発中の画面はこの PC の `http://localhost:4200` で、別 PC・スマホからは staging（`https://mwsys-stg-d7786a54f213.herokuapp.com`）で見る。
- [x] psql: `sudo apt install postgresql-client`。Heroku の Postgres より古い版だと `pg_dump` が使えないので、サーバーの版（`select version();`）以上を PGDG のリポジトリから入れる。
- [x] Heroku CLI（`heroku login`）。
- [x] Claude Code を WSL に入れる（`curl -fsSL https://claude.ai/install.sh | bash`）→ `~/projects/v16/src` で `claude` してサインイン。
- [x] Claude の記憶: コピーした `C--vagrant-v16-src/memory/` を `~/.claude/projects/-home-<ユーザー>-projects-v16-src/memory/` に入れる（この CLAUDE.md が参照する移行の方針などが入っている）。
- [x] 会話を引き継ぐなら、コピーした `C--vagrant-v16-src` の中身を `~/.claude/projects/-home-<ユーザー>-projects-v16-src/` に入れて `claude --resume`（公式の手順ではない。古いパス `C:\vagrant\...` は会話の中に残る）。
- [ ] 動画マニュアルを作るなら Windows 側に Node・ffmpeg（`winget install Gyan.FFmpeg`）・日本語音声 Haruka（Haruka は確認済み。Node と ffmpeg は未導入）。
- [ ] `batch/zaiko` を新 PC で動かすなら Windows 側に Python と `pip install -r requirements.txt`、環境変数 `MWSYS_*`、タスクスケジューラ登録。
- [x] 確認（2026-12-25）: `http://localhost:4200` でログイン、本番ビルド、psql で test に接続、`git push` → staging へのデプロイ、`claude --resume`。
- [x] 旧 PC は `git status` を確かめてから `vagrant halt`（2026-12-25 に停止。しばらく消さない。`vagrant destroy` は使わない）。
