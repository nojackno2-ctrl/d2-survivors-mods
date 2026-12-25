# D2 Survivors 單機 Mod 合集

這是一個 **《D2 Survivors》非官方單機 Mod 專案**，收錄三個各自獨立、可搭配「D2 倖存者工具包」最小 Mod 載入器注入遊玩的玩法模組。

> **重要聲明**
> - **需要工具包**：本專案只提供 Mod 清單（`mod.json`）與腳本（`main.js`），須由「D2 倖存者工具包」的單機 Mod 載入器（`helper/mods.js`）注入遊戲頁面。
> - **只限單機**：偵測到線上模式（`d2s:online` 或 `__d2guard.saveMode() === "online"`）時，載入器會一律拒載並停用所有 Mod。
> - **不含遊戲檔案**：本專案不包含任何官方程式碼、資料表、字型、圖片或音效素材。
> - **與官方無關**：非官方社群作品，不修改官方安裝檔、不連外、不碰線上排行榜或存檔檢查。

## 收錄的 Mod

| Mod | ID | 類型 | 說明 |
|---|---|---|---|
| 無盡模式 | `community.endless-mode` | 主玩法（`hooks: ["runMode"]`） | 停住單幕 360 秒倒數，每 60 秒推進一波並提升怪物倍率，記錄個人最佳波次、存活時間與擊殺數。 |
| 頭目連戰 | `community.boss-rush` | 主玩法（`hooks: ["runMode"]`） | 清除小怪後依序挑戰 14 隻頭目，每隻之間休息數秒，預設 1 輪結算（可設無限輪戰）。 |
| 每日任務 | `community.daily-quests` | 唯讀任務（`hooks: []`） | 依本機日期產生 3 個固定任務（同日重開完全相同），純唯讀觀測進度，完成後發放合法金幣／精華獎勵。 |

### 同時啟用規則
- **無盡模式**與**頭目連戰**皆宣告 `hooks: ["runMode"]`，兩者互斥，同時只允許啟用其中一個。
- **每日任務**為純唯讀觀測，可與無盡模式或頭目連戰同時啟用。

## 目錄結構

```text
mods/
  endless-mode/   # mod.json + main.js
  boss-rush/      # mod.json + main.js
  daily-quests/   # mod.json + main.js
tests/            # 純 Node 單元測試（使用假遊戲物件，不啟動遊戲）
```

## 怎麼用與跑測試

1. 透過支援 `helper/mods.js` 的工具包版本於**單機隔離環境**載入各 mod 的 `mod.json` 與 `main.js`（所有數值可在 `mod.json` 的 `settings` 調整；所有標記 `[需實測]` 的遊戲互動行為皆已包成布林開關）。
2. 執行純 Node 測試：

```bash
node tests/run.cjs
```

## 實機要驗證的清單

- **無盡模式**：對齊 `actStart` 是否影響幕內其他計時器／特效；改寫新生成怪 `maxLife`/`life`/`damage` 是否被遊戲重算蓋回；長時間不換幕的屍體／貼圖記憶體累積；高波次與自動戰鬥 `recovery`/`watchdog` 配合。
- **頭目連戰**：訓練場內呼叫 `director.boss()` 是否能正常預載貼圖與掉寶（不行則關閉 `preferTraining` 改用一般關卡清場）；連續召喚不同幕頭目的記憶體釋放；`uber`/`clone` 在非恐怖層的縮放；5 秒休息倒數與自動戰鬥 `watchdog`／`exits.js` 配合。
- **每日任務**：換幕／`clearField`／續玩局時 `kills` 與 `gold` 差額歸零判斷；同時開啟頭目連戰極快秒殺兩隻頭目時的 `boss.uid` 偵測。
