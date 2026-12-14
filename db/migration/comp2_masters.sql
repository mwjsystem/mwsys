-- =====================================================================
-- 東海堂（新 ID 2）のマスタを作る（分類・担当者・倉庫・配送方法・配送時間・休日・採番・為替レート・商品グループ 00TMP）
--
-- 実行: Hasura コンソール > Data > SQL に全部貼って Run（psql でもよい）。test と public で 1 回ずつ（下の search_path を替える）
--       06_copy_to_public.sql はここのマスタを写さない（写すのは商品グループと採番だけ）ので、public でも流すこと
-- 順番: 商品（04_goods.sql）・伝票を入れる前。商品は 00TMP、移動伝票は倉庫が無いと外部キーで止まる
-- 何度流してもよい: 無い行だけを足す。画面で直した行・マーシャル（id 1）の行は変えない
--
-- 中身の出どころ
--   現行 ID 32 … oracle/check_masters_32_data.sql の結果（2026-12-13 15:39 抽出。work\東海堂移行\oracle.xlsx）をそのまま埋め込んだ
--     受注方法 jcode = BUNRUI 0 / 入金方法 pcode = BUNRUI 1 / 入金区分 ptype = BUNRUI 2
--     大分類 daibunrui = FREECD 101 と 301 / 部門 chubunrui = FREECD 102 と 302（同じコードは 101・102 の名前）
--     単価区分 tankakbn = FREECD 406
--     担当者 msstaff = STAFF と、営業担当にだけあるコード（FREECD 103・303）。同じコードは STAFF の名前
--     倉庫 msstore = SOUKO / 配送方法 mshokuri = OKURI
--   ID 1 から写す … 新システムだけの分類（伝票の状態など）・配送会社・配送時間・休日・為替レート・00TMP（現行 ID 32 に無いもの）
-- 入れないもの: 納品書タイプ・帳票・売上報告・ロイヤリティ・Web・特別単価・加工・在庫表の除外・メニュー（2026-12-13 東海堂では不要）
--               振込口座（msskoza）・顧客コードと JAN の採番・担当者のログイン用メールは、別に入れる
-- =====================================================================
SET search_path TO test;  -- 本番に適用するときは public に変更

