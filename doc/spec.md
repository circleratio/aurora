# オーロラ色シミュレータ 設計

`doc/requirement.md` を実現するための設計を示す。

## 1. 技術構成

| 項目 | 採用 | 理由 |
|---|---|---|
| 言語 | TypeScript（strict） | 要求仕様による |
| ビルド | Vite | 静的ファイルとして出力できる |
| UI | フレームワークなし（DOM API） | 画面が1つで、状態も少ない |
| 描画 | 空はCanvas 2D、断面図とグラフはSVG | 下記 |
| テスト | Vitest | 物理計算を単体で検証できる |
| Android版 | Capacitor | スマホ版のビルド結果をそのままアプリに同梱できる |

空の描画にWebGLは使わない。空は滑らかなので、低解像度で計算して拡大すれば足りる。計算をTypeScriptだけに置けるため、画面とテストで同じ物理計算を使える。

実行時の依存ライブラリは持たない。Service Workerも自前で用意する。Capacitorはビルドにだけ使い、画面のJavaScriptからは読み込まない。

## 2. ディレクトリ構成

```
aurora/
├── package.json             依存パッケージ、コマンド、バージョン
├── tsconfig.json
├── vite.config.ts           Web版とスマホ版のビルド設定
├── vitest.config.ts         テスト設定
├── capacitor.config.ts      Android版の設定（アプリID、同梱するフォルダ）
├── doc/                     要求仕様、設計、実装計画
├── .github/workflows/       テストと公開の自動実行
├── scripts/
│   └── make-icons.mjs       スマホ版とAndroid版のアイコンを生成する
├── android/                 Android版のネイティブプロジェクト（Capacitorが生成）
├── src/
│   ├── core/                Web版とスマホ版の共有部
│   │   ├── physics/         DOMに依存しない純粋関数だけを置く
│   │   │   ├── constants.ts     物理定数、発光線の定義
│   │   │   ├── geometry.ts      地平線、視線とカーテンの交差
│   │   │   ├── emission.ts      発光の高度分布
│   │   │   ├── atmosphere.ts    大気の減衰
│   │   │   ├── radiance.ts      視線に沿った積分
│   │   │   ├── color.ts         波長強度から表示色への変換
│   │   │   └── summary.ts       可視判定、要約値
│   │   ├── view/            表示部品
│   │   │   ├── sky.ts           観測者から見た空
│   │   │   ├── crossSection.ts  地球の断面図
│   │   │   ├── comparison.ts    緯度別の比較
│   │   │   ├── spectrum.ts      スペクトル・透過率グラフ
│   │   │   ├── controls.ts      操作項目
│   │   │   ├── explanation.ts   理由の説明文
│   │   │   ├── format.ts        数値の表示形式
│   │   │   ├── dom.ts           要素の取得、要約値の表示
│   │   │   └── components.css   表示部品の共通スタイル
│   │   ├── state.ts         画面の状態、入力範囲、プリセット
│   │   └── store.ts         状態の保持と再描画の予約
│   ├── web/                 Web版の画面（index.html、main.ts、style.css）
│   └── mobile/              スマホ版の画面（同上）
│       ├── platform.ts      Android版の中で動いているかの判定
│       ├── sw.js            オフライン動作のService Worker
│       └── public/          マニフェスト、アイコン
└── tests/                   src/ と同じ構成
```

- 依存の向きは `web・mobile → core/view → core/physics` の一方向とする
- `web` と `mobile` は互いに参照しない。画面の配置だけを持ち、計算や図の描画は `core` に置く

## 3. 物理モデル

### 3.1 定数と発光分布

地球半径は `R = 6371 km`、発光の範囲は高度80〜500 kmとする。この範囲外の発光は0とする。

高度分布にはChapman型の関数を使う。ピークで1になる。

```
z = (h − h_peak) / H
p(h) = exp(1 − z − exp(−z))
```

