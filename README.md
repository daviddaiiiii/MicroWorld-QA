# MicroWorld-QA

[在线评测与案例图谱](https://daviddaiiiii.github.io/MicroWorld-QA/) · [榜单 JSON](results/leaderboard.json) · [逐题结果](results/predictions/pure_vision/) · [图像署名](ATTRIBUTION.md)

MicroWorld-QA 是 [OpenMHS](https://github.com/daviddaiiiii/OpenMHS) 显微视觉问答基准的结果发布页，覆盖活细胞事件、显微镜状态判断和成像数据理解。

## Track A 裸眼纯视觉

12 款模型评测 50 道题，共得到 **597/600** 条有效作答，均有匿名双裁判评分。Claude 5.5 Opus 和 Sonnet 补跑后均完成 50 题，综合分分别为 **77.81** 和 **70.58**。Gemini 4 Carbon 有 2 题超时，Gemini 4 Neon 有 1 题超时。

被测模型只接收匿名图像与问题。综合分由视觉准确度（50%）、可靠性抗幻觉（25%）与具身可执行性（25%）组成，按有效作答取均值。榜单同时给出分项覆盖率、耗时及可观测的 Token 用量。Track B 的工具辅助评测结果待发布。

## 数据与网页

- [题库 manifest](dataset/manifest.json) 含 50 道题的提示词、参考答案、评分细则和公开图像索引。
- [逐题 JSON](results/predictions/pure_vision/) 按模型提供原作答、评分、可观测耗时及缺测状态。逐题质量分和裁判分使用 0–1，榜单质量分使用 0–100。
- 全部 50 道题均可直接查看图像，包括 182 张输入帧、25 张拼图和 2 张分割参考图。第三方素材的使用和再分发遵循各自的许可，来源及处理方式见[图像署名](ATTRIBUTION.md)。站点代码沿用 [OpenMHS 的 GPL-3.0](LICENSE)。

下载仓库后直接打开 index.html 即可离线浏览完整图谱。GitHub Pages 从 main 分支的根目录发布静态文件。

## EventLab 显微事件调度台

[在手机或电脑上回放 35 类事件](https://daviddaiiiii.github.io/MicroWorld-QA/eventlab/) · [来源与模拟说明](eventlab/web/REPORT.html) · [样本索引](eventlab/results/catalog.csv)。回放预览按视图分块加载。所有调度均为模拟，操作记录与校订仅保存于当前浏览器。
