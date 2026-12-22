# CLAUDE.md — onlii-builds

「SaaS を自社向けに AI で作ってみた」シリーズの実装リポジトリ。**公開リポジトリ（MIT）。**
1話 = `episodes/NN-<slug>/`。題材は Toshi が決める。エージェントは題材を選ばない。

## 題材 SaaS の扱い（必ず守る）

- 題材 SaaS の**ロゴ、画面デザイン、文言、コードを使わない**。
  - 画面の写し・スクリーンショット・配色やレイアウトの模倣をしない。UI は自分で設計する
  - ヘルプ・マーケティング文・エラーメッセージ・用語を書き写さない。機能名も自分の言葉で付ける
  - SDK・API クライアント・公開サンプルを含め、題材のコードを取り込まない。逆コンパイルや通信の解析もしない
  - 製品名は、比較や出典のために本文で言及するときだけ使う。アプリの名前・画面・パッケージ名には使わない
- 根拠にしてよいのは **公開ドキュメント** と **Toshi 自身の利用経験** だけ。
  - 公開ドキュメントは URL と確認日を `specs/requirements.md` に書く
  - 利用経験は Toshi が書いたものだけを使う。エージェントが推測で「使い方」を作らない
  - 利用規約で禁じられた方法（ログインが要るページの収集など）で情報を集めない

## 数字のルール

- `compare.md` と `specs/requirements.md` の数字は **実測値** と **公開価格** だけ。見積もり・推定・他社事例の数字は書かない。
- 実測値の出どころ: `devlog/` の実測値（時間・トークン数）、AWS の請求。公開価格には出典 URL と確認日を付ける。

## 公開リポジトリとしての制約

- 顧客名・顧客の業務・案件の情報を書かない。置き換えるのは ONLII 自身の業務だけ。
- AWS アカウント ID・リージョン以外の環境情報・トークンを書かない。CDK の account は `CDK_DEFAULT_ACCOUNT` から読む。
  `cdk.context.json` と `cdk.out/` は gitignore 済み。
- **デプロイしない。** `cdk deploy` は費用が発生するため代表の承認が要る。このリポジトリで行うのは `cdk synth` まで。

## 運用

- 作業は社内の Issue から始め、ブランチで作業して PR を作る。main はブランチ保護（PR と CI が必須）。マージは Toshi だけ。
- 新しい話: `npm run new-episode -- <slug>` → `npm install` → `specs/requirements.md` を Toshi と埋める。
- 共通部品は、2つ目の話で同じものが要ったときに `packages/saas-app-kit/` へ移す。先回りで作らない。
- 完了時、`handoff.md` を onlii-content の `topics/<slug>/source.md` として渡す（builder の仕事）。「Toshiの経験と見解」は空のまま渡す。

## 開発ログ（Stop フック）

`.claude/settings.json` の Stop フック（`scripts/devlog-hook.ts`）が、話のファイルを変えたセッションの終わりに
`episodes/NN-<slug>/devlog/YYYY-MM-DD-<セッションID8文字>.md` を作る・更新する。

- 「実測値」の節はフックが毎回書き直す。手で編集しない。
- ログは公開される。ローカルのパス・ユーザー名・顧客名・社内 Issue の内容・アカウント ID を書かない
  （Windows のホームディレクトリのパスは gitleaks が止める）。
- 「やったこと」「判断と理由」「詰まった点」に `<!-- fill -->` が残っていると、フックが一度だけ終了を止める。
  そのときは事実だけを書く（なければ「なし」）。
- 「触った話」は、そのセッションの Edit・Write の対象ファイルで決まる。シェルでの変更は数えない。
- トークン数はメインのセッション分で、サブエージェントの分は含まない。

## 環境とコマンド

Windows 11 / pwsh が主。ツールはすべて `node_modules\.bin\`（グローバルには何もない）。Node 22 以上。

```powershell
npm install                                     # 依存関係と pre-commit（gitleaks）の登録
npm run check                                   # 型チェック + テスト（CDK synth を含む）+ ライセンス確認
npm run new-episode -- <slug>                   # episodes/NN-<slug>/ を作る
npm run synth -w @onlii-builds/ep-NN-<slug>     # CloudFormation の生成だけ
npm run secrets:scan                            # 全履歴の gitleaks
```

## 作業上の注意

- 依存を足したら `npm run licenses`。許可リストは `config/licenses.json`。リストや例外の追加は代表の承認が要る。
- gitleaks は PATH の実行ファイルか Docker Desktop の公式イメージで動く。どちらもないとコミットは止まる。
- `episodes/00-template/` は雛形。直接の作業場所にしない（テストと CI はこれもビルドする）。
