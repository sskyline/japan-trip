# 京都·东京 七日 — 行程网站

2026.11.25 – 12.1,阪进东出,公共交通。数据来源:`26京都.xlsx`(未入库)。

线上地址(GitHub Pages):**https://sskyline.github.io/japan-trip/**

## 常用命令

```bash
pnpm dev          # 本地开发 → http://localhost:3000
pnpm build        # 静态导出到 out/
scripts/deploy.sh # 构建并发布到 GitHub Pages(强制更新 gh-pages 分支)
```

## 结构

- `src/data/` — 行程/地点/路线数据(本地 JSON,WGS84 坐标;路线为示意)
- `src/components/` — TripApp(布局)、TripMap(地图)、Timeline(行程)、Panels(餐厅/备忘/物品)
- `public/images/sights/` — 景点照片(Wikimedia Commons / Pexels,署名见弹窗)
- `public/vendor/` — MapLibre worker(maplibre-gl 升级后必须重新拷贝)

地图瓦片来自 OpenFreeMap,浏览器端直接请求,无 API key。
