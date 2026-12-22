# 00-template

<!-- template-only:start -->
このディレクトリは1話分の雛形で、`npm run new-episode -- <slug>` でコピーされる元です。直接編集しません。
<!-- template-only:end -->

| ファイル | 書くこと | いつ |
|----------|----------|------|
| `specs/requirements.md` | 題材 SaaS、置き換える自社業務、使う機能・使わない機能、公開価格と出典、今回作る範囲 | 作り始める前 |
| `app/` | 実装（TypeScript）と AWS CDK のスタック | 作りながら |
| `devlog/` | セッションごとの開発ログ。Stop フックが追記を求め、実測値を自動で書く | 毎セッション |
| `compare.md` | 作るか買うかの比較。実測値と公開価格だけ | 完成後 |
| `handoff.md` | 発信用の素材。onlii-content の `topics/<slug>/source.md` の形 | 完了時 |

## コマンド

```powershell
npm run test                                   # リポジトリ全体のテスト（この話の app を含む）
npm run synth -w @onlii-builds/ep-00-template  # CloudFormation を生成するだけ（デプロイはしない）
```