-- 1. 分類（現行 ID 32 から）
INSERT INTO msbunrui (id, kubun, value, viewval, sort)
SELECT 2, v.kubun, v.value, v.viewval, v.sort
  FROM (VALUES
    ('jcode', '0', '訪問受注', 5),
    ('jcode', '1', '電話', 2),
    ('jcode', '2', '大会受注', 4),
    ('jcode', '3', 'ＦＡＸ', 3),
    ('jcode', '4', '水道橋店頭', 1),
    ('jcode', '5', '難波店舗', 6),
    ('jcode', '6', 'メール', 7),
    ('jcode', '7', '大会販売', 8),
    ('jcode', '9', 'ＷＥＢ', 9),
    ('jcode', '10', '博多店頭', 10),
    ('jcode', '11', '名古屋店', 11),
    ('jcode', '12', '横浜営業所', 12),
    ('jcode', '13', '楽天', 13),
    ('pcode', '1', '掛(〆支払)', 1),
    ('pcode', '2', '現金', 2),
    ('pcode', '3', '前金', 3),
    ('pcode', '4', '郵振(都度)', 4),
    ('pcode', '5', '銀振(前入)', 5),
    ('pcode', '6', '銀振(後入)', 6),
    ('pcode', '7', 'カード', 7),
    ('pcode', '9', '代金引換', 9),
    ('pcode', '10', '電子決済', 10),
    ('pcode', '11', 'アプラス', 11),
    ('pcode', '12', 'NP後払い', 12),
    ('pcode', '13', '楽天払い', 13),
    ('ptype', '1', '現金', 1),
    ('ptype', '2', '小切手', 2),
    ('ptype', '3', '銀行振込', 3),
    ('ptype', '4', '郵便振込', 4),
    ('ptype', '5', '手形', 5),
    ('ptype', '6', '相殺', 6),
    ('ptype', '7', '値引き', 7),
    ('ptype', '8', '手数料', 8),
    ('ptype', '9', '調整', 9),
    ('ptype', '10', '電子決済', 10),
    ('ptype', '11', '代金引換', 11),
    ('ptype', '12', '代引手数料', 12),
    ('ptype', '13', 'クレジット', 13),
    ('ptype', '14', 'NP後払い', 14),
    ('ptype', '15', '回収不可能', 15),
    ('ptype', '16', '楽天払い', 16),
    ('ptype', '99', 'その他', 99),
    ('daibunrui', '1001', '代理店', NULL),
    ('daibunrui', '1002', 'ｽﾎﾟｰﾂｸﾗﾌﾞ', NULL),
    ('daibunrui', '1003', '日本空手協会', NULL),
    ('daibunrui', '1004', '全日本空手道連盟', NULL),
    ('daibunrui', '1005', 'WEB', NULL),
    ('daibunrui', '1006', '大阪営業所', NULL),
    ('daibunrui', '1007', '九州営業所', NULL),
    ('daibunrui', '1008', 'その他団体', NULL),
    ('daibunrui', '1009', '合気道', NULL),
    ('daibunrui', '1099', '一般', NULL),
    ('daibunrui', '100001', '月心会', NULL),
    ('daibunrui', '100002', '硬式空手', NULL),
    ('daibunrui', '100003', '極真会館', NULL),
    ('daibunrui', '100004', '新極真会', NULL),
    ('daibunrui', '100005', '少林寺', NULL),
    ('daibunrui', '100006', '神奈川県硬式空手', NULL),
    ('daibunrui', '111111', '団体部門その他', NULL),
    ('daibunrui', '200001', '通販', NULL),
    ('daibunrui', '222222', '通販その他', NULL),
    ('daibunrui', '299999', '電話番号無し', NULL),
    ('daibunrui', '300001', 'パートナー', NULL),
    ('daibunrui', '300002', '代理店S', NULL),
    ('daibunrui', '300003', '代理店A', NULL),
    ('daibunrui', '300004', '代理店B', NULL),
    ('daibunrui', '300005', '代理店C', NULL),
    ('daibunrui', '300006', '代理店D', NULL),
    ('daibunrui', '300007', '代理店E', NULL),
    ('daibunrui', '300008', '特約店', NULL),
    ('daibunrui', '333333', '代理店その他', NULL),
    ('daibunrui', '400001', '3Fショップ', NULL),
    ('daibunrui', '500001', 'その他', NULL),
    ('chubunrui', '001', '団体部門', NULL),
    ('chubunrui', '002', '通販部門', NULL),
    ('chubunrui', '003', '法人部門', NULL),
    ('chubunrui', '004', '商品開発部', NULL),
    ('chubunrui', '005', 'アルディ/アスカ', NULL),
    ('chubunrui', '006', 'GYMS', NULL),
    ('chubunrui', '010', '正道会館', NULL),
    ('chubunrui', '011', '極真', NULL),
    ('chubunrui', '012', '新極真', NULL),
    ('chubunrui', '013', '連合', NULL),
    ('chubunrui', '014', '月心会', NULL),
    ('chubunrui', '015', 'メガ', NULL),
    ('chubunrui', '016', 'アルペン', NULL),
    ('chubunrui', '017', '東急ハンズ', NULL),
    ('chubunrui', '018', 'セントラルスポーツ', NULL),
    ('chubunrui', '019', 'ＪＫＪＯ', NULL),
    ('chubunrui', '020', '大道塾', NULL),
    ('chubunrui', '021', 'コリア武研', NULL),
    ('chubunrui', '022', '少林寺', NULL),
    ('chubunrui', '023', 'ﾏｰｼｬﾙﾜｰﾙﾄﾞ夢魂', NULL),
    ('chubunrui', '024', 'ショップ', NULL),
    ('chubunrui', '025', '極真館', NULL),
    ('chubunrui', '026', '極真会館手塚', NULL),
    ('chubunrui', '027', 'ナチュラム', NULL),
    ('chubunrui', '028', '円心会館', NULL),
    ('chubunrui', '029', 'eSPORTS', NULL),
    ('chubunrui', '030', 'ヒマラヤ', NULL),
    ('chubunrui', '091', '団体その他', NULL),
    ('chubunrui', '092', '法人その他', NULL),
    ('chubunrui', '093', 'その他', NULL),
    ('chubunrui', '094', 'ＦＣ', NULL),
    ('chubunrui', '095', 'その他（グループ間）', NULL),
    ('chubunrui', '999', 'その他', NULL),
    ('chubunrui', '1101', 'ｺﾅﾐ', NULL),
    ('chubunrui', '1102', 'ｾﾝﾄﾗﾙ', NULL),
    ('chubunrui', '1103', '本部・支部・各県連', NULL),
    ('chubunrui', '1104', '道場', NULL),
    ('chubunrui', '1105', 'ﾎﾟｰﾀﾙｻｲﾄ', NULL),
    ('chubunrui', '1106', '楽天', NULL),
    ('chubunrui', '1107', '海外用ﾎﾟｰﾀﾙｻｲﾄ', NULL),
    ('chubunrui', '1108', '学校(高校・大学)', NULL),
    ('chubunrui', '1109', '難波代理店', NULL),
    ('chubunrui', '1110', '博多代理店', NULL),
    ('chubunrui', '1199', 'その他', NULL),
    ('tankakbn', '0', '不定', NULL),
    ('tankakbn', '1', '上代', NULL),
    ('tankakbn', '2', '代理店Ｙ', NULL),
    ('tankakbn', '3', '道場Ｙ', NULL),
    ('tankakbn', '4', 'セントラル', NULL),
    ('tankakbn', '5', '道場Ｔ', NULL),
    ('tankakbn', '6', '代理店Ｔ', NULL),
    ('tankakbn', '7', 'ＭＷ', NULL),
    ('tankakbn', '8', '未設定', NULL),
    ('tankakbn', '9', '豊岡縫製', NULL)
       ) v (kubun, value, viewval, sort)
 WHERE NOT EXISTS (SELECT 1 FROM msbunrui b WHERE b.id = 2 AND b.kubun = v.kubun AND b.value = v.value);

