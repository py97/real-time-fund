---
sidebar_position: 7
title: 常见问题 (FAQ)
sidebar_label: 7. 常见问题 (FAQ)
---

# 常见问题 (FAQ)

欢迎来到基估宝常见问题解答中心。以下整理了关于估值原理、数据源选择、客户端支持、分组统计、高级功能及隐私安全的常见疑问。

---

<details className="faq-accordion" open>
  <summary>1. 为什么盘中“估值”和晚间公布的“最终净值”有偏差？</summary>
  <div className="faq-content">
    <p>盘中实时估值是基于基金最新财报披露的<b>前十大重仓股</b>盘中走势结合估值模型推导的理论估算值，仅供盘中趋势跟踪参考。实际偏差产生的原因通常包括：</p>
    <ul>
      <li><b>非重仓股影响</b>：基金定期报告仅披露前十大重仓股（通常占股票仓位的 40%~60%），其余隐形持仓的涨跌无法直接按重仓股推算。</li>
      <li><b>基金经理调仓</b>：基金经理可能在报告期后或交易日内进行了调仓换股、增减仓位。</li>
      <li><b>大额申赎与费率计提</b>：申赎资金冲击及每日计提的管理费、托管费也会带来微调。</li>
    </ul>
    <p>当晚间基金公司公布当日正式净值后，系统会自动以官方净值更新收益，并在基金旁显示「今日净值已更新」徽章。</p>
  </div>
</details>

<details className="faq-accordion">
  <summary>2. 多数据源怎么选？「自动切源」和「有效源检查」有什么区别？</summary>
  <div className="faq-content">
    <ul>
      <li><b>基础数据源 1 / 2 / 3</b>：提供多路盘中估值，遇到某一数据源盘中未更新或偏差较大时可手动切换。</li>
      <li><b>数据源 4 与数据源 5（PRO 专享）</b>：数据源 4 会在检测到全球类 QDII 基金时自动显示；数据源 5 为 PRO 增强估值源。PRO 会员还可在切换弹框中直接查看各数据源的「昨日预测误差」与「最准」标记。</li>
      <li><b>自动切源（PRO 专享）</b>：系统基于历史估值走势与实际净值走势的线段拟合度，自动为单只或全列表基金匹配误差最优的数据源（显示为「自动源N」）。</li>
      <li><b>有效源检查（已登录免费用户）</b>：批量检测当前列表中正在使用的数据源是否有效，自动将无数据或失效的数据源切换至可用源。</li>
    </ul>
  </div>
</details>

<details className="faq-accordion">
  <summary>3. 是否有 iOS / Android 客户端？如何在手机上安装？</summary>
  <div className="faq-content">
    <p>目前已正式推出 <b>Android 客户端</b> 与 <b>iOS 客户端（TestFlight 公测中）</b>，同时完美兼容浏览器 PWA 轻应用：</p>
    <ul>
      <li><b>Android 客户端</b>：访问官网下载区（<code>https://jigubao.app/home/#mobile-download</code>）通过官方直链或百度网盘下载 APK 安装包（支持 Android 8.0+）。</li>
      <li><b>iOS 客户端</b>：通过官网下载区的 Apple TestFlight 链接加入公测即可安装。</li>
      <li><b>PWA 添加到桌面</b>：iOS Safari 点击分享按钮 →「添加到主屏幕」；Android Chrome/Edge 点击右上角菜单 →「添加到主屏幕 / 安装应用」。</li>
    </ul>
  </div>
</details>

<details className="faq-accordion">
  <summary>4. 如何理解「全部」「自选」「自定义分组」「汇总」与「关联持仓」的关系？</summary>
  <div className="faq-content">
    <ul>
      <li><b>「全部」与「自选」</b>：两者共用同一套全局底层持仓数据。</li>
      <li><b>自定义分组</b>：每个自定义分组拥有完全独立的持仓、交易流水与定投计划，互不干扰。</li>
      <li><b>关联持仓</b>：如果某只基金在「全部」中未单独设置持仓，但在多个自定义分组中有持仓，系统会在「全部」中自动将其加权汇总并标注「关联持仓」图标。</li>
      <li><b>「汇总」视图</b>：当存在多个含持仓的分组时自动出现，按分组卡片维度统计全局总资产与盈亏，关联持仓不会被重复计算在内。</li>
    </ul>
  </div>
