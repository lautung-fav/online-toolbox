"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { parseHomeViewParam, type HomeView } from "@/lib/home-view";

// 首页 ?view= 读取（issue #34 实现提示）：useSearchParams 客户端读取，
// 收拢在独立组件 + Suspense 边界内，避免静态渲染时 CSR 裁剪波及首页
// 正文；服务端不读 searchParams，首页 ISR 不受影响。
export function HomeViewParam({ onView }: { onView: (view: HomeView) => void }) {
  const searchParams = useSearchParams();
  const view = parseHomeViewParam(searchParams.get("view"));

  useEffect(() => {
    onView(view);
  }, [onView, view]);

  return null;
}
