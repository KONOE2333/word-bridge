const DEFAULTS = {
  provider: "mymemory",
  deeplKey: "",
  deeplPlan: "free",
  azureKey: "",
  azureRegion: ""
};

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get(DEFAULTS);
  await chrome.storage.local.set(stored);
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "TRANSLATE") return false;

  translateBoth(message.text)
    .then((translations) => sendResponse({ ok: true, translations }))
    .catch((error) => sendResponse({ ok: false, error: friendlyError(error) }));
  return true;
});

async function translateBoth(text) {
  const settings = await chrome.storage.local.get(DEFAULTS);
  if (settings.provider === "deepl") return translateWithDeepL(text, settings);
  if (settings.provider === "azure") return translateWithAzure(text, settings);
  return translateWithMyMemory(text);
}

async function translateWithMyMemory(text) {
  const request = async (target) => {
    const url = new URL("https://api.mymemory.translated.net/get");
    url.searchParams.set("q", text);
    url.searchParams.set("langpair", `en|${target}`);
    const response = await fetch(url);
    const data = await readJson(response);
    const translated = data?.responseData?.translatedText;
    if (!translated) throw new Error("免费翻译服务暂时没有返回结果");
    return decodeEntities(translated);
  };

  const [zh, ja] = await Promise.all([request("zh-CN"), request("ja")]);
  return { zh, ja, provider: "MyMemory" };
}

async function translateWithDeepL(text, settings) {
  if (!settings.deeplKey) throw new Error("请先在插件设置中填写 DeepL API 密钥");
  const host = settings.deeplPlan === "pro" ? "api.deepl.com" : "api-free.deepl.com";

  const request = async (targetLang) => {
    const response = await fetch(`https://${host}/v2/translate`, {
      method: "POST",
      headers: {
        "Authorization": `DeepL-Auth-Key ${settings.deeplKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ text: [text], source_lang: "EN", target_lang: targetLang })
    });
    const data = await readJson(response);
    const translated = data?.translations?.[0]?.text;
    if (!translated) throw new Error(data?.message || "DeepL 没有返回翻译结果");
    return translated;
  };

  const [zh, ja] = await Promise.all([request("ZH-HANS"), request("JA")]);
  return { zh, ja, provider: "DeepL" };
}

async function translateWithAzure(text, settings) {
  if (!settings.azureKey || !settings.azureRegion) {
    throw new Error("请先在插件设置中填写 Azure 密钥和区域");
  }
  const url = "https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=en&to=zh-Hans&to=ja";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": settings.azureKey,
      "Ocp-Apim-Subscription-Region": settings.azureRegion,
      "Content-Type": "application/json"
    },
    body: JSON.stringify([{ text }])
  });
  const data = await readJson(response);
  const items = data?.[0]?.translations || [];
  const zh = items.find((item) => item.to.toLowerCase().startsWith("zh"))?.text;
  const ja = items.find((item) => item.to.toLowerCase() === "ja")?.text;
  if (!zh || !ja) throw new Error(data?.error?.message || "Azure 没有返回完整翻译结果");
  return { zh, ja, provider: "Azure Translator" };
}

async function readJson(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`翻译服务返回了无法识别的内容（HTTP ${response.status}）`);
  }
  if (!response.ok) {
    throw new Error(data?.message || data?.error?.message || `请求失败（HTTP ${response.status}）`);
  }
  return data;
}

function decodeEntities(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function friendlyError(error) {
  if (error instanceof TypeError) return "网络连接失败，请稍后再试";
  return error?.message || "翻译失败，请稍后再试";
}