-- 1b. 分類（新システムだけのもの・商品の分類。ID 1 から）
INSERT INTO msbunrui (id, kubun, value, viewval, memo, sort)
SELECT 2, a.kubun, a.value, a.viewval, a.memo, a.sort
  FROM msbunrui a
 WHERE a.id = 1 AND a.kubun NOT IN ('jcode', 'pcode', 'ptype', 'daibunrui', 'chubunrui', 'shobunrui', 'tankakbn', 'sptnkbn')
   AND NOT EXISTS (SELECT 1 FROM msbunrui b WHERE b.id = 2 AND b.kubun = a.kubun AND b.value = a.value);

-- 2. 担当者（メールは空。ログインする人だけ、あとでメールを入れる）
INSERT INTO msstaff (id, code, sei, mei)
SELECT 2, v.code, v.sei, v.mei
  FROM (VALUES
    ('100', '阪田', ''),
    ('101', '長江', '芳実'),
    ('105', '西山', 'ニンファ'),
    ('113', '西村', '豪和'),
    ('114', '村上', '和義'),
    ('116', '小山', '幸広'),
    ('119', '豊岡', '崇'),
    ('130', '塩見', '淳'),
    ('131', '山田', '真喜子'),
    ('136', '城戸', '信哉'),
    ('141', '下村', '亮介'),
    ('200', '前田', '芳男'),
    ('201', '湯浅', '保賢'),
    ('211', '濱島', '裕作'),
    ('231', '垣見', '幸緒'),
    ('234', '北出2', ''),
    ('237', '高橋', '弘一'),
    ('240', '杉村', '華代'),
    ('245', '小川', ''),
    ('424', '仲宗根', '宗和'),
    ('503', 'THO大阪', ''),
    ('921', '小野山博子', ''),
    ('926', '津崎', '佐智代'),
    ('1000', '寺内', '石一'),
    ('1001', '坪井', ''),
    ('1002', '堀田', ''),
    ('1003', '木山', ''),
    ('1004', '松本', ''),
    ('1005', '金森', ''),
    ('1006', '内匠屋', '知美'),
    ('1007', '若松', ''),
    ('1008', '吉阪', ''),
    ('1009', '永広', ''),
    ('1407', '田村（養父）', ''),
    ('3001', '森岡', '由紀枝'),
    ('3002', '北出', ''),
    ('3003', '朝比奈', '慶一'),
    ('3004', '播本', '正範'),
    ('3005', '正司', '勝哉'),
    ('3006', '吉川', '孝之'),
    ('3007', '石丸', '裕子'),
    ('3008', '石田', '尚子'),
    ('3010', '大谷', 'はずき'),
    ('3011', '櫻木', '由佳'),
    ('3012', '北出2', ''),
    ('3017', '栗田', '裕士'),
    ('3018', '酒井', ''),
    ('3019', '小出', '恵美'),
    ('3020', '鐘ヶ江', '隆'),
    ('3021', '梁本', '未季'),
    ('3022', '白石', '修一郎'),
    ('3023', '横山', '美緒'),
    ('3024', '吉峯', '正浩'),
    ('3025', '矢野', '明範'),
    ('3028', '村上', '彰一'),
    ('3032', '松居', '洋平'),
    ('3035', '河口', '誉'),
    ('3036', '猪俣', '紅葉'),
    ('3050', '中村', '大輔'),
    ('3052', '稲田', '由幸'),
    ('3060', '野内', 'ゆき江'),
    ('3100', '藤本', '城司'),
    ('4001', '杉浦', '太郎'),
    ('4002', '宮内', '淳二'),
    ('4003', '岩崎', '達二'),
    ('4004', '青木', '昭良'),
    ('4005', '松居', '洋平'),
    ('4006', '河口', '誉'),
    ('4007', '石原', '克哉'),
    ('4009', '小日向', '三貴子'),
    ('4010', '岡本', '小百合'),
    ('4011', '河野', '智子'),
    ('4012', '羽鳥', '茂夫'),
    ('4013', '井上', 'つぐみ'),
    ('4014', '黒岩', '萌美'),
    ('4015', '松岡', '明宏'),
    ('4016', '中塚', '美奈子'),
    ('4017', '養父', '田村'),
    ('4018', '中西', '伴晴'),
    ('4019', '郡司', '美陽'),
    ('4020', '堀田', '智美'),
    ('4021', '石垣', '裕司'),
    ('4022', '西山', '拓郎'),
    ('4023', '高木', '朋貴'),
    ('4024', '小山', '志穂'),
    ('4025', '元木', '薫'),
    ('4026', '井上', '淳子'),
    ('4027', '片山', '文香'),
    ('4030', '立石', '博士'),
    ('4031', '坂元', '由貴'),
    ('4032', '蛭﨑麻友', ''),
    ('4033', '井口', '咲'),
    ('4034', '榊原', '伸美'),
    ('4035', '井浦貴之', ''),
    ('4036', '勝', '若華菜'),
    ('4400', 'なんば店1', ''),
    ('9000', '秘書センター', ''),
    ('9999', 'コンバート', ''),
    ('241', '三木', ''),
    ('242', '使用不可', ''),
    ('3000', '髙木', '大輔'),
    ('3009', '大田', '孝一'),
    ('3013', '東都菜津実', ''),
    ('3014', '中尾', '正彦'),
    ('3015', '杉原', '由恵'),
    ('3016', '宮内', '淳二'),
    ('3026', '西村', '綾'),
    ('3027', '山口', '悟朗'),
    ('3029', '田村', '展将'),
    ('3030', '沓澤', '敏勝'),
    ('3031', '小林', '加奈'),
    ('3033', '岩下', '雅大'),
    ('3034', '安田', '譲'),
    ('3037', '徳田', '美津子'),
    ('3038', '七瀬', '英利子'),
    ('3039', '浅野', '誉也'),
    ('3040', '鎌苅', 'みどり'),
    ('3041', '谷口', '佐百合'),
    ('3042', '田中', '未沙子'),
    ('3043', '井上', '香織'),
    ('3044', '松田', '麻理'),
    ('3045', '岡田', '司'),
    ('3046', '石川', '恵美子'),
    ('3047', '坂上', '真樹'),
    ('3049', '望月', '知樹'),
    ('3051', '熊野', '初美'),
    ('3055', '井上', '智雄'),
    ('4008', '矢野', '明範'),
    ('5000', '経理部社員', ''),
    ('5001', '経理ＳＰ', ''),
    ('6000', '朝比奈', 'A')
       ) v (code, sei, mei)
 WHERE NOT EXISTS (SELECT 1 FROM msstaff s WHERE s.id = 2 AND s.code = v.code);