| 発光線 | 波長 [nm] | h_peak [km] | H [km] | 強度の初期値 | 調整範囲 |
|---|---|---|---|---|---|
| 赤 | 630.0 | 250 | 50 | 0.07 | 0〜2 |
| 緑 | 557.7 | 115 | 15 | 1.0 | 0〜2 |
| 青紫 | 427.8 | 105 | 12 | 0.3 | 0〜2 |

これらは教育用の近似値であり、特定の観測を再現するものではない。強度は相対値で、単位を持たない。

### 3.2 カーテンの形

カーテンは、指定した磁気緯度を中心に南北方向へガウス分布で広がる。標準偏差は0.1度（約11 km）とし、中心から0.3度で打ち切る。東西方向には一様とする。

### 3.3 視線の幾何

視線は、高緯度側を0度とする方位角と、仰角で指定する。観測者から距離 `s` の点の高度 `h` と緯度を次のように求める。

| 地球の丸み | 高度 | 緯度 |
|---|---|---|
| オン | `sqrt(R² + 2Rs·sin(e) + s²) − R` | 極軸方向の成分から逆正弦で求める |
| オフ | `s·sin(e)` | 観測者の緯度 + 高緯度方向の水平距離 / R |

緯度差 `Δ` の場所で、地平線上に見える最低高度は `R(1/cosΔ − 1)` である。丸みがオフの場合は0とする。

### 3.4 視線に沿った積分

薄いカーテンを取りこぼさないよう、等間隔ではなく交差区間だけを積分する。

1. 視線が高度80 kmと500 kmを通る距離を求める
2. 視線がカーテンの両端の緯度を通る距離を求める。丸みがオンのときは2次方程式、オフのときは1次方程式の解になる
3. これらの距離を並べて区間に分け、カーテンの内側にある区間だけを残す
4. 各区間を24分割し、中点則で発光を積分する

24分割と1,000分割の差が2%以内であることを、テストで確認する。

### 3.5 大気の減衰

```
透過率 T = exp(−X(e)·(τ_R(λ) + τ_A(λ)))
τ_R(λ) = 0.008569 λ⁻⁴ (1 + 0.0113 λ⁻² + 0.00013 λ⁻⁴)    λの単位はµm
τ_A(λ) = β λ^(−1.3)
X(e)   = 1 / (sin e + 0.50572 (e + 6.07995)^(−1.6364))  括弧内のeの単位は度
```

- `τ_R` はレイリー散乱、`τ_A` はエアロゾル、`X` は大気の通過量（Kasten–Youngの近似式）を表す
- 「空気の澄み具合」は `β` に対応する。範囲は0〜0.2、初期値は0とする
- 「大気の散乱」をオフにすると、レイリー散乱とエアロゾルの両方を無効にして `T = 1` とする
- `X` は「地球の丸み」の設定によらず同じ式を使う。2つの要因を独立に比較するためである
- オゾンによる吸収は扱わない。画面の説明に明記する

清浄な大気での計算値は次のとおり。

| 発光線 | 天頂方向の τ_R | 地平線（X ≈ 37.9）での透過率 |
|---|---|---|
| 赤 | 0.0560 | 12.0% |
| 緑 | 0.0919 | 3.1% |
| 青紫 | 0.2726 | 0.01%未満 |

### 3.6 表示色

1. 発光線ごとの強度に、CIE 1931等色関数の近似式（Wymanらの多峰ガウス近似）を掛けてXYZを求める
2. 露出の倍率を掛ける
3. 線形sRGBへ変換し、負の値を0にする
4. 最大値が1を超える場合は、色相を保つため全成分を同じ比率で縮める
5. sRGBのガンマ補正をかける

単色光はsRGBで表せる範囲の外にあるため、表示色は近似になる。白を混ぜて範囲内に収める方法は、赤が桃色に寄るため採用しない。

### 3.7 明るさと可視判定

- **基準輝度**: 同じオーロラを真下から見上げ、大気の散乱を適用しない場合のピーク輝度とする
- **自動露出**: オーロラのある方角（南北方向の面内）でのピーク輝度が0.8になる倍率とする。見えない場合は基準輝度から倍率を決める
- **明るさの調整**: 自動露出に対し、−3〜+3段（1段で2倍）の補正をかける
- **可視判定**: ピーク輝度が基準輝度の `2e-4` 倍未満なら「見えない」とする。発光強度がすべて0の場合も「見えない」とする

