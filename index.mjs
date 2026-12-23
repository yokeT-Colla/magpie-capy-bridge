// magpie-capy-bridge — Capy 本机网关反代插件
//
// 原理：Capy 桌面应用在本机暴露网关 http://127.0.0.1:54190，
// 请求需携带 Origin: capy://app + x-capy-binding-id + Bearer <token>。
// 凭证来自 Capy 应用内「连接终端 / CLI」绑定流程（详见 README）。
//
// 本插件把该网关注册为 magpie provider，并把 AI SDK 的请求原样
// 转发到网关同路径（注入鉴权头）。若网关暴露的是 OpenAI 兼容端点
// （/v1/chat/completions），无需任何转换即可使用。

const PROVIDER = "capy";
const GATEWAY = "http://127.0.0.1:54190";
const ORIGIN = "capy://app";

export const CapyBridgePlugin = async () => {
  function authHeaders(auth) {
    const h = {
      "Origin": ORIGIN,
      "x-capy-binding-id": auth?.bindingId ?? "",
      "authorization": `Bearer ${auth?.bearer ?? ""}`,
    };
    return h;
  }

  async function gatewayFetch(auth, path, init = {}) {
    const res = await fetch(`${GATEWAY}${path}`, {
      ...init,
      headers: { ...authHeaders(auth), ...(init.headers ?? {}) },
    });
    return res;
  }

  return {
    async config(cfg) {
      cfg.provider ??= {};
      cfg.provider[PROVIDER] ??= {
        name: "Capy (本机网关)",
        npm: "@ai-sdk/openai-compatible",
        api: `${GATEWAY}/v1`,
        models: {},
      };
    },

    auth: {
      provider: PROVIDER,
      icon: "generic",
      methods: [
        {
          type: "api",
          label: "填入 Capy 绑定凭证",
          prompts: [
            {
              type: "text",
              key: "bindingId",
              message: "Capy Binding ID（x-capy-binding-id）",
              placeholder: "bnd_…",
            },
            {
              type: "password",
              key: "bearer",
              message: "Capy Bearer Token",
              placeholder: "粘贴绑定流程给出的 token",
            },
          ],
          async authorize(inputs, { signal } = {}) {
            const bindingId = (inputs?.bindingId ?? "").trim();
            const bearer = (inputs?.bearer ?? "").trim();
            if (!bindingId || !bearer) {
              throw new Error("需要填写 Binding ID 和 Bearer Token（在 Capy 应用内完成终端/CLI 绑定后获取，见插件 README）。");
            }
            const res = await gatewayFetch({ bindingId, bearer }, "/healthz", { signal });
            if (res.status === 401) {
              throw new Error("凭证被拒绝（401）：Binding ID 或 Bearer Token 不正确。");
            }
            if (res.status === 403) {
              throw new Error("网关拒绝（403）：Capy 桌面应用可能未运行，或 Origin 校验失败。");
            }
            if (!res.ok && res.status !== 404) {
              throw new Error(`网关异常：HTTP ${res.status}`);
            }
            // 可选：尝试拉模型列表（失败不阻断绑定）
            let models = [];
            try {
              const mres = await gatewayFetch({ bindingId, bearer }, "/v1/models", { signal });
              if (mres.ok) {
                const j = await mres.json();
                models = (j?.data ?? j?.models ?? []).map((m) => m?.id ?? m?.name).filter(Boolean);
              }
            } catch { /* 模型列表拉取失败不阻断 */ }
            const key = JSON.stringify({ bindingId });
            return {
              type: "success",
              key,
              metadata: {
                bindingId,
                models: models.length ? models : ["capy/auto"],
              },
            };
          },
        },
      ],

      async loader(getAuth) {
        const auth = await getAuth();
        return {
          baseURL: `${GATEWAY}/v1`,
          apiKey: auth?.bearer ?? "",
          async fetch(input, init) {
            const url = typeof input === "string" ? input : input?.url ?? "";
            // 把发往 provider api 的请求改写到网关同路径，并注入鉴权头
            let target = url;
            try {
              const u = new URL(url);
              target = `${GATEWAY}${u.pathname}${u.search}`;
            } catch { /* 保持原样 */ }
            const headers = new Headers(init?.headers ?? {});
            for (const [k, v] of Object.entries(authHeaders(auth))) headers.set(k, v);
            return fetch(target, { ...init, headers });
          },
        };
      },
    },
  };
};
