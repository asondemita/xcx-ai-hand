# AIカメラ（手）

<img src="src/gui/lib/libraries/extensions/entry/entry-icon.svg" width="300" alt="AIカメラ（手） のアイコン">

カメラにうつった **手** を見つけられる [Xcratch](https://xcratch.github.io/) の拡張機能です。
Google の [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/guide) を使って、指先や手首の場所をステージの座標で調べたり、グー・チョキ・パーなどの手の形を見分けたりできます。

体・顔・物を見つけたいときは、別の拡張機能「[AIカメラ（体）](https://asondemita.github.io/xcx-ai-body/)」「[AIカメラ（顔）](https://asondemita.github.io/xcx-ai-face/)」「[AIカメラ（物）](https://asondemita.github.io/xcx-ai-object/)」を使います。

## 使い方（Xcratch への入れ方）

1. [Xcratch エディタ](https://xcratch.github.io/editor) を開く
2. 「新しいプロジェクト」をクリックする
3. 左下の「拡張機能を追加」ボタンを押す
4. 「拡張機能を読み込む」を選ぶ
5. 入力欄に、次の URL を貼り付ける

   ```
   https://asondemita.github.io/xcx-ai-hand/dist/aiHand.mjs
   ```

   <input type="button" value="URL をコピー" onclick="navigator.clipboard.writeText('https://asondemita.github.io/xcx-ai-hand/dist/aiHand.mjs');this.value='コピーしました'">

6. 「OK」を押すと、「AIカメラ（手）」のブロックが使えるようになります

カメラを使うので、ブラウザが「カメラの使用を許可しますか？」と聞いてきたら「許可」を選んでください。

> ℹ️ **カメラの映像のあつかいについて**
> - カメラの映像は、使っているパソコンやタブレットのブラウザの中だけで調べます。映像や検出した結果がサーバに送信されることはありません。
> - 検出を始めるときに、検出用のプログラム（約 15MB）とモデル（約 8MB）を取りよせます。そのためインターネットにつながっている必要があります。
> - 取りよせる先は、この拡張機能を置いているのと同じサイト（`asondemita.github.io`）だけです。ほかのサイト（CDN など）は使いません。
> - MediaPipe には、使われ方の統計（機能の種類・処理時間など。映像は含みません）を Google に送るしくみがありますが、この拡張機能では取りのぞいてあります。

## できること（ブロック一覧）

**ビデオ**

| ブロック | 説明 |
|---|---|
| <img src="images/blocks/videoToggle.png" width="180" style="max-width:none" alt="ビデオを [入] にする"> | 「入」／「切」／「左右反転」。「入」は鏡のようにうつります |
| <img src="images/blocks/setVideoTransparency.png" width="211" style="max-width:none" alt="ビデオの透明度を [50] にする"> | 0 でくっきり、100 でとうめい |

**みつける**

| ブロック | 説明 |
|---|---|
| <img src="images/blocks/startDetection.png" width="152" style="max-width:none" alt="手をみつけはじめる"> | はじめて使うときはプログラムとモデルを取りよせるので、少し時間がかかります。ビデオが「切」のときは自動で「入」になります。みつけはじめると、見つけた手の点と線がステージに重なって表示されます |
| <img src="images/blocks/stopDetection.png" width="173" style="max-width:none" alt="手をみつけるのをやめる"> | 手をみつけるのをやめて、点と線を消します。ビデオはそのままです |
| <img src="images/blocks/setLandmarksVisible.png" width="175" style="max-width:none" alt="みつけた点を [隠す]"> | 「隠す」／「表示する」。手の点と線は最初から表示されています。じゃまなときは「隠す」で消せます |
| <img src="images/blocks/isFound.png" width="149" style="max-width:none" alt="手がみつかった"> | 手が今うつっているかどうか。「もし」や「〜まで待つ」に入れて使います |

**手**（手が 2 つうつっているときは、ステージの左にある手を調べます）

| ブロック | 説明 |
|---|---|
| <img src="images/blocks/handPosition.png" width="239" style="max-width:none" alt="手の [人差し指] の [x座標]"> | 手の場所をステージの x座標・y座標で調べます。場所は 人差し指・親指・中指・薬指・小指・手首 から選べます。指は指先の場所です |
| <img src="images/blocks/whenGesture.png" width="190" style="max-width:none" alt="手の形が [グー] のとき"> | 手が選んだ形になったときに動きます。形は グー・チョキ・パー・指さし・親指を上げる・親指を下げる から選びます |
| <img src="images/blocks/isGesture.png" width="171" style="max-width:none" alt="手の形が [グー]"> | 手の形が グー・チョキ・パー・指さし・親指を上げる・親指を下げる のどれかになっているかどうか。「もし」に入れて使います |

### おぼえておくこと

- 同時に見つけられる手は 2 つまでです。2 つうつっているとき、ブロックはいつも **ステージのいちばん左にある手** を調べます。右手か左手かは区別しません。
- 手が見つかっていないとき、座標のブロックは空になります。空のまま「x座標を ( ) にする」に入れると 0 になるので、「手がみつかった」で確かめてから使います。「手の形が ( )」は、手が見つかっていないときはいつも false です。
- 手の形は、手のひらか手の甲をカメラに向けて、手全体がうつるようにすると見分けやすくなります。どの形にも当てはまらないときは、どれも false になります。
- 「指さし」は人差し指を 1 本だけ上に立てた形、「チョキ」は人差し指と中指を立てた形です。
- 「手の形が ( ) のとき」は、手がその形に **なったとき** に 1 回だけ動きます。同じ形をつづけている間は、もう一度は動きません。いちど別の形にするか、手をカメラからはずすと、次にその形になったときにまた動きます。
- 赤い停止ボタンを押すと、みつけるのも止まります（ビデオはそのままです）。もう一度使うときは「手をみつけはじめる」を実行します。
- 場所のメニューには数を入れたブロックをはめることもできます。MediaPipe のランドマーク番号（0〜20）をそのまま指定できます（たとえば 5 は人差し指のつけ根、9 は中指のつけ根）。

### サンプルプログラム（人差し指についてくるボール）

手をみつけはじめて、スプライト（ボール）を人差し指の先に動かしつづけます。手が見つからない間は、スプライトを隠します。
手の点と線は最初から表示されるので、表示のためのブロックは入れていません。

<img src="images/sample.png" width="645" alt="🏁 が押されたとき / 手をみつけはじめる / ずっと { もし ＜手がみつかった＞ なら { 表示する / x座標を (手の [人差し指] の [x座標])、y座標を (手の [人差し指] の [y座標]) にする } でなければ { 隠す } }">

- [このサンプルを Xcratch で開く](https://xcratch.github.io/editor/#https://asondemita.github.io/xcx-ai-hand/projects/hand-tracking.sb3)（拡張機能も一緒に読みこまれます。🏁 を押して、カメラを許可してください）
- ファイルは [projects/hand-tracking.sb3](projects/hand-tracking.sb3) です。

<iframe src="https://xcratch.github.io/editor/player#https://asondemita.github.io/xcx-ai-hand/projects/hand-tracking.sb3" width="540px" height="460px" allow="camera"></iframe>

手をカメラに向けて、手全体がうつるようにしましょう。「人差し指」を「親指」や「手首」に変えたり、「もし <手の形が [グー]> なら」でスプライトのコスチュームをかえたりして、ためしてみましょう。

## うまく動かないとき

- **「みつかった」がずっと false のまま**
  - 「手をみつけはじめる」を実行しましたか。このブロックを実行するまで、何もみつけません。
  - 最初の 1 回は、プログラムとモデル（合わせて約 23MB）を読みこむので、数十秒かかることがあります。教室でいっせいに始めると、もっと時間がかかります。
  - 赤い停止ボタンを押したあとは、もう一度「手をみつけはじめる」を実行します。
- **カメラの映像が出ない**
  - ブラウザのアドレスバーにあるカメラのマークから、カメラを「許可」にして、ページを読みこみ直します。
  - ほかのタブやアプリ（ビデオ通話など）がカメラを使っていたら、そちらを閉じます。
- **しばらく待っても動かない**
  - ページを読みこみ直して、もう一度ためします。
  - 学校のネットワークでは、フィルタリングでプログラムやモデルが止められていることがあります。この拡張機能のプログラムとモデルは、すべて `asondemita.github.io` から読みこみます。このサイトが開けるか、先生に確かめてもらってください。

## 開発者向け

### 必要なものをインストール

```sh
npm install
```

### 開発環境の準備

`scratch-vm` のフォルダを指定して実行します（`src/vm/extension-support` と `src/vm/util` へのリンクを作ります）。

```sh
npm run setup-dev -- ../scratch/scratch-vm
```

### ビルド（モジュールにまとめる）

```sh
npm run build      # 1回だけビルド
npm run watch      # 変更を見張って自動でビルド
```

### テスト

```sh
npm run test
```

### WASM とモデル（同梱しているもの）

学校のフィルタリングで CDN が止められても動くように、検出に使うファイルはすべて `dist/` に入れてあり、拡張機能のモジュールと同じ場所から読みこみます。

| 場所 | 中身 |
|---|---|
| `dist/tasks-vision-{バージョン}/wasm/` | `@mediapipe/tasks-vision` の WASM（`node_modules` からのコピー、4 個で約 29MB） |
| `dist/models/gesture_recognizer.task` | 手の検出モデル（MediaPipe Gesture Recognizer、約 8MB。手の点と手の形の両方を調べます） |

```sh
npm run bundle-assets   # WASM をコピーし、モデルがあることを確かめる
```

モデルはリポジトリに入れてあり、このスクリプトでは取りよせません。
モジュールを `https://…/dist/aiHand.mjs` や `https://…/dist/1.2.3/aiHand.mjs` から読みこむと、その `dist/` の中を見に行きます。`dist/` のない場所から読みこんだときは、公開先（`asondemita.github.io`）のものを使います。

### MediaPipe の統計の送信を止めていること

`@mediapipe/tasks-vision` 1.3.0 は、検出器の種類や処理時間などの統計を 1 分ごとに Google のサーバへ送る作りになっています（映像は含みません）。
この拡張機能は公開先のほかのホストと通信しない決まりなので、ビルドのとき（`scripts/rollup.config.mjs` の `no-metrics`）に、まとめこむライブラリから統計をためる所・送るタイマー・送り先を取りのぞいています。
ライブラリが変わって書きかえが当たらなくなったときは、ビルドが失敗します。送り先の文字列がビルド結果に残っていないことは、テストでも確かめています。

### MediaPipe のバージョンを上げるとき

`@mediapipe/tasks-vision` の JavaScript は `dist/aiHand.mjs` にまとめてあり、WASM は同じバージョンのものを `dist/tasks-vision-{バージョン}/wasm/` から読みこみます。
`package.json` のバージョンと、`src/vm/extensions/block/index.js` の `TASKS_VISION_VERSION` を同じ値にそろえ、`npm run bundle-assets` を実行してください（そろっていないとき、WASM が足りないときはテストが失敗します）。
古いバージョンの WASM のフォルダは、前の版のモジュール（`dist/{バージョン}/`）が使うので消さないでください。

### サンプルプログラムを作り直すとき

`projects/hand-tracking.sb3` は `python3 scripts/make-sample-project.py` で作っています。ブロックの名前を変えたときは作り直してください（サンプルが今のブロックだけを使っているかは、テストで確かめています）。

### ブロックの画像を作り直すとき

`images/` にあるブロックの画像は `npm run capture-blocks` で作っています（Google Chrome が必要です）。ヘッドレスの Chrome で Xcratch のエディタを開き、手元の `dist/` と `projects/` を読みこませて、ブロックを 1 つずつ切り出します。ブロックの名前やサンプルプログラムを変えたときは、`npm run build` のあとに作り直して、README の `<img>` も出力された行に合わせて直してください。

`images/ogp.png` は、ページを共有したときに出る画像（og:image）です。拡張機能のアイコン（`entry-icon.svg`）を 1200×744 の PNG にしたもので、`_config.yml` で指定しています。アイコンを変えたときは、この PNG も作り直してください。

### バージョンアップと公開

`npm version patch`（または `minor` / `major`）でバージョンを上げると、ビルド・`dist/{バージョン}/` の作成・`dist/versions.json` の更新・コミット・タグ付けが自動で行われます。
そのあとタグ（`vX.Y.Z`）を push すると、GitHub Actions が `dist/`・`projects/`・`images/`・`README.md`・拡張機能のアイコン（`entry-icon.svg`）を GitHub Pages に公開します。

```sh
git push origin main
git push origin vX.Y.Z
```

## ライセンスと出典

- [MediaPipe](https://github.com/google-ai-edge/mediapipe)（Apache License 2.0）の `@mediapipe/tasks-vision` と、Google が公開している検出モデル（Gesture Recognizer）を使っています。WASM とモデルは `dist/` に同梱して再配布しています。モジュールにまとめた `@mediapipe/tasks-vision` は、上に書いたとおり統計の送信を取りのぞいてあります。
- MediaPipe は Google LLC の商標です。この拡張機能は Google が作ったものではありません。

## ホームページ

[https://asondemita.github.io/xcx-ai-hand/](https://asondemita.github.io/xcx-ai-hand/)