初期強度でオーロラを67度に置いた場合、基準輝度に対する比は次のようになる。しきい値は、散乱の設定によらず50度を「見える」、45度を「見えない」と判定するよう定めたもので、人の目の感度を表すものではない。

| 観測者 | 散乱オン | 散乱オフ |
|---|---|---|
| 50度 | 1.4e-3 | 1.0e-2 |
| 45度 | 1.5e-5 | 1.3e-4 |

## 4. 主要な型と関数

```ts
// physics/constants.ts
type LineId = 'red' | 'green' | 'blue';
type PerLine = Record<LineId, number>;

// state.ts
interface SimParams {
  observerLat: number;      // magnetic latitude, degrees
  auroraLat: number;        // magnetic latitude, degrees
  intensity: PerLine;
  curvature: boolean;
  scattering: boolean;
  aerosol: number;          // beta
}
interface ViewState {
  params: SimParams;
  exposureEv: number;
  fov: 'auto' | 'allsky' | 'horizon';
  sharedExposure: boolean;  // comparison panels only
}
function clampParams(p: SimParams): SimParams;

// physics/geometry.ts
interface Ray { azimuthDeg: number; elevationDeg: number }
interface Segment { start: number; end: number }  // km along the ray
function minVisibleAltitude(deltaLatDeg: number, curvature: boolean): number;
function elevationOfAltitude(deltaLatDeg: number, altitudeKm: number, curvature: boolean): number;
function curtainSegments(ray: Ray, p: SimParams): Segment[];

// physics/emission.ts
function emissionAt(line: LineId, altitudeKm: number): number;

// physics/atmosphere.ts
function airMass(elevationDeg: number): number;
function transmittance(wavelengthNm: number, elevationDeg: number, p: SimParams): number;

// physics/radiance.ts
function radiance(ray: Ray, p: SimParams): { emitted: PerLine; observed: PerLine };

// physics/color.ts
function luminance(v: PerLine): number;
function toSrgb(v: PerLine, exposure: number): [number, number, number];

// physics/summary.ts
interface Summary {
  visible: boolean;
  emitting: boolean;
  minAltitudeKm: number;
  peakElevationDeg: number;
  peakLuminance: number;
  referenceLuminance: number;
  relativeBrightness: number;   // against the reference luminance
  emitted: PerLine;             // at the peak
  observed: PerLine;            // at the peak
}
function summarize(p: SimParams): Summary;
```

`SimParams` は物理計算でも使うため、型の定義は `physics/constants.ts` に置き、`state.ts` から再公開する。

## 5. 画面

5.1〜5.6はWeb版とスマホ版に共通の仕様とする。スマホ版だけの違いは5.7に示す。

Web版では、左に操作項目、右に表示を置く。表示は上から、空と説明文、断面図、比較、グラフの順とする。幅が900 px以下の場合は1列に並べる。600 px以下では、断面図とグラフを横スクロールにして文字の大きさを保つ。

### 5.1 観測者から見た空

| 視野 | 投影 | 範囲 |
|---|---|---|
| 全天 | 天頂を中心とする円形の魚眼 | 仰角0〜90度、全方位 |
| 地平線拡大 | 横が方位、縦が仰角の直交座標 | 方位±60度、仰角0〜30度 |

- 「自動」では、オーロラのピークの仰角が25度以上なら全天、それ未満なら地平線拡大とする。見えない場合は地平線拡大とする
- 地平線拡大では、オーロラのある側を画面の中央にする
- 160×90の格子で計算し、拡大して描く。左右対称なので半分だけ計算する
- 地平線、地面、仰角の目盛り、方角は、表示解像度で重ねて描く

### 5.2 地球の断面図

