import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import { type inferRouterInputs, type inferRouterOutputs } from "@trpc/server";
import superjson from "superjson";
import { type API } from "types/api";
import { initKyc } from "./kyc";

export { initKyc };
export type { KycDocType, KycFile, KycSubmission } from "./kyc";

export type AlgoraInput = inferRouterInputs<API>;
export type AlgoraOutput = inferRouterOutputs<API>;

export const algora = createTRPCProxyClient<API>({
  transformer: superjson,
  links: [
    httpBatchLink({
      url: "https://console.algora.io/api/trpc",
    }),
  ],
});

const parseStatus = (
  status: string | null,
): "active" | "inactive" | undefined => {
  switch (status) {
    case "active":
      return "active";
    case "inactive":
      return "inactive";
    default:
      return undefined;
  }
};

const parseParams = (el: Element) => {
  const org = el.getAttribute("data-bounty-org");
  const limit = parseInt(el.getAttribute("data-bounty-limit") || "100", 10);
  const status = parseStatus(el.getAttribute("data-bounty-status"));

  if (!org) {
    return;
  }

  return { org, limit, status };
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function init(selector = "[data-bounty-org]") {
  try {
    const container = document.querySelector(selector);
    if (!container) {
      return;
    }

    const params = parseParams(container);
    if (!params) {
      console.error("Algora SDK: Invalid configuration");
      return;
    }

    container.innerHTML = "";

    for (let i = 0; i < params.limit; i++) {
      container.innerHTML += `
      <div class="bounty-skeleton">
        <div class="bounty-content">
          <div class="bounty-reward"></div>
          <div class="bounty-issue"></div>
          <div class="bounty-title"></div>
        </div>
      </div>
    `;
    }

    const { items: bounties } = await algora.bounty.list.query(params);

    container.innerHTML = "";

    bounties.forEach((bounty) => {
      container.innerHTML += `
        <a
          href="${esc(bounty.task.url)}"
          target="_blank"
          rel="noopener noreferrer"
          class="bounty-card"
        >
          <div class="bounty-content">
            <div class="bounty-reward">${esc(bounty.reward_formatted ?? "")}</div>
            <div class="bounty-issue">${esc(bounty.task.repo_name)}#${bounty.task.number}</div>
            <div class="bounty-title">${esc(bounty.task.title)}</div>
          </div>
        </a>
      `;
    });
  } catch (error) {
    console.error("Algora SDK: Failed to fetch bounties", error);
  }
}

// Export for IIFE bundle
if (typeof window !== "undefined") {
  (window as any).Algora = { algora, init, initKyc };

  // Skip auto-init in sandboxed iframes without allow-same-origin
  // (location.origin is "null" in that context)
  if (location.origin === "null") {
    const onMessage = (e: MessageEvent) => {
      // Sandboxed iframes receive messages with origin "null" — accept them.
      // For non-sandboxed callers, restrict to the actual parent origin.
      const isSandboxedParent = e.origin === "null" || e.origin === "";
      const isTrustedParent = isSandboxedParent || e.source === window.parent;
      if (!isTrustedParent) return;

      if (e.data?.type === "algora:init") {
        const selector = typeof e.data.selector === "string" ? e.data.selector : undefined;
        init(selector);
      } else if (e.data?.type === "algora:init-kyc") {
        const selector = typeof e.data.selector === "string" ? e.data.selector : undefined;
        initKyc(selector);
      }
    };
    window.addEventListener("message", onMessage);
    // Signal to the host page that the SDK is ready to receive commands.
    // Use "*" because the iframe has no origin and cannot target a specific one.
    try { window.parent.postMessage({ type: "algora:ready" }, "*"); } catch (_) { /* cross-origin parent blocked */ }
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { init(); initKyc(); });
  } else {
    init();
    initKyc();
  }
}