-- 3. 倉庫（test には入っている。009・998・999 は test にあったダミー）
INSERT INTO msstore (id, code, name, subname)
SELECT 2, v.code, v.name, v.subname
  FROM (VALUES
    ('001', '碧南工場', '碧南工場'),
    ('003', 'なんば店', 'なんば店'),
    ('005', '本社/水道橋店', '本社/水道橋店'),
    ('006', 'MWJ養父工場', 'MWJ養父工場'),
    ('007', '博多店', '博多店'),
    ('008', '横浜営業所', '横浜営業所'),
    ('997', '豊岡八鹿倉庫', '豊岡八鹿倉庫'),
    ('009', 'ダミー', 'ダミー'),
    ('998', 'ダミー', 'ダミー'),
    ('999', 'ダミー', 'ダミー')
       ) v (code, name, subname)
 WHERE NOT EXISTS (SELECT 1 FROM msstore s WHERE s.id = 2 AND s.code = v.code);

-- 4. 配送方法（送り状データの出力は「しない」で作る。出すときは配送方法マスタで、送り状タイプ・顧客コードなどを入れる）
INSERT INTO mshokuri (id, code, name, htype, "order", hscode)
SELECT 2, v.code, v.name, 'しない', v.ord, v.hscode
  FROM (VALUES
    ('0', '無し', 7, 0),
    ('1', '佐川元払', 1, 1),
    ('2', '佐川代引', 2, 1),
    ('3', '******', 3, 1),
    ('4', '福山元払', 4, 2),
    ('5', '福山代', 5, 2),
    ('6', '****福荷', 6, 2),
    ('9', 'その他', 9, 0),
    ('11', 'ｲｰｽﾎﾟ代', 11, 1),
    ('12', '佐川着払', 12, 1),
    ('13', 'ﾔﾏﾄ元払', 13, 7)
       ) v (code, name, ord, hscode)
 WHERE NOT EXISTS (SELECT 1 FROM mshokuri h WHERE h.id = 2 AND h.code = v.code);