- 観測者とオーロラを通る南北方向の断面を描く
- 発光層を色で示し、地平線より下の部分は斜線と薄い色で区別する
- 観測者からの水平な視線と、最低可視高度を表示する
- 高度方向は3倍に拡大し、「高度は3倍に拡大」と表示する。拡大しても見える範囲の判定が変わらないよう、地平線の視線も同じ座標変換で曲線として描く
- 「地球の丸み」がオフの場合は、地面を直線で描く

### 5.3 緯度別の比較

- 67度、60度、50度、45度を、現在のオーロラの条件で並べる
- 各パネルは仰角0〜30度に統一し、80×45の格子で計算する。オーロラが30度より上にある場合は「上空にあります」と表示し、ピークの色を見本として添える
- 初期状態では、基準輝度が0.8になる露出を全パネルで共有する
- 各パネルに、緯度、基準輝度に対する明るさ、ピークの色を表示する

### 5.4 スペクトル・透過率グラフ

- 波長400〜700 nmを横軸とする2つのグラフを縦に並べる
- 上段は3本の発光線について、発光時と観測時の強度を棒で示す。発光時の最大値を1とし、地平線に隠れた分は発光時の値に含めない
- 下段は、ピーク仰角での透過率を曲線で示す。ポインターを重ねた波長の値を表示する
- グラフの下に、発光線ごとの値を表で示す
- 見えない場合、上段は空とし、下段は仰角0度の値を示す

### 5.5 説明文

上から順に評価し、最初に該当したものを表示する。

| 条件 | 説明の要旨 |
|---|---|
| 発光強度がすべて0 | 発光していないため見えない |
| 見えない、かつ最低可視高度が発光の上限付近以上 | 全体が地平線の下にあるため、この緯度からは見えない |
| 見えない（その他） | 光が弱すぎるため見えない |
| 最低可視高度が150 km以上 | 下部の緑が地平線に隠れ、上部の赤だけが見える |
| ピーク仰角が15度未満、散乱オン | 大気を長く通るため、青紫や緑が弱まる |
| その他 | 発光層を広く見渡せるため、発光に近い色で見える |

- 「上限付近」は470 km以上とする。カーテンの幅により、中心緯度の計算値より少し低い高度まで見えるためである
- 赤の発光が0で、最低可視高度が150 km以上の場合は、「赤だけが見える」とは表示しない
- 要因をオフにしている場合は、その設定が現実と異なることを添える

画面下部に、近似と省略した内容（屈折、オゾン、空の明るさ、肉眼とカメラの違い）を常に表示する。

### 5.6 プリセット

| 名称 | 観測者 | オーロラ | 赤 | 緑 | 青紫 |
|---|---|---|---|---|---|
| 真下で見る | 67 | 67 | 0.07 | 1 | 0.3 |
| 地平線近くに見る | 60 | 67 | 0.07 | 1 | 0.3 |
| 赤い上部だけ見る | 50 | 67 | 0.07 | 1 | 0.3 |
| 日本で見る低緯度オーロラ | 35 | 48 | 1.5 | 1 | 0.3 |

プリセットを選ぶと、要因の切り替えをオン、澄み具合と明るさ、視野を初期値に戻す。

### 5.7 スマホ版

| 領域 | 内容 |
|---|---|
| 上部（固定） | 空、見え方の見出し、色・仰角・明るさ、観測者の緯度 |
| 中央（スクロール） | 選択中のタブの内容 |
| 下部（固定） | タブ（操作、断面図、比較、グラフ） |

- 説明文と近似の一覧は「断面図」タブに置く
- 要約は常に1行に収め、操作中に上部の高さが変わらないようにする
- 断面図は左右の余白を切り取り、文字を大きく、ラベルを短くする
- 横向きで高さが600 px以下の場合は、左に上部の内容、右にタブを置く
- 再描画は、上部と選択中のタブだけを対象とする
- タブは左右の矢印キーでも切り替えられる

### 5.8 オフライン動作

