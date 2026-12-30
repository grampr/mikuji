## おみくじのローカル起動

Node.js 24 以上を使用します。初回は npm ci を実行してください。
この Mac ではプロジェクトのルートで次のコマンドを別々のターミナルから実行します。

```sh
npm run callback
```

```sh
npm run dev
```

[localhost](http://localhost:3000/) を開きます。認証ではホスト名が重要なため、
127.0.0.1 ではなく localhost を使ってください。現在のバックグラウンド起動を止めるには
次のコマンドを実行します。

```sh
launchctl remove local.mikuji.3000
launchctl remove local.mikuji.3443
```

### nhport と記録

- nhport では profile のみを要求します。認可コードと PKCE を使い、ローカルでは
  https://localhost:3443/api/auth/callback から同じ Mac の 3000 番に戻ります。
  3443 番には .data/localhost.pem と .data/key.pem が必要です。別の Mac では
  localhost 用の信頼済み証明書と秘密鍵を別途用意してください。
- セッションは24時間有効です。ログイン中に完了した4回分の平均精度、運勢、札の種、日時を
  nhport の利用者 ID とともに保存します。タイトルから直近20件を開けます。
  1アカウントで同時に遊べるのは1ゲームです。各回の制限時間は60秒です。
- DB は .data/mikuji.sqlite にあります。SQLite のバックアップ機能で保全してください。
  共有リンクの署名鍵も DB に保存されます。SIGNING_SECRET を指定するとその鍵が優先されます。
  鍵を変更すると既存の共有リンクは無効になります。
- 動作中の localhost とビルド済みのアプリに対し、node --test tests/*.mjs で
  ゲストの操作検証と独立した一時 DB での履歴テストを実行できます。

### 全弾必中の証明

- 4回とも100点の記録は、ランキングに「全弾必中」の印と最初に達成した日時が付きます。
  1回でも外すと平均は最大99.0%なので、平均100.0%の記録だけが対象です。
- 達成した本人の「私の記録」と結果画面に証明リンクが出ます。リンクを開くと、サーバーが
  署名と記録を照合し、ランキングと同じ表示名と達成日時を表示します。
- 証明リンクは本人にしか表示されません。応募の確認では、本人から直接受け取ってください。
  ゲストの記録は保存されないため、証明もありません。
- 署名鍵を変更すると、発行済みの証明リンクは無効になります。

## Cloudflare Pages

公開先は https://mikuji.nhnh.jp です。Pages プロジェクトは nhnh-mikuji、
D1 バインディングは DB です。Pages Functions が認証・ゲーム・ランキングを処理します。
ローカルの DB、証明書、セッションはデプロイしません。

1. Node.js 24 以上で npm ci を実行します。macOS 以外では ffmpeg も必要です。
2. Wrangler で対象アカウントにログインします。初回のみ
   `npx wrangler d1 execute nhnh-mikuji --remote --file schema.sql` を実行します。
   署名鍵は D1 内で生成され、再実行しても保持されます。
3. nhport の公開クライアントには profile と PKCE（S256）を使用します。
   戻り先は https://mikuji.nhnh.jp/api/auth/callback と
   https://nhnh-mikuji.pages.dev/api/auth/callback です。
   公開クライアント ID は wrangler.jsonc の vars.NHPORT_CLIENT_ID で指定します。
4. npm run deploy:pages でビルドと本番デプロイを実行します。
   GitHub への push と Pages のデプロイは独立しています。

Pages 向けには Next.js の静的なトップ画面とクライアント資産、共有用画像、
AAC 変換した音源だけを out/ に書き出します。ローカル版に戻す際は npm run build で再ビルドします。

### Pages の動作確認

```sh
npm run build:pages
npx wrangler d1 execute nhnh-mikuji --local --file schema.sql
npx wrangler pages dev out --port 8788
```

別のターミナルで `TEST_ORIGIN=http://127.0.0.1:8788 node --test tests/game.mjs` を実行します。
