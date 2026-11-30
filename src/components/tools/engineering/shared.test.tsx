import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { EngineeringAlert, PresetItem, RelatedToolLinkItem, StandardRef } from "@/lib/engineering/common";
import {
  AlertStack,
  EngineeringWorkspace,
  PresetBar,
  RelatedToolLinks,
  ResultMetricCard,
  TierADisclaimer,
  TierBComplianceBanner,
  TierCStandardDetails,
} from "./shared";

const AVOIDED_ENGINEERING_TERMS = [
  "35kV 以上高压输变电",
  "电网潮流仿真",
  "继保定值整定",
  "正式计算书",
  "审图依据",
  "施工图签章",
  "合规证明",
  "有限元分析",
  "整体抗震建模",
  "机械结构公差",
  "岩土基坑支护",
  "安全系数笼统倍乘",
  "HRB335",
  "旧版 3 号钢",
  "经验估算截面",
  "非标定制断面",
] as const;

describe("engineering/shared components", () => {
  it("isolates electrical and structural domain wrappers and renders Tier A/B/C primitives without avoided terms", () => {
    const formulas = ["I_k = c · U_j / (√3 · X_* · U_ref)"];
    const references: StandardRef[] = [
      { code: "GB 55024-2022", clause: "3.2.1", note: "供配电安全与应急电源隔离底线" },
    ];

    const electricalHtml = renderToStaticMarkup(
      <EngineeringWorkspace domain="electrical">
        <TierBComplianceBanner domain="electrical" />
        <TierADisclaimer domain="electrical" />
        <TierCStandardDetails formulas={formulas} references={references} />
      </EngineeringWorkspace>,
    );
    const structuralHtml = renderToStaticMarkup(
      <EngineeringWorkspace domain="structural">
        <TierBComplianceBanner domain="structural" />
        <TierADisclaimer domain="structural" />
      </EngineeringWorkspace>,
    );

    expect(electricalHtml).toContain('data-engineering-domain="electrical"');
    expect(electricalHtml).toContain('role="alert"');
    expect(electricalHtml).toContain("工程估算");
    expect(electricalHtml).toContain("本地处理");
    expect(electricalHtml).toContain("不替代正式设计计算书及审图结论");
    expect(electricalHtml).toContain("<strong>GB 55024-2022</strong>（3.2.1）");
    expect(structuralHtml).toContain('data-engineering-domain="structural"');
    expect(structuralHtml).toContain("极限状态");

    const customBannerHtml = renderToStaticMarkup(
      <EngineeringWorkspace domain="structural">
        <TierBComplianceBanner domain="structural" title="自定义强条：">
          严禁超筋脆性破坏。
        </TierBComplianceBanner>
        <TierCStandardDetails defaultOpen formulas={formulas} references={references} />
      </EngineeringWorkspace>,
    );
    expect(customBannerHtml).toContain("自定义强条：");
    expect(customBannerHtml).toContain("严禁超筋脆性破坏。");
    expect(customBannerHtml).toContain("open=\"\"");

    for (const html of [electricalHtml, structuralHtml]) {
      for (const term of AVOIDED_ENGINEERING_TERMS) {
        expect(html).not.toContain(term);
      }
    }
  });

  it("renders PresetBar, AlertStack (using ToolError for danger), ResultMetricCard, and parameterless RelatedToolLinks", () => {
    const presets: PresetItem<{ kva: number }>[] = [
      { id: "p1", label: "办公配电", tag: "1000 kVA", note: "典型办公楼", data: { kva: 1000 } },
      { id: "p2", label: "工业车间", tag: "1600 kVA", data: { kva: 1600 } },
    ];
    const alerts: EngineeringAlert[] = [
      { id: "a1", level: "ok", title: "负载率正常", detail: "满足常态要求" },
      { id: "a2", level: "warn", title: "接近裕度", detail: "建议复核 N-1" },
      { id: "a3", level: "danger", title: "越界阻断", detail: "超出核定范围" },
    ];
    const links: RelatedToolLinkItem[] = [
      { href: "/tools/transformer-sizing-loss?kva=1000", label: "配电变压器选型" },
      { href: "/tools/thermal-stability-sizing", label: "热稳定截面校验" },
    ];

    const html = renderToStaticMarkup(
      <EngineeringWorkspace domain="electrical">
        <PresetBar activeId="p1" onSelect={vi.fn()} presets={presets} />
        <ResultMetricCard
          badge="GB 55024-2022"
          label="三相短路电流"
          subMetrics={[
            { label: "两相短路", value: "16.2 kA" },
            { label: "峰值电流", value: "47.7 kA" },
            { label: "短路容量", value: "324 MVA" },
          ]}
          value="18.7 kA"
        />
        <AlertStack alerts={alerts} />
        <RelatedToolLinks links={links} />
      </EngineeringWorkspace>,
    );

    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("1000 kVA");
    expect(html).toContain("18.7 kA");
    expect(html).toContain("GB 55024-2022");
    expect(html).toContain("两相短路");
    expect(html).toContain('class="tool-error" role="alert"');
    expect(html).toContain("越界阻断");
    expect(html).toContain('href="/tools/transformer-sizing-loss"');
    expect(html).not.toContain("?kva=1000");
  });
});