- ビルド時に、全ファイルの一覧と、内容から求めた版番号を `sw.js` に埋め込む
- 初回の起動時に全ファイルを保存し、以後は保存した版から表示する
- 新しい版は起動時に裏で保存し、アプリを閉じて次に開いたときに切り替える。古い版と新しい版のファイルを混在させないためである
- 保存したファイルの照合では、サーバーの `Vary` ヘッダーを無視する。無視しないと、`Vary: Origin` を返すサーバーではJavaScriptとCSSが見つからず、オフラインで画面が表示されない
- Service Workerを使えない環境（HTTPでの接続など）では、オフライン動作だけを省き、ほかの機能は動作させる
- Android版ではService Workerを登録しない。全ファイルがアプリに同梱されており、登録すると更新後も古い版が1回表示されるためである

### 5.9 Android版

スマホ版のビルド結果（`dist/mobile/`）をCapacitorでアプリに同梱する。画面と動作はスマホ版と同じとし、Android版だけの画面は持たない。

| 項目 | 値 |
|---|---|
| アプリID | `io.github.circleratio.aurora` |
| アプリ名 | オーロラ色シミュレータ |
| 最低対応版 | Android 8.0（API 26。Capacitor 9の既定値） |
| 版名 / 版コード | `package.json` の版番号 / `major × 10000 + minor × 100 + patch` |
| 画面の向き | 縦横とも可 |
| 権限 | `INTERNET` のみ。Capacitorが同梱ファイルを `https://localhost` として表示するために要求する。外部とは通信しない |

- Android版の中で動いているかは、Capacitorが画面に用意する `window.Capacitor.isNativePlatform()` で判定する。`@capacitor/core` は読み込まない
- 状態バーとナビゲーションバーは画面に重ねて表示し（`viewport-fit=cover`）、スマホ版と同じ `env(safe-area-inset-*)` で余白を取る。Capacitorの `SystemBars` の既定の処理（`insetsHandling: native`）に任せる
- 起動画面とアプリの背景はスマホ版の背景色 `#0b0e17` とし、Capacitorの標準画像は使わない
- アイコンは `scripts/make-icons.mjs` で、スマホ版と同じ絵からアダプティブアイコン（前景と背景色）と、旧形式のアイコンを各解像度で作る
- `android/` はリポジトリに含める。同梱するWebファイル（`android/app/src/main/assets/public/`）は生成物として含めない

#### 署名