-- 4b. 配送会社・配送時間（東海堂の配送方法が使う 0 無し・1 佐川急便・2 福山通運・7 ヤマト。ID 1 から）
INSERT INTO mshaisou (id, code, name, url, numbering)
SELECT 2, a.code, a.name, a.url, a.numbering
  FROM mshaisou a
 WHERE a.id = 1 AND a.code IN (0, 1, 2, 7)
   AND NOT EXISTS (SELECT 1 FROM mshaisou b WHERE b.id = 2 AND b.code = a.code);
INSERT INTO mshktime (id, hscode, code, name, bunrui, ehiden)
SELECT 2, a.hscode, a.code, a.name, a.bunrui, a.ehiden
  FROM mshktime a
 WHERE a.id = 1 AND a.hscode IN (0, 1, 2, 7)
   AND NOT EXISTS (SELECT 1 FROM mshktime b WHERE b.id = 2 AND b.hscode = a.hscode AND b.code = a.code);

-- 5. 休日（現行の ID 32 に無いので、ID 1 から）
INSERT INTO msholiday (id, holiday, name)
SELECT 2, a.holiday, a.name
  FROM msholiday a
 WHERE a.id = 1
   AND NOT EXISTS (SELECT 1 FROM msholiday b WHERE b.id = 2 AND b.holiday = a.holiday);