</details>

<details className="faq-accordion">
  <summary>5. 为什么「行情」「美股」需要登录？「涨跌提醒」支持哪些设备推送？</summary>
  <div className="faq-content">
    <ul>
      <li><b>行情与美股中心</b>：热门板块、实时板块资金流向、美股期指与全球产业快照需要云端接口鉴权，因此需登录后解锁查看。</li>
      <li><b>涨跌提醒（PRO 专享）</b>：支持 <b>PC 端桌面浏览器</b>（关闭网页后后台仍可接收，需在对应浏览器授权「开启本机通知」）以及 <b>iOS 客户端</b> 原生推送。在中国大陆使用 Chrome 接收 Web Push 可能需要代理，建议优先使用 Safari 或 Edge 浏览器。</li>
    </ul>
  </div>
</details>

<details className="faq-accordion">
  <summary>6. 「波段信号」的防守波段和趋势持有有什么区别？</summary>
  <div className="faq-content">
    <p>波段信号基于历史分位数、Z-Score、布林带 %B、BIAS 与 RSI 五项指标加权得出 <code>0~1</code> 位置评分（<code>&lt; 0.3</code> 为低位区，<code>&gt; 0.7</code> 为高位区）：</p>
    <ul>
      <li><b>防守波段（默认）</b>：侧重规避下跌与震荡回撤，适合震荡市、熊市或风险厌恶风格，但在单边牛市可能过早止盈踏空。</li>
      <li><b>趋势持有</b>：侧重捕捉持续上涨波段，适合指数基金、成长基金与牛市行情，但回撤承受相对更大、退出信号更慢。</li>
    </ul>
    <p>波段信号及回测指标（胜率、策略收益、Alpha 超额收益等）仅供历史统计参考，请结合自身风险承受能力谨慎决策。</p>
  </div>
</details>

<details className="faq-accordion">
  <summary>7. 截图 OCR 导入每天有多少次额度？如何提高识别准确率？</summary>
  <div className="faq-content">
    <ul>
      <li><b>每日额度</b>：基础版用户每日 <b>20 次</b>（普通模型），PRO 会员每日 <b>50 次</b>（AI 高级大模型，精度更高、速度更快）。</li>
      <li><b>使用范围</b>：持仓截图导入与交易记录截图导入共享当日 OCR 额度。</li>
      <li><b>提高准确率技巧</b>：尽量裁剪保留清晰的基金名称/代码、持有金额/份额、持仓收益/成本或交易金额与时间区域，避免过多无关广告或折叠遮挡文字。</li>
    </ul>
  </div>
</details>

<details className="faq-accordion">
  <summary>8. 多设备云同步出现“其他设备登录/冲突提示”怎么办？</summary>
  <div className="faq-content">
    <p>为确保跨端数据一致性，云端同一时间仅允许一台活跃设备写入更新：</p>
    <ul>
      <li>如果你换到新设备并希望以当前设备继续修改，在冲突提示框点击<b>「立即接管」</b>即可将当前设备设为活跃设备并同步。</li>
      <li>如果你只是在某台设备上临时查看、不想修改上传云端数据，可在「设置 → 常规设置」中关闭<b>「自动同步」</b>开关，此后本机改动不会覆盖云端，仅接收云端更新。</li>
    </ul>
  </div>
</details>

<details className="faq-accordion">
  <summary>9. 我的持仓数据和财务信息存储在哪里？注销账号后会怎样？</summary>
  <div className="faq-content">
    <p>基估宝坚持<b>「本地优先 (Local-First)」</b>的设计原则：</p>
    <ul>
      <li>默认情况下，所有基金、持仓、交易与偏好设置均保存在你本机浏览器的本地存储中。</li>
      <li>启用云端同步后，数据通过 Supabase 认证体系安全存储于云端，仅本人账号可读写；主界面资产汇总支持一键「隐藏资产」脱敏展示。</li>
      <li>如需彻底停止云端账户，可在「设置 → 账号安全 → 注销账户」中自助申请：确认后立即退出所有设备并停止云同步与推送，云端个人数据将在 24 小时内清理完毕并邮件通知，本机仍保留游客数据。</li>
    </ul>
  </div>
</details>

---

:::caution
注：本工具所有估值、板块与波段信号数据仅供学习与辅助参考，不构成任何投资建议。基金投资有风险，入市需谨慎。
:::
