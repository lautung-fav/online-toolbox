"use client";

import type { GroundingTopologyId } from "@/lib/electrician/lighting-safety";
import styles from "./electrician.module.css";

interface GroundingDiagramSvgProps {
  readonly system: GroundingTopologyId;
}

/**
 * 亮/暗双主题适配的 TN-S / TN-C-S / TT 低压接地拓扑轻量 SVG。
 * 采用纯 JSX 内联 viewBox，突出 N 与 PE 分开后严禁再次合并的施工红线。
 */
export function GroundingDiagramSvg({ system }: GroundingDiagramSvgProps) {
  return (
    <div className={styles.svgWrap}>
      <svg
        aria-label={`${system} 接地系统拓扑示意图`}
        className={styles.svgResponsive}
        role="img"
        viewBox="0 0 640 216"
      >
        <defs>
          <pattern
            height="10"
            id="pe-stripe-grounding"
            patternTransform="rotate(45)"
            patternUnits="userSpaceOnUse"
            width="10"
          >
            <rect fill="#16a34a" height="10" width="5" />
            <rect fill="#facc15" height="10" width="5" x="5" />
          </pattern>
        </defs>

        <rect
          fill="var(--surface)"
          height="212"
          rx="10"
          stroke="var(--line)"
          width="636"
          x="2"
          y="2"
        />

        {/* 电源变压器侧 */}
        <rect
          fill="var(--surface-soft)"
          height="130"
          rx="8"
          stroke="var(--line-strong)"
          width="116"
          x="18"
          y="26"
        />
        <text fill="var(--text)" fontSize="12" fontWeight="700" textAnchor="middle" x="76" y="54">
          变压器电源
        </text>
        <text fill="var(--text-muted)" fontSize="10.5" textAnchor="middle" x="76" y="74">
          中性点工作接地
        </text>
        <text fill="var(--text-soft)" fontSize="10.5" fontWeight="600" textAnchor="middle" x="76" y="90">
          ≤ 4 Ω (≤100kVA≤10Ω)
        </text>

        {/* 变压器接地符号 */}
        <line stroke="#16a34a" strokeWidth="2.5" x1="76" x2="76" y1="156" y2="178" />
        <line stroke="#16a34a" strokeWidth="2.5" x1="60" x2="92" y1="178" y2="178" />
        <line stroke="#16a34a" strokeWidth="2.5" x1="66" x2="86" y1="184" y2="184" />
        <line stroke="#16a34a" strokeWidth="2.5" x1="71" x2="81" y1="190" y2="190" />

        {/* 三相相线 L1/L2/L3 */}
        <line stroke="#dc2626" strokeWidth="2.5" x1="134" x2="538" y1="46" y2="46" />
        <text fill="#ef4444" fontSize="11" fontWeight="700" x="148" y="38">
          L1(黄) / L2(绿) / L3(红) 相线
        </text>

        {system === "TN-S" && (
          <>
            <line stroke="#0ea5e9" strokeWidth="3" x1="134" x2="538" y1="92" y2="92" />
            <text fill="#0ea5e9" fontSize="11" fontWeight="700" x="148" y="84">
              N 淡蓝（工作零线 · 全程独立）
            </text>
            <line stroke="url(#pe-stripe-grounding)" strokeWidth="4" x1="134" x2="538" y1="134" y2="134" />
            <text fill="#16a34a" fontSize="11" fontWeight="700" x="148" y="152">
              PE 黄绿双色（全程与 N 严格分开，严禁并接或串开关）
            </text>
          </>
        )}

        {system === "TN-C-S" && (
          <>
            <line stroke="#0ea5e9" strokeWidth="3.5" x1="134" x2="296" y1="110" y2="110" />
            <text fill="#0ea5e9" fontSize="11" fontWeight="700" x="148" y="102">
              PEN 合一（入户总箱前）
            </text>
            <circle cx="296" cy="110" fill="#d97706" r="5" />
            <line stroke="#d97706" strokeWidth="2" x1="296" x2="296" y1="115" y2="176" />
            <line stroke="#d97706" strokeWidth="2" x1="284" x2="308" y1="176" y2="176" />
            <line stroke="#d97706" strokeWidth="2" x1="289" x2="303" y1="181" y2="181" />
            <text fill="#d97706" fontSize="10.5" fontWeight="700" textAnchor="middle" x="296" y="76">
              入户总箱分开点 + 重复接地 ≤ 10 Ω
            </text>
            <line stroke="#0ea5e9" strokeWidth="3" x1="296" x2="538" y1="94" y2="94" />
            <text fill="#0ea5e9" fontSize="11" fontWeight="700" x="314" y="88">
              N 淡蓝
            </text>
            <line stroke="url(#pe-stripe-grounding)" strokeWidth="4" x1="296" x2="538" y1="134" y2="134" />
            <rect
              className={styles.svgDangerRect}
              height="22"
              rx="5"
              width="210"
              x="318"
              y="150"
            />
            <text className={styles.svgDangerText} fontSize="11" fontWeight="700" textAnchor="middle" x="423" y="165">
              分开后 N 与 PE 严禁再次合并！
            </text>
          </>
        )}

        {system === "TT" && (
          <>
            <line stroke="#0ea5e9" strokeWidth="3" x1="134" x2="538" y1="92" y2="92" />
            <text fill="#0ea5e9" fontSize="11" fontWeight="700" x="148" y="84">
              N 淡蓝（仅电源侧接地，不引至外壳）
            </text>
            <rect
              className={styles.svgDangerRect}
              height="26"
              rx="6"
              width="148"
              x="320"
              y="33"
            />
            <text className={styles.svgDangerText} fontSize="11" fontWeight="700" textAnchor="middle" x="394" y="50">
              必须配装 RCD (≤ 30 mA)
            </text>
            <path d="M 468 134 L 538 134" fill="none" stroke="url(#pe-stripe-grounding)" strokeWidth="4" />
            <line stroke="#16a34a" strokeWidth="2.5" x1="468" x2="468" y1="134" y2="178" />
            <line stroke="#16a34a" strokeWidth="2.5" x1="452" x2="484" y1="178" y2="178" />
            <line stroke="#16a34a" strokeWidth="2.5" x1="458" x2="478" y1="184" y2="184" />
            <line stroke="#16a34a" strokeWidth="2.5" x1="463" x2="473" y1="190" y2="190" />
            <text fill="#16a34a" fontSize="11" fontWeight="700" textAnchor="end" x="444" y="154">
              用户侧独立接地极 RA（需满足 RA · Ia ≤ 50 V）
            </text>
          </>
        )}

        {/* 负载设备金属外壳 */}
        <rect
          fill="var(--surface-soft)"
          height="130"
          rx="8"
          stroke="var(--line-strong)"
          width="82"
          x="538"
          y="26"
        />
        <text fill="var(--text)" fontSize="12" fontWeight="700" textAnchor="middle" x="579" y="84">
          负载设备
        </text>
        <text fill="var(--text-muted)" fontSize="10.5" textAnchor="middle" x="579" y="102">
          金属外壳接 PE
        </text>
      </svg>
    </div>
  );
}