-- 6. 為替レート（ID 1 と同じ行。ID 2 に 1 行でもあれば何もしない）
INSERT INTO msrate (id, currency, day, rate, memo, created_by, updated_by)
SELECT 2, a.currency, a.day, a.rate, 'ID 1 と同じ', 'migration', 'migration'
  FROM msrate a
 WHERE a.id = 1 AND NOT EXISTS (SELECT 1 FROM msrate b WHERE b.id = 2);

-- 7. 商品グループ 00TMP（一時仮グループ。goods_2.sql で追加する商品が使う）
INSERT INTO msggroup (id, code, kana, name, gkbn, genre, category, subcat, created_by, updated_by)
SELECT 2, a.code, a.kana, a.name, a.gkbn, a.genre, a.category, a.subcat, '10', '10'
  FROM msggroup a
 WHERE a.id = 1 AND a.code = '00TMP'
   AND NOT EXISTS (SELECT 1 FROM msggroup b WHERE b.id = 2 AND b.code = a.code);

-- 8. 採番（伝票番号は 02・05 が作る。ここは新システムだけの番号を 0 から）
INSERT INTO trnumber (id, type, curnum, memo)
SELECT 2, a.type, 0, a.memo
  FROM trnumber a
 WHERE a.id = 1 AND a.type IN ('kakono', 'opartno', 'ppartno', 'spartno', 'treat')
   AND NOT EXISTS (SELECT 1 FROM trnumber b WHERE b.id = 2 AND b.type = a.type);

-- 確認（件数と、会社設定 mssystem で ID 1 に入っていて ID 2 が空の列）
SELECT '分類 ' || kubun AS 項目, count(*)::text AS "ID 2" FROM msbunrui WHERE id = 2 GROUP BY kubun
UNION ALL SELECT '担当者', count(*)::text FROM msstaff WHERE id = 2
UNION ALL SELECT '倉庫', count(*)::text FROM msstore WHERE id = 2
UNION ALL SELECT '配送方法', count(*)::text FROM mshokuri WHERE id = 2
UNION ALL SELECT '配送会社', count(*)::text FROM mshaisou WHERE id = 2
UNION ALL SELECT '配送時間', count(*)::text FROM mshktime WHERE id = 2
UNION ALL SELECT '休日', count(*)::text FROM msholiday WHERE id = 2
UNION ALL SELECT '為替レート', coalesce(string_agg(currency || ' ' || day || ' から ' || rate, ', ' ORDER BY day), 'なし') FROM msrate WHERE id = 2
UNION ALL SELECT '商品グループ 00TMP', count(*)::text FROM msggroup WHERE id = 2 AND code = '00TMP'
UNION ALL SELECT '採番', coalesce(string_agg(type, ', ' ORDER BY type), 'なし') FROM trnumber WHERE id = 2
UNION ALL SELECT '会社設定で ID 2 が空の列', coalesce(string_agg(a.key, ', ' ORDER BY a.key), 'なし')
  FROM (SELECT e.key, e.value FROM mssystem s, jsonb_each_text(to_jsonb(s)) e WHERE s.id = 1) a
  LEFT JOIN (SELECT e.key, e.value FROM mssystem s, jsonb_each_text(to_jsonb(s)) e WHERE s.id = 2) b ON b.key = a.key
 WHERE coalesce(a.value, '') <> '' AND coalesce(b.value, '') = ''
ORDER BY 1;
