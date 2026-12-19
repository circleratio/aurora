# オーロラ色シミュレータ

見る場所の緯度によって、オーロラの色が違って見える理由を確かめるWebアプリです。

低緯度でオーロラが赤く見える主な理由は、地球の丸みです。遠くのオーロラは、低い場所で光る緑が地平線に隠れ、高い場所で光る赤だけが残ります。大気の散乱は、短い波長の光を弱めて、その傾向をさらに強めます。このアプリでは、2つの要因を個別にオン/オフして比べられます。

2つの版があります。計算の中身は同じです。

| 版 | 対象 | 特徴 |
|---|---|---|
| [Web版](https://circleratio.github.io/aurora/) | PC | すべての図を1画面で見比べられる |
| [スマホ版](https://circleratio.github.io/aurora/mobile/) | スマートフォン | 空を見ながら操作できる。ホーム画面に追加でき、オフラインでも動く |
| [Android版](https://github.com/circleratio/aurora/releases/latest) | Android 8.0以上 | スマホ版と同じ画面のアプリ。インストールすれば初回から通信なしで動く |

## 必要環境

- Node.js（v24.21.0で動作を確認）
- Webブラウザ（PCのChromeで動作を確認。スマートフォンの実機では未確認）
- Android版を手元で作る場合だけ: Java 21、Android SDK（環境変数 `ANDROID_HOME` で場所を指定）

## 起動方法

```
npm install
npm run dev          # Web版
npm run dev:mobile   # スマホ版
```

表示されたURLをブラウザで開きます。

## 使いかた

1. 「代表的な条件」から見たい状況を選びます
2. 「観測者の磁気緯度」を動かし、空の色と断面図の変化を見ます
3. 「地球の丸み」と「大気の散乱」を切り替え、それぞれの影響を比べます

| 条件 | 見え方 | 明るさ（真下との比） |
|---|---|---|
| 真下で見る（観測者67度） | 黄緑 | 約91% |
| 地平線近くに見る（観測者60度） | 緑。上部は赤 | 約25% |
| 赤い上部だけ見る（観測者50度） | 赤 | 約1/700 |
| 日本で見る低緯度オーロラ（観測者35度） | 赤 | 約1/17 |

緯度はすべて磁気緯度です。北海道は、地理緯度では約43度、磁気緯度では約35度にあたります。

教育用の近似計算のため、観測計画や定量的な評価には使えません。省略した内容は、画面の下部に記載しています。

## 公開用ファイルの作成

```
npm run build
npm run preview          # Web版の確認
npm run preview:mobile   # スマホ版の確認
```

`dist/web/` と `dist/mobile/` に静的ファイルが出力されます。任意のWebサーバーに配置できます。`index.html` をファイルとして直接開いても動作しないため、手元での確認には上の `preview` コマンドを使ってください。

`main` ブランチにpushすると、GitHub Actionsがテストとビルドを行い、成功した場合だけGitHub Pagesを更新します。

## スマートフォンで使う

[スマホ版](https://circleratio.github.io/aurora/mobile/) を開き、次の操作でホーム画面に追加します。一度開けば、オフラインでも使えます。

- iPhone（Safari）: 共有ボタンから「ホーム画面に追加」
- Android（Chrome）: メニューから「ホーム画面に追加」または「アプリをインストール」

新しい版が公開されると、アプリを一度開いて閉じた後、次に開いたときに切り替わります。

開発中の画面を試すには、PCと同じWi-Fiに接続し、次のコマンドで表示される「Network」のURLをスマートフォンで開きます。同じネットワークの他の端末からも開けるため、信頼できるネットワークで実行してください。

```
npm run dev:mobile -- --host
```

この方法ではオフライン動作は試せません。別の場所に公開する場合は、`dist/mobile/` をHTTPSのWebサーバーに配置してください。

## Android版

### インストール

1. Androidの端末で [GitHub Releases](https://github.com/circleratio/aurora/releases/latest) を開き、`aurora-<版番号>.apk` をダウンロードします
2. ダウンロードしたファイルを開きます。初回は、ブラウザやファイルアプリに「不明なアプリのインストール」を許可するよう求められます
3. インストール後は、通信がなくても起動できます

新しい版は、同じ手順で上書きインストールできます。アプリを削除する必要はありません。

Google Playでは配布していません。

### 手元でAPKを作る

```
npm run android:build
```

`android/app/build/outputs/apk/release/app-release.apk` が出力されます。署名鍵を指定しない場合はデバッグ鍵で署名されるため、公開用のAPKとは互いに上書きインストールできません。

画面だけを変更した場合は、`npm run android:sync` でスマホ版のビルド結果を `android/` に反映し、Android Studioで `android/` を開いて実行することもできます。

### 公開の手順

`.github/workflows/android.yml` が、pushのたびにAPKを作り、Actionsの成果物として保存します。GitHub Releasesに公開するには、次の準備と手順が必要です。

初回だけ、署名鍵を作ってGitHubに登録します。鍵をなくすと既存のアプリを上書き更新できなくなるため、鍵ファイルとパスワードは安全な場所に保管してください。鍵ファイルはリポジトリに入れないでください。

```
keytool -genkeypair -keystore aurora-release.jks -alias aurora -keyalg RSA -keysize 4096 -validity 10000
base64 -w 0 aurora-release.jks   # 出力をANDROID_KEYSTORE_BASE64に登録する
```

リポジトリの Settings → Secrets and variables → Actions に、次の4つを登録します。

| 名前 | 値 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | 鍵ファイルをBase64にした文字列 |
| `ANDROID_KEYSTORE_PASSWORD` | 鍵ファイルのパスワード |
| `ANDROID_KEY_ALIAS` | 鍵の別名（上の例では `aurora`） |
| `ANDROID_KEY_PASSWORD` | 鍵のパスワード |

公開するときは、`package.json` の `version` を上げてmainにpushした後、同じ版番号のタグを作ります。次のどちらでもかまいません。

- コマンドで作る場合:

  ```
  git tag v0.3.0
  git push origin v0.3.0
  ```

- GitHubの画面で作る場合: リポジトリの Releases →「Draft a new release」を開き、「Choose a tag」に `v0.3.0` と入力して「Create new tag」を選び、Target が `main` であることを確かめて「Publish release」を押します。数分後、そのリリースにAPKが追加されます

タグと `package.json` の版番号が一致しない場合や、Secretsが登録されていない場合は、公開せずに失敗します。

## ディレクトリ構成

| 場所 | 内容 |
|---|---|
| `src/core/` | 共有部（物理計算、状態、図の描画） |
| `src/web/` | Web版の画面 |
| `src/mobile/` | スマホ版の画面、オフライン動作、アイコン |
| `android/` | Android版のネイティブプロジェクト（Capacitor） |
| `capacitor.config.ts` | Android版の設定 |
| `tests/` | テスト |
| `scripts/` | アイコンの生成（スマホ版、Android版） |
| `doc/` | 要求仕様、設計、実装計画 |

## テスト

```
npm test
```

## ドキュメント

- [要求仕様](doc/requirement.md)
- [設計](doc/spec.md)
- [実装計画](doc/plan.md)

## ライセンス

[MIT License](LICENSE)
