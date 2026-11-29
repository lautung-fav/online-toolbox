"use client";

import type { KeyboardEvent } from "react";
import type {
  MotorLoadType,
  SwitchTopologyId,
  SwitchWiringResult,
  ThermalRelayPlacement,
} from "@/lib/electrician/protection-motor";

function handleSvgKeyDown(event: KeyboardEvent<SVGGElement>, onActivate: () => void) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    onActivate();
  }
}

export interface StarDeltaSchematicSvgProps {
  stage: "star" | "delta";
  relayPlacement: ThermalRelayPlacement;
  loadType: MotorLoadType;
  exactInLabel: string;
  lineRelayRangeLabel: string;
  windingRelayLabel: string;
  onToggleStage?: (next: "star" | "delta") => void;
}

/**
 * 三相电机星三角（Y-Δ）起动轻量级双态 SVG：
 * 展示 KM1（主 0.58 IN）、KM2（星 0.33 IN）、KM3（角 0.58 IN）吸合互锁与绕组端子接法，
 * 并对比热继电器装于主线（1.0–1.05 IN）与装于绕组相内（0.58 IN）的整定边界。
 */
export function StarDeltaSchematicSvg({
  stage,
  relayPlacement,
  loadType,
  exactInLabel,
  lineRelayRangeLabel,
  windingRelayLabel,
  onToggleStage,
}: StarDeltaSchematicSvgProps) {
  const isStar = stage === "star";
  const starAccent = "#16a34a";
  const deltaAccent = "#2563eb";
  const relayAccent = "#d97706";
  const idleStroke = "var(--line-strong)";

  const km1Fill = "color-mix(in srgb, #16a34a 13%, var(--surface))";
  const km2Fill = isStar
    ? "color-mix(in srgb, #16a34a 15%, var(--surface))"
    : "var(--surface-soft)";
  const km3Fill = !isStar
    ? "color-mix(in srgb, #2563eb 15%, var(--surface))"
    : "var(--surface-soft)";

  const lineRelayActive = relayPlacement === "line-side";
  const windingRelayActive = relayPlacement === "phase-winding";

  return (
    <svg
      aria-label="三相电机星三角起动与热继电器整定位置示意图"
      role="img"
      style={{ width: "100%", height: "auto", display: "block" }}
      viewBox="0 0 660 278"
    >
      <rect
        fill="var(--surface)"
        height="274"
        rx="10"
        stroke="var(--line)"
        width="656"
        x="2"
        y="2"
      />

      {/* 顶部标题与模式状态徽标 */}
      <text fill="var(--text)" fontSize="12" fontWeight="700" x="20" y="28">
        380V 三相电源 (L1 / L2 / L3) → 电机额定 IN ≈ {exactInLabel}
      </text>
      <rect
        fill={
          loadType === "heavy-load"
            ? "color-mix(in srgb, #dc2626 14%, var(--surface))"
            : "color-mix(in srgb, #16a34a 12%, var(--surface))"
        }
        height="22"
        rx="11"
        stroke={loadType === "heavy-load" ? "#dc2626" : starAccent}
        strokeWidth="1"
        width="174"
        x="466"
        y="12"
      />
      <text
        fill={loadType === "heavy-load" ? "#ef4444" : starAccent}
        fontSize="11"
        fontWeight="700"
        textAnchor="middle"
        x="553"
        y="27"
      >
        {loadType === "heavy-load" ? "重载警示：禁用 Y-Δ" : isStar ? "阶段 1：Y 星形起动中" : "阶段 2：Δ 三角形运行中"}
      </text>

      {/* 三相母线 L1 / L2 / L3 */}
      <line stroke="#eab308" strokeWidth="3" x1="42" x2="42" y1="44" y2="218" />
      <line stroke="#16a34a" strokeWidth="3" x1="74" x2="74" y1="44" y2="218" />
      <line stroke="#dc2626" strokeWidth="3" x1="106" x2="106" y1="44" y2="218" />
      <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="42" y="232">
        L1
      </text>
      <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="74" y="232">
        L2
      </text>
      <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="106" y="232">
        L3
      </text>

      {/* FR1 主线热继电器位（进线侧 1.0–1.05 IN） */}
      <rect
        fill={
          lineRelayActive
            ? "color-mix(in srgb, #f59e0b 18%, var(--surface))"
            : "var(--surface-soft)"
        }
        height="46"
        rx="7"
        stroke={lineRelayActive ? relayAccent : idleStroke}
        strokeWidth={lineRelayActive ? "2" : "1.2"}
        width="126"
        x="16"
        y="52"
      />
      <text fill="var(--text)" fontSize="11" fontWeight="700" textAnchor="middle" x="79" y="71">
        FR1 主线位置
      </text>
      <text
        fill={lineRelayActive ? "#d97706" : "var(--text-muted)"}
        fontSize="10.5"
        fontWeight="700"
        textAnchor="middle"
        x="79"
        y="88"
      >
        1.0–1.05 IN ({lineRelayRangeLabel})
      </text>

      {/* 主线连入 KM1 */}
      <line stroke="var(--text-muted)" strokeWidth="2" x1="142" x2="162" y1="138" y2="138" />

      {/* KM1 主接触器（0.58 IN） */}
      <rect
        fill={km1Fill}
        height="52"
        rx="8"
        stroke={starAccent}
        strokeWidth="1.8"
        width="120"
        x="162"
        y="112"
      />
      <text fill="var(--text)" fontSize="12" fontWeight="700" textAnchor="middle" x="222" y="133">
        KM1 主接触器
      </text>
      <text fill={starAccent} fontSize="11" fontWeight="700" textAnchor="middle" x="222" y="151">
        闭合 · 容量 0.58 IN
      </text>

      {/* FR2 相内热继电器位（KM1 支路 0.58 IN） */}
      <rect
        fill={
          windingRelayActive
            ? "color-mix(in srgb, #f59e0b 18%, var(--surface))"
            : "var(--surface-soft)"
        }
        height="46"
        rx="7"
        stroke={windingRelayActive ? relayAccent : idleStroke}
        strokeWidth={windingRelayActive ? "2" : "1.2"}
        width="128"
        x="158"
        y="52"
      />
      <text fill="var(--text)" fontSize="11" fontWeight="700" textAnchor="middle" x="222" y="71">
        FR2 相内位置 (KM1侧)
      </text>
      <text
        fill={windingRelayActive ? "#d97706" : "var(--text-muted)"}
        fontSize="10.5"
        fontWeight="700"
        textAnchor="middle"
        x="222"
        y="88"
      >
        0.58 IN ({windingRelayLabel})
      </text>
      <line stroke={idleStroke} strokeDasharray="3 3" strokeWidth="1.5" x1="222" x2="222" y1="98" y2="112" />

      {/* 连线至绕组端子 */}
      <line stroke={starAccent} strokeWidth="2.5" x1="282" x2="306" y1="138" y2="138" />

      {/* 电机 6 线绕组接线盒 */}
      <rect
        fill="var(--surface-soft)"
        height="134"
        rx="9"
        stroke="var(--line-strong)"
        strokeWidth="1.5"
        width="184"
        x="306"
        y="52"
      />
      <text fill="var(--text)" fontSize="12" fontWeight="700" textAnchor="middle" x="398" y="74">
        电机绕组端子 (6 线 Δ 额定)
      </text>
      <text fill="var(--text-soft)" fontSize="11" fontWeight="600" textAnchor="middle" x="354" y="100">
        U1 · V1 · W1
      </text>
      <text fill="var(--text-soft)" fontSize="11" fontWeight="600" textAnchor="middle" x="442" y="100">
        W2 · U2 · V2
      </text>

      {isStar ? (
        <g>
          {/* 星形短接条 W2-U2-V2 */}
          <line stroke={starAccent} strokeLinecap="round" strokeWidth="5" x1="414" x2="470" y1="122" y2="122" />
          <circle cx="416" cy="122" fill={starAccent} r="4.5" />
          <circle cx="442" cy="122" fill={starAccent} r="4.5" />
          <circle cx="468" cy="122" fill={starAccent} r="4.5" />
          <circle cx="332" cy="122" fill={starAccent} r="4" />
          <circle cx="354" cy="122" fill={starAccent} r="4" />
          <circle cx="376" cy="122" fill={starAccent} r="4" />
          <text fill={starAccent} fontSize="11" fontWeight="700" textAnchor="middle" x="398" y="153">
            Y 接：W2-U2-V2 短接
          </text>
          <text fill="var(--text-muted)" fontSize="10.5" textAnchor="middle" x="398" y="170">
            绕组相电压 220V · 起动电流/转矩 1/3
          </text>
        </g>
      ) : (
        <g>
          {/* 角形首尾对接 U1-W2, V1-U2, W1-V2 */}
          <line stroke={deltaAccent} strokeDasharray="5 2" strokeWidth="3" x1="334" x2="418" y1="116" y2="116" />
          <line stroke={deltaAccent} strokeDasharray="5 2" strokeWidth="3" x1="354" x2="442" y1="127" y2="127" />
          <line stroke={deltaAccent} strokeDasharray="5 2" strokeWidth="3" x1="374" x2="466" y1="138" y2="138" />
          <circle cx="334" cy="116" fill={deltaAccent} r="3.5" />
          <circle cx="418" cy="116" fill={deltaAccent} r="3.5" />
          <circle cx="354" cy="127" fill={deltaAccent} r="3.5" />
          <circle cx="442" cy="127" fill={deltaAccent} r="3.5" />
          <circle cx="374" cy="138" fill={deltaAccent} r="3.5" />
          <circle cx="466" cy="138" fill={deltaAccent} r="3.5" />
          <text fill={deltaAccent} fontSize="11" fontWeight="700" textAnchor="middle" x="398" y="157">
            Δ 接：U1-W2 / V1-U2 / W1-V2
          </text>
          <text fill="var(--text-muted)" fontSize="10.5" textAnchor="middle" x="398" y="173">
            绕组相电压 380V · 全额输出运行
          </text>
        </g>
      )}

      {/* 右侧 KM2（星接触器）与 KM3（角接触器）互锁状态卡（可点击切换） */}
      <g
        aria-label="切换至 Y 星形起动状态"
        onClick={() => onToggleStage?.("star")}
        onKeyDown={(e) => onToggleStage && handleSvgKeyDown(e, () => onToggleStage("star"))}
        role={onToggleStage ? "button" : undefined}
        style={onToggleStage ? { cursor: "pointer" } : undefined}
        tabIndex={onToggleStage ? 0 : undefined}
      >
        <rect
          fill={km2Fill}
          height="54"
          rx="8"
          stroke={isStar ? starAccent : idleStroke}
          strokeWidth={isStar ? "2" : "1.3"}
          width="136"
          x="506"
          y="54"
        />
        <text fill="var(--text)" fontSize="12" fontWeight="700" textAnchor="middle" x="574" y="76">
          KM2 星接触器 (Y)
        </text>
        <text
          fill={isStar ? starAccent : "var(--text-muted)"}
          fontSize="11"
          fontWeight="700"
          textAnchor="middle"
          x="574"
          y="95"
        >
          {isStar ? "吸合 · 容量 0.33 IN" : "互锁断开"}
        </text>
      </g>

      <g
        aria-label="切换至 Δ 三角形运行状态"
        onClick={() => onToggleStage?.("delta")}
        onKeyDown={(e) => onToggleStage && handleSvgKeyDown(e, () => onToggleStage("delta"))}
        role={onToggleStage ? "button" : undefined}
        style={onToggleStage ? { cursor: "pointer" } : undefined}
        tabIndex={onToggleStage ? 0 : undefined}
      >
        <rect
          fill={km3Fill}
          height="54"
          rx="8"
          stroke={!isStar ? deltaAccent : idleStroke}
          strokeWidth={!isStar ? "2" : "1.3"}
          width="136"
          x="506"
          y="124"
        />
        <text fill="var(--text)" fontSize="12" fontWeight="700" textAnchor="middle" x="574" y="146">
          KM3 角接触器 (Δ)
        </text>
        <text
          fill={!isStar ? deltaAccent : "var(--text-muted)"}
          fontSize="11"
          fontWeight="700"
          textAnchor="middle"
          x="574"
          y="165"
        >
          {!isStar ? "吸合 · 容量 0.58 IN" : "互锁断开"}
        </text>
      </g>

      {/* 互锁连接标注 */}
      <line stroke={idleStroke} strokeDasharray="3 3" strokeWidth="1.5" x1="574" x2="574" y1="108" y2="124" />
      <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="574" y="196">
        KM2 与 KM3 须机械+电气双互锁
      </text>

      {/* 底部状态解说 */}
      <rect
        fill="var(--surface-subtle)"
        height="34"
        rx="7"
        stroke="var(--line)"
        width="620"
        x="20"
        y="236"
      />
      <text fill="var(--text-soft)" fontSize="11" fontWeight="600" x="32" y="257">
        {isStar
          ? "Y 起动阶段：KM1 + KM2 吸合，KM3 互锁断开；起动电流与转矩均降至全压直接起动的 1/3（约 1.7–2.3 IN），仅限空载/轻载。"
          : "Δ 运行阶段：KM2 释放断开后 KM3 吸合（与 KM1 共同导通），电机绕组获 380V 额定相电压并恢复 100% 额定转矩。"}
      </text>
    </svg>
  );
}