| 状況 | 署名 |
|---|---|
| 環境変数 `ANDROID_KEYSTORE_PATH`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` がそろっている | 指定の固定鍵 |
| そろっていない | 手元のデバッグ鍵 |

固定鍵で署名したAPKだけを公開する。鍵が変わると上書き更新ができないため、鍵は利用者がGitHubのSecretsに登録して保持する。

## 6. 状態と再描画

- 状態は `ViewState` の1つだけとし、変更のたびに全表示を更新する
- 更新は `requestAnimationFrame` にまとめ、1フレームにつき1回だけ行う
- 比較パネルは、観測者の緯度、視野だけが変わった場合は再計算しない
- 目標は1回の更新が33 ms以内とする。空の計算は、左右対称を利用して半分に減らす
- 操作中は比較パネルの格子を40×23に下げ、操作が150 ms止まったら80×45で描き直す

## 7. エラー処理

| 状況 | 対応 |
|---|---|
| 範囲外の値 | `clampParams` で範囲内に収める |
| 数値でない値（NaNなど） | 初期値に置き換える |
| Canvas 2Dを利用できない | 空と比較の位置にメッセージを表示し、断面図とグラフは動作させる |
| 2次方程式に実数解がない | 交差なしとして扱う |

物理計算の関数は、範囲内の入力に対して例外を投げない。

## 8. 操作性

- スライダーと切り替えには標準のHTML要素を使い、キーボードで操作できるようにする
- 色だけに頼らず、「赤」「緑」「青紫」の文字を併記する
- 空の表示には、要約を代替テキストとして付ける

## 9. ビルドと配布

| コマンド | 内容 |
|---|---|
| `npm run dev` / `npm run dev:mobile` | Web版 / スマホ版の開発用サーバーを起動する |
| `npm run build` | 型検査を行い、`dist/web/` と `dist/mobile/` に出力する |
| `npm run build:web` / `npm run build:mobile` | 片方だけをビルドする |
| `npm run preview` / `npm run preview:mobile` | ビルド結果を表示する |
| `npm run icons` | アイコンを作り直す |
| `npm run android:sync` | スマホ版をビルドし、`android/` に同梱する |
| `npm run android:build` | 上記に続けて、`android/app/build/outputs/apk/release/` にAPKを出力する |
| `npm test` | 単体テストを実行する |

`vite.config.ts` の `base` は `./` とし、任意のパスに配置できるようにする。スマホ版の公開にはHTTPSが必要である。

公開先はGitHub Pagesとする。`main` へのpushを契機に、`.github/workflows/pages.yml` がテストとビルドを行い、Web版をサイトの最上位、スマホ版を `mobile/` に配置する。テストに失敗した場合は公開しない。

Android版は `.github/workflows/android.yml` で作る。

| 契機 | 処理 |
|---|---|
| `main` へのpush、Pull Request | テストの後にAPKを作り、Actionsの成果物として保存する。鍵のSecretsがなければデバッグ鍵で署名する |
| `v` で始まるタグのpush | タグが `v` + `package.json` の版番号と一致し、鍵のSecretsがそろっている場合だけ、固定鍵で署名したAPKを `aurora-<版番号>.apk` としてGitHub Releasesに公開する。そのタグのリリースが既にある場合（GitHubの画面でリリースを作り、同時にタグを作った場合）は、そのリリースにAPKを追加する。どちらかを満たさない場合は失敗させる |

`package.json` の版番号が `x.y.z`（数字だけ）の形でない場合は、ビルドせずに失敗させる。版番号はファイル名に使うためである。

Secretsは `ANDROID_KEYSTORE_BASE64`（鍵ファイルをBase64にしたもの）、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` の4つとする。ビルドにはJava 21とAndroid SDKを使う。

バージョンは `package.json` だけで管理する。Android版の版名と版コードも、`android/app/build.gradle` がビルド時に `package.json` から求める。

## 10. テスト方針

### 単体テスト

| 対象 | 確認内容 |
|---|---|
| `geometry` | 最低可視高度が緯度差0、7、17、22度で0、約48、約291、約500 kmになる |
| `geometry` | 緯度差7度、高度110 kmの仰角が約4.5度になる |
| `geometry` | カーテンと交差しない視線では、区間が空になる |
| `geometry` | オーロラが観測者より低緯度側にある場合も、対称に計算できる |
| `emission` | ピーク高度で1、80 km未満と500 km超で0になる |
| `atmosphere` | 透過率が赤、緑、青紫の順に高く、散乱オフでは1になる |
| `radiance` | 24分割と1,000分割の結果の差が2%以内になる |
| `color` | 出力が常に0〜255に収まる。赤だけの入力で赤成分、緑だけの入力で緑成分が最大になる |
| `summary` | 発光強度がすべて0の場合に「見えない」となる |
| `state` | 範囲外の値とNaNを補正する |
| `explanation` | 各条件で対応する説明文を選ぶ |
| `mobile/platform` | `window.Capacitor.isNativePlatform()` が真の場合だけAndroid版と判定する。`Capacitor` がない場合や関数でない場合は偽とする |
| `mobile/sw` | `Vary` を無視して照合する。画面の移動にはアプリ本体を返す。自分の古い保存領域だけを削除する |

### 受け入れテスト

要求仕様の受け入れ基準を、オーロラ67度、初期強度の条件で自動化する。

- 観測者67度と60度のピークの色は、緑成分が最大になる
- 観測者50度のピークの色は、赤成分が最大で、緑成分がほぼ0になる。散乱をオフにしても変わらない
- 観測者50度で丸みをオフにすると、ピークの色は緑成分が最大になる
- 観測者45度では「見えない」となる

画面の見た目、操作の反映、描画速度は、ブラウザで手動確認する。