export interface SwitchWiringInteractiveSvgProps {
  topology: SwitchTopologyId;
  s1Top: boolean;
  s2Top: boolean;
  midCross: boolean;
  s1BTop: boolean;
  s2BTop: boolean;
  faultNeutralSwitched: boolean;
  evaluation: SwitchWiringResult;
  onToggleS1: () => void;
  onToggleS2: () => void;
  onToggleMid: () => void;
  onToggleS1B: () => void;
  onToggleS2B: () => void;
}

/**
 * 双控与多控开关交互仿真 SVG：
 * 覆盖一开单控 / 一开双控 / 三地多控（中途开关） / 双开双控 4 种拓扑，
 * 支持点击切换触点并实时高亮 L 相线（红）、控制跳线（红/橙）、N 中性线（淡蓝）、PE（黄绿双色）与零线误入故障态。
 */
export function SwitchWiringInteractiveSvg({
  topology,
  s1Top,
  s2Top,
  midCross,
  s1BTop,
  s2BTop,
  faultNeutralSwitched,
  evaluation,
  onToggleS1,
  onToggleS2,
  onToggleMid,
  onToggleS1B,
  onToggleS2B,
}: SwitchWiringInteractiveSvgProps) {
  const liveColor = "#dc2626"; // L 相线：红
  const neutralColor = "#0284c7"; // N 中性线：淡蓝
  const deadTravelerColor = "#d97706"; // 未导通跳线：琥珀虚线
  const idlePinColor = "var(--text-muted)";

  const isDualGang = topology === "two-way-2gang";
  const hasMid = topology === "multi-way-3loc";
  const isSingleSwitch = topology === "single-1gang";

  const height = isDualGang ? 340 : 254;
  const s1FeedColor = faultNeutralSwitched ? neutralColor : liveColor;

  const lineColor = (energized: boolean) => {
    if (faultNeutralSwitched) return neutralColor;
    return energized ? liveColor : deadTravelerColor;
  };

  const lampStroke = (lit: boolean, hasLivePotential: boolean) => {
    if (lit) return "#eab308";
    if (hasLivePotential) return liveColor;
    return "var(--line-strong)";
  };

  return (
    <svg
      aria-label="双控与多控开关接线交互仿真图"
      role="img"
      style={{ width: "100%", height: "auto", display: "block" }}
      viewBox={`0 0 660 ${height}`}
    >
      <defs>
        <pattern
          height="10"
          id="pe-stripe-switch"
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
        height={height - 4}
        rx="10"
        stroke="var(--line)"
        width="656"
        x="2"
        y="2"
      />

      {/* 左侧电源图例 */}
      <text fill={liveColor} fontSize="11.5" fontWeight="700" x="16" y="64">
        L 相线 (红)
      </text>
      <text fill={neutralColor} fontSize="11.5" fontWeight="700" x={16} y={height - 54}>
        N 中性线 (淡蓝)
      </text>
      <text fill="#16a34a" fontSize="11.5" fontWeight="700" x={16} y={height - 26}>
        PE 保护线 (黄绿)
      </text>

      {/* 电源进线：正常进开关 L，错误演示时 L 直接入灯座，N 进开关 */}
      {!faultNeutralSwitched ? (
        <path
          d="M 96 60 L 122 60 L 122 86 L 154 86"
          fill="none"
          stroke={liveColor}
          strokeWidth="3.5"
        />
      ) : (
        <>
          <path
            d="M 96 60 L 552 60 L 552 96"
            fill="none"
            stroke={liveColor}
            strokeDasharray="6 3"
            strokeWidth="3.5"
          />
          {isDualGang ? (
            <path d="M 552 96 L 552 192" fill="none" stroke={liveColor} strokeDasharray="6 3" strokeWidth="3.5" />
          ) : null}
          <path
            d={`M 96 ${height - 58} L 120 ${height - 58} L 120 86 L 154 86`}
            fill="none"
            stroke={neutralColor}
            strokeWidth="3"
          />
          <rect
            fill="color-mix(in srgb, #dc2626 14%, var(--surface))"
            height="22"
            rx="5"
            stroke="#dc2626"
            width="238"
            x="208"
            y="12"
          />
          <text fill="#ef4444" fontSize="11" fontWeight="700" x="218" y="27">
            错误示例：L 直接入灯座，关灯仍带 220V！
          </text>
        </>
      )}

      {/* ---------------- 拓扑 A 回路（所有 4 种拓扑均包含 S1） ---------------- */}
      <g
        aria-label={isSingleSwitch ? "点击切换 S1 单开单控开关" : "点击拨动 S1 开关 A 路触点"}
        onClick={onToggleS1}
        onKeyDown={(e) => handleSvgKeyDown(e, onToggleS1)}
        role="button"
        style={{ cursor: "pointer" }}
        tabIndex={0}
      >
        <rect
          fill="var(--surface-soft)"
          height="78"
          rx="8"
          stroke={faultNeutralSwitched ? "#dc2626" : "var(--line-strong)"}
          strokeWidth="1.6"
          width="86"
          x="140"
          y="46"
        />
        <text fill="var(--text)" fontSize="11.5" fontWeight="700" textAnchor="middle" x="183" y="138">
          {isSingleSwitch ? "S1 单控 (点击)" : isDualGang ? "S1-A 路 (点击)" : "S1 双控 (点击)"}
        </text>
        <circle cx="154" cy="86" fill={s1FeedColor} r="4.5" />
        <circle
          cx="210"
          cy="64"
          fill={evaluation.travelerA1TopLive ? liveColor : idlePinColor}
          r="4"
        />
        {!isSingleSwitch ? (
          <circle
            cx="210"
            cy="108"
            fill={evaluation.travelerA1BotLive ? liveColor : idlePinColor}
            r="4"
          />
        ) : null}
        <line
          stroke={s1FeedColor}
          strokeLinecap="round"
          strokeWidth="4"
          x1="154"
          x2="210"
          y1="86"
          y2={s1Top ? 64 : isSingleSwitch ? 98 : 108}
        />
      </g>

      {isSingleSwitch ? (
        /* 一开单控：S1 直接出灯控线到灯具 */
        <path
          d="M 210 64 L 552 64 L 552 96"
          fill="none"
          stroke={
            evaluation.lampALit
              ? faultNeutralSwitched
                ? neutralColor
                : liveColor
              : "var(--line-strong)"
          }
          strokeDasharray={evaluation.lampALit ? undefined : "5 3"}
          strokeWidth="3.2"
        />
      ) : (
        <>
          {/* S1 -> 中途开关或 S2 的两条双联跳线 */}
          <line
            stroke={lineColor(evaluation.travelerA1TopLive)}
            strokeDasharray={evaluation.travelerA1TopLive ? undefined : "5 3"}
            strokeWidth="3"
            x1="210"
            x2={hasMid ? 286 : 396}
            y1="64"
            y2="64"
          />
          <line
            stroke={lineColor(evaluation.travelerA1BotLive)}
            strokeDasharray={evaluation.travelerA1BotLive ? undefined : "5 3"}
            strokeWidth="3"
            x1="210"
            x2={hasMid ? 286 : 396}
            y1="108"
            y2="108"
          />

          {/* 可选：中途开关 */}
          {hasMid ? (
            <>
              <g
                aria-label="点击切换中途开关直通或交叉"
                onClick={onToggleMid}
                onKeyDown={(e) => handleSvgKeyDown(e, onToggleMid)}
                role="button"
                style={{ cursor: "pointer" }}
                tabIndex={0}
              >
                <rect
                  fill="var(--surface-soft)"
                  height="78"
                  rx="8"
                  stroke="var(--line-strong)"
                  strokeWidth="1.6"
                  width="86"
                  x="278"
                  y="46"
                />
                <text fill="var(--text)" fontSize="11.5" fontWeight="700" textAnchor="middle" x="321" y="138">
                  中途 ({midCross ? "交叉" : "直通"})
                </text>
                <circle
                  cx="290"
                  cy="64"
                  fill={evaluation.travelerA1TopLive ? liveColor : idlePinColor}
                  r="4"
                />
                <circle
                  cx="290"
                  cy="108"
                  fill={evaluation.travelerA1BotLive ? liveColor : idlePinColor}
                  r="4"
                />
                <circle
                  cx="352"
                  cy="64"
                  fill={evaluation.travelerA2TopLive ? liveColor : idlePinColor}
                  r="4"
                />
                <circle
                  cx="352"
                  cy="108"
                  fill={evaluation.travelerA2BotLive ? liveColor : idlePinColor}
                  r="4"
                />
                <line
                  stroke={lineColor(evaluation.travelerA1TopLive)}
                  strokeWidth="3"
                  x1="290"
                  x2="352"
                  y1="64"
                  y2={midCross ? 108 : 64}
                />
                <line
                  stroke={lineColor(evaluation.travelerA1BotLive)}
                  strokeWidth="3"
                  x1="290"
                  x2="352"
                  y1="108"
                  y2={midCross ? 64 : 108}
                />
              </g>
              <line
                stroke={lineColor(evaluation.travelerA2TopLive)}
                strokeDasharray={evaluation.travelerA2TopLive ? undefined : "5 3"}
                strokeWidth="3"
                x1="352"
                x2="396"
                y1="64"
                y2="64"
              />
              <line
                stroke={lineColor(evaluation.travelerA2BotLive)}
                strokeDasharray={evaluation.travelerA2BotLive ? undefined : "5 3"}
                strokeWidth="3"
                x1="352"
                x2="396"
                y1="108"
                y2="108"
              />
            </>
          ) : null}

          {/* 开关 S2-A */}
          <g
            aria-label="点击拨动 S2 开关 A 路触点"
            onClick={onToggleS2}
            onKeyDown={(e) => handleSvgKeyDown(e, onToggleS2)}
            role="button"
            style={{ cursor: "pointer" }}
            tabIndex={0}
          >
            <rect
              fill="var(--surface-soft)"
              height="78"
              rx="8"
              stroke="var(--line-strong)"
              strokeWidth="1.6"
              width="86"
              x="386"
              y="46"
            />
            <text fill="var(--text)" fontSize="11.5" fontWeight="700" textAnchor="middle" x="429" y="138">
              {isDualGang ? "S2-A 路 (点击)" : "S2 双控 (点击)"}
            </text>
            <circle
              cx="396"
              cy="64"
              fill={evaluation.travelerA2TopLive ? liveColor : idlePinColor}
              r="4"
            />
            <circle
              cx="396"
              cy="108"
              fill={evaluation.travelerA2BotLive ? liveColor : idlePinColor}
              r="4"
            />
            <circle
              cx="458"
              cy="86"
              fill={evaluation.lampALit && !faultNeutralSwitched ? liveColor : idlePinColor}
              r="4.5"
            />
            <line
              stroke={
                evaluation.lampALit
                  ? faultNeutralSwitched
                    ? neutralColor
                    : liveColor
                  : idlePinColor
              }
              strokeLinecap="round"
              strokeWidth="4"
              x1="458"
              x2="396"
              y1="86"
              y2={s2Top ? 64 : 108}
            />
          </g>

          {/* 灯控线 A 到灯具 A */}
          <path
            d="M 458 86 L 552 86 L 552 96"
            fill="none"
            stroke={
              evaluation.lampALit
                ? faultNeutralSwitched
                  ? neutralColor
                  : liveColor
                : "var(--line-strong)"
            }
            strokeDasharray={evaluation.lampALit ? undefined : "5 3"}
            strokeWidth="3.2"
          />
        </>
      )}

      {/* 灯具 A */}
      <g>
        <circle
          cx="552"
          cy="118"
          fill={
            evaluation.lampALit
              ? "#fef08a"
              : "var(--surface-soft)"
          }
          r="22"
          stroke={lampStroke(evaluation.lampALit, evaluation.lampAHasLivePotential)}
          strokeWidth="2.5"
        />
        <text
          fill={evaluation.lampALit ? "#111827" : "var(--text)"}
          fontSize="11.5"
          fontWeight="800"
          textAnchor="middle"
          x="552"
          y="122"
        >
          {evaluation.lampALit ? "A 亮" : "A 灭"}
        </text>
        <text
          fill={
            evaluation.lampAHasLivePotential && !evaluation.lampALit
              ? "#ef4444"
              : "var(--text-soft)"
          }
          fontSize="10.5"
          fontWeight="700"
          textAnchor="middle"
          x="552"
          y="154"
        >
          {evaluation.lampAHasLivePotential && !evaluation.lampALit
            ? "灯座带 220V！"
            : evaluation.lampALit
              ? "照明得电"
              : "安全断电"}
        </text>
      </g>

      {/* ---------------- 双开双控 B 路 ---------------- */}
      {isDualGang ? (
        <>
          {/* S1-A 公共端并接 L（或错误演示时并接 N）至 S1-B 公共端 */}
          <path
            d="M 122 86 L 122 204 L 154 204"
            fill="none"
            stroke={s1FeedColor}
            strokeWidth="3"
          />

          <g
            aria-label="点击拨动 S1 开关 B 路触点"
            onClick={onToggleS1B}
            onKeyDown={(e) => handleSvgKeyDown(e, onToggleS1B)}
            role="button"
            style={{ cursor: "pointer" }}
            tabIndex={0}
          >
            <rect
              fill="var(--surface-soft)"
              height="74"
              rx="8"
              stroke={faultNeutralSwitched ? "#dc2626" : "var(--line-strong)"}
              strokeWidth="1.6"
              width="86"
              x="140"
              y="166"
            />
            <text fill="var(--text)" fontSize="11.5" fontWeight="700" textAnchor="middle" x="183" y="254">
              S1-B 路 (点击)
            </text>
            <circle cx="154" cy="204" fill={s1FeedColor} r="4.5" />
            <circle
              cx="210"
              cy="184"
              fill={evaluation.travelerBTopLive ? liveColor : idlePinColor}
              r="4"
            />
            <circle
              cx="210"
              cy="224"
              fill={evaluation.travelerBBotLive ? liveColor : idlePinColor}
              r="4"
            />
            <line
              stroke={s1FeedColor}
              strokeLinecap="round"
              strokeWidth="4"
              x1="154"
              x2="210"
              y1="204"
              y2={s1BTop ? 184 : 224}
            />
          </g>

          <line
            stroke={lineColor(Boolean(evaluation.travelerBTopLive))}
            strokeDasharray={evaluation.travelerBTopLive ? undefined : "5 3"}
            strokeWidth="3"
            x1="210"
            x2="396"
            y1="184"
            y2="184"
          />
          <line
            stroke={lineColor(Boolean(evaluation.travelerBBotLive))}
            strokeDasharray={evaluation.travelerBBotLive ? undefined : "5 3"}
            strokeWidth="3"
            x1="210"
            x2="396"
            y1="224"
            y2="224"
          />

          <g
            aria-label="点击拨动 S2 开关 B 路触点"
            onClick={onToggleS2B}
            onKeyDown={(e) => handleSvgKeyDown(e, onToggleS2B)}
            role="button"
            style={{ cursor: "pointer" }}
            tabIndex={0}
          >
            <rect
              fill="var(--surface-soft)"
              height="74"
              rx="8"
              stroke="var(--line-strong)"
              strokeWidth="1.6"
              width="86"
              x="386"
              y="166"
            />
            <text fill="var(--text)" fontSize="11.5" fontWeight="700" textAnchor="middle" x="429" y="254">
              S2-B 路 (点击)
            </text>
            <circle
              cx="396"
              cy="184"
              fill={evaluation.travelerBTopLive ? liveColor : idlePinColor}
              r="4"
            />
            <circle
              cx="396"
              cy="224"
              fill={evaluation.travelerBBotLive ? liveColor : idlePinColor}
              r="4"
            />
            <circle
              cx="458"
              cy="204"
              fill={evaluation.lampBLit && !faultNeutralSwitched ? liveColor : idlePinColor}
              r="4.5"
            />
            <line
              stroke={
                evaluation.lampBLit
                  ? faultNeutralSwitched
                    ? neutralColor
                    : liveColor
                  : idlePinColor
              }
              strokeLinecap="round"
              strokeWidth="4"
              x1="458"
              x2="396"
              y1="204"
              y2={s2BTop ? 184 : 224}
            />
          </g>

          <path
            d="M 458 204 L 552 204 L 552 210"
            fill="none"
            stroke={
              evaluation.lampBLit
                ? faultNeutralSwitched
                  ? neutralColor
                  : liveColor
                : "var(--line-strong)"
            }
            strokeDasharray={evaluation.lampBLit ? undefined : "5 3"}
            strokeWidth="3.2"
          />

          <g>
            <circle
              cx="552"
              cy="228"
              fill={evaluation.lampBLit ? "#fef08a" : "var(--surface-soft)"}
              r="20"
              stroke={lampStroke(
                Boolean(evaluation.lampBLit),
                Boolean(evaluation.lampBHasLivePotential),
              )}
              strokeWidth="2.5"
            />
            <text
              fill={evaluation.lampBLit ? "#111827" : "var(--text)"}
              fontSize="11.5"
              fontWeight="800"
              textAnchor="middle"
              x="552"
              y="232"
            >
              {evaluation.lampBLit ? "B 亮" : "B 灭"}
            </text>
            <text
              fill={
                evaluation.lampBHasLivePotential && !evaluation.lampBLit
                  ? "#ef4444"
                  : "var(--text-soft)"
              }
              fontSize="10.5"
              fontWeight="700"
              textAnchor="middle"
              x="552"
              y="262"
            >
              {evaluation.lampBHasLivePotential && !evaluation.lampBLit
                ? "灯座带 220V！"
                : evaluation.lampBLit
                  ? "照明得电"
                  : "安全断电"}
            </text>
          </g>
        </>
      ) : null}

      {/* N 中性线回线 */}
      {!faultNeutralSwitched ? (
        <path
          d={`M 552 ${isDualGang ? 248 : 140} L 552 ${height - 58} L 96 ${height - 58}`}
          fill="none"
          stroke={neutralColor}
          strokeWidth="3"
        />
      ) : (
        <path
          d={
            isSingleSwitch
              ? "M 210 64 L 516 64 L 516 140 L 552 140"
              : isDualGang
                ? "M 458 86 L 512 86 L 512 140 L 552 140 M 458 204 L 512 204 L 512 248 L 552 248"
                : "M 458 86 L 512 86 L 512 140 L 552 140"
          }
          fill="none"
          stroke={neutralColor}
          strokeWidth="3"
        />
      )}

      {/* PE 黄绿保护线接金属灯具外壳 */}
      <path
        d={`M 96 ${height - 30} L 606 ${height - 30} L 606 118 L 574 118`}
        fill="none"
        stroke="url(#pe-stripe-switch)"
        strokeWidth="4"
      />
      {isDualGang ? (
        <path
          d="M 606 228 L 572 228"
          fill="none"
          stroke="url(#pe-stripe-switch)"
          strokeWidth="4"
        />
      ) : null}
      <text fill="var(--text-muted)" fontSize="10.5" x="210" y={height - 12}>
        金属灯具外壳独立接 PE（黄绿双色），严禁与中性线（N）混接或共用
      </text>
    </svg>
  );
}
