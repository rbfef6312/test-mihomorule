/*!
configfull 的 Substore 订阅转换脚本
将 configfull.yaml 规则转换为可被 SUBSTORE MIHOMO 直接引用的脚本格式
无需手动配置 proxy-providers，节点从订阅自动解析

支持的传入参数（参考 convert.js）：
- loadbalance: 启用负载均衡（url-test/load-balance，默认 false）
- landing: 启用落地节点（家宽/星链/落地分组，默认 false）
- quic: 允许 QUIC 流量 UDP 443（默认 false，false 时屏蔽以改善稳定性）
- ipv6: 启用 IPv6 支持（默认 false）
- threshold: 国家节点数量小于该值时不显示分组 (默认 0)
*/

const NODE_SUFFIX = "节点";

function parseBool(value) {
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
        return value.toLowerCase() === "true" || value === "1";
    }
    return false;
}

function parseNumber(value, defaultValue = 0) {
    if (value === null || typeof value === "undefined") {
        return defaultValue;
    }
    const num = parseInt(value, 10);
    return isNaN(num) ? defaultValue : num;
}

function buildFeatureFlags(args) {
    const spec = {
        loadbalance: "loadBalance",
        landing: "landing",
        quic: "quicEnabled",
        ipv6: "ipv6Enabled",
    };
    const flags = Object.entries(spec).reduce((acc, [k, v]) => {
        acc[v] = parseBool(args[k]) || false;
        return acc;
    }, {});
    flags.countryThreshold = parseNumber(args.threshold, 0);
    return flags;
}

const rawArgs = typeof $arguments !== "undefined" ? $arguments : {};
const { loadBalance, landing, quicEnabled, ipv6Enabled, countryThreshold } = buildFeatureFlags(rawArgs);

// 与 configfull.yaml 一致的区域匹配规则，weight 越小排序越靠前
const regionsMeta = {
    香港: {
        weight: 10,
        filter: "(?=.*(?i)(港|hk|hongkong|Hong Kong|香港|🇭🇰))",
        "exclude-filter": "(?=.*(?i)(The_HK_automation|wcloud|0倍|0\\.1倍|0\\.01倍|0\\.3X|0\\.2x|0\\.5x|3X|2x|1\\.5x|traffic|plus))",
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/Hongkong.png",
    },
    新加坡: {
        weight: 30,
        filter: "(?=.*(?i)(新|🇸🇬|SG|Singapore|新加坡))",
        "exclude-filter": "(?=.*(?i)(The_SG_automation|wcloud|0倍|0\\.1倍|0\\.01倍|0\\.3X|0\\.2x|0\\.5x|3X|2x|1\\.5x|traffic|plus|新西兰))",
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/Singapore.png",
    },
    日本: {
        weight: 40,
        filter: "(?=.*(?i)(日本|🇯🇵|JP|Japan))",
        "exclude-filter": "(?=.*(?i)(The_JP_automation|wcloud|0倍|0\\.1倍|0\\.01倍|0\\.3X|0\\.2x|0\\.5x|3X|2x|1\\.5x|traffic|plus))",
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/Japan.png",
    },
    台湾: {
        weight: 20,
        filter: "(?=.*(?i)(台|🇹🇼|TW|Taiwan|台湾))",
        "exclude-filter": "(?=.*(?i)(The_TW_automation|wcloud|0倍|0\\.1倍|0\\.01倍|0\\.3X|0\\.2x|0\\.5x|3X|2x|1\\.5x|traffic|plus))",
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/Taiwan_China.png",
    },
    美国: {
        weight: 50,
        filter: "(?=.*(?i)(美|🇺🇲|🇺🇸|US|America|United States|UnitedState|Los Angeles|Chicago|Ashburn|Seattle|Kansas))",
        "exclude-filter": "(?=.*(?i)(The_US_automation|wcloud|0倍|0\\.1倍|0\\.01倍|0\\.3X|0\\.2x|0\\.5x|3X|2x|1\\.5x|russia|austria|plus|traffic|Australia|rus|aus))",
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/America.png",
    },
    欧洲: {
        weight: 60,
        filter: "(?=.*(?i)(🇦🇱|🇦🇩|🇦🇹|🇧🇾|🇧🇪|🇧🇦|🇧🇬|🇭🇷|🇨🇾|🇨🇿|🇩🇰|🇪🇪|🇫🇮|🇫🇷|🇩🇪|🇬🇷|🇭🇺|🇮🇸|🇮🇪|🇮🇹|UK|英国|德国|法国|London|Paris|Berlin))",
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/European.png",
    },
};

const LANDING_FILTER = "(?=.*(?i)(自建|CF|The_house|private|home|家宽|hgc|HKT|HKBN|icable|Hinet|att))";
const LANDING_EXCLUDE = "(?=.*(?i)(Seattle))";
// 落地节点（家宽/星链/落地）与 convert.js 一致
const LANDING_PATTERN = "(?i)家宽|家庭|家庭宽带|商宽|商业宽带|星链|Starlink|落地";
const DIRECT_EXCLUDE = "(?i)(🟢 直连)";

const ruleAnchor = {
    ip: { type: "http", interval: 86400, behavior: "ipcidr", format: "mrs" },
    domain: { type: "http", interval: 86400, behavior: "domain", format: "mrs" },
    class: { type: "http", interval: 86400, behavior: "classical", format: "text" },
};

const ruleProviders = {
    banAd_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/banAd_mini.mrs" },
    private_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/private.mrs" },
    bank_cn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/category-bank-cn.mrs" },
    xiaomi_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/xiaomi.mrs" },
    biliintl_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/bilibili%40!cn.mrs" },
    bilibili_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/bilibili.mrs" },
    bahamut_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/bahamut.mrs" },
    spotify_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/spotify.mrs" },
    steam_cn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/steam%40cn.mrs" },
    steamcdn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/Steam-domain.mrs" },
    steam_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/steam.mrs" },
    "ai!cn_domain": { ...ruleAnchor.domain, url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/category-ai-!cn.mrs" },
    openai_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/openai.mrs" },
    youtube_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/youtube.mrs" },
    google_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/google.mrs" },
    github_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/github.mrs" },
    telegram_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/telegram.mrs" },
    netflix_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/netflix.mrs" },
    paypal_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/paypal.mrs" },
    onedrive_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/onedrive.mrs" },
    microsoft_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/microsoft.mrs" },
    apple_firmware_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/applefirmware.mrs" },
    apple_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/apple.mrs" },
    speedtest_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/ookla-speedtest.mrs" },
    tiktok_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/tiktok.mrs" },
    gfw_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/gfw.mrs" },
    "geolocation-!cn": { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/geolocation-!cn.mrs" },
    cn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/cn.mrs" },
    media_cn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/category-media-cn.mrs" },
    "media!cn_domain": { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/category-social-media-!cn.mrs" },
    Cloudflare_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/cloudflare.mrs" },
    gitbook_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/gitbook.mrs" },
    disney_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/disney.mrs" },
    hbo_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/hbo.mrs" },
    primevideo_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/primevideo.mrs" },
    NetEaseMusic_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/NetEaseMusic-domain.mrs" },
    Amazon_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/amazon.mrs" },
    Shopee_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/shopee.mrs" },
    ebay_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/ebay.mrs" },
    appleTV_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/appletv.mrs" },
    Epic_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/epicgames.mrs" },
    EA_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/ea.mrs" },
    Blizzard_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/blizzard.mrs" },
    UBI_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/ubi.mrs" },
    Sony_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/sony.mrs" },
    Nintendo_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/nintendo.mrs" },
    facebook_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/facebook.mrs" },
    whatsapp_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/whatsapp.mrs" },
    instagram_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/instagram.mrs" },
    threads_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/threads.mrs" },
    meta_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/meta.mrs" },
    Wise_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/wise.mrs" },
    ifast_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/ifast.mrs" },
    line_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/line.mrs" },
    talkatone_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/Talkatone-domain.mrs" },
    Shopify_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/shopify.mrs" },
    signal_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/signal.mrs" },
    wechat_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/WeChat.mrs" },
    proxy_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/proxy.mrs" },
    direct_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/direct.mrs" },
    apple_cn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/apple%40cn.mrs" },
    alibaba_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/alibaba.mrs" },
    "tencent!cn_domain": { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/tencent%40!cn.mrs" },
    tencent_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/tencent.mrs" },
    ai_cn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/category-ai-cn.mrs" },
    discord_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/discord.mrs" },
    fcm_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/googlefcm.mrs" },
    emby_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/emby.mrs" },
    pt_cn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/category-pt.mrs" },
    "public-tracker_domain": { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/category-public-tracker.mrs" },
    "115_domain": { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/115.mrs" },
    aliyun_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/aliyun.mrs" },
    twitch_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/twitch.mrs" },
    porn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/category-porn.mrs" },
    iptv_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/iptv.mrs" },
    googlevpn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/googleVPN.mrs" },
    ai_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/ai.mrs" },
    TVB_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/tvb.mrs" },
    game_cn_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geosite/category-games%40cn.mrs" },
    fakeip_filter_domain: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/Domain/fakeip-filter.mrs" },
    bilibili_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo-lite/geoip/bilibili.mrs" },
    cn_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geoip/cn.mrs" },
    google_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geoip/google.mrs" },
    telegram_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geoip/telegram.mrs" },
    netflix_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geoip/netflix.mrs" },
    Amazon_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/IP/amazon-ip.mrs" },
    facebook_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geoip/facebook.mrs" },
    twitter_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geoip/twitter.mrs" },
    private_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/refs/heads/meta/geo/geoip/private.mrs" },
    talkatone_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/IP/Talkatone-ip.mrs" },
    steamcdn_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/IP/steamCDN-ip.mrs" },
    NetEaseMusic_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/IP/NetEaseMusic-ip.mrs" },
    emby_ip: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/IP/emby-ip.mrs" },
    google_asn_cn: { ...ruleAnchor.domain, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/IP/AS24424.mrs" },
    discord_asn: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/IP/AS49544.mrs" },
    wechat_asn: { ...ruleAnchor.ip, url: "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/rules/IP/AS132203.mrs" }
  };

// 低倍率节点匹配（与 convert.js 一致）
const LOW_COST_FILTER = "(?i)0\\.[0-5]|低倍率|省流|大流量|实验性";

function hasLowCostNodes(config) {
    const re = /0\.[0-5]|低倍率|省流|大流量|实验性/i;
    return (config.proxies || []).some((p) => re.test(p.name || ""));
}

// 地区列表（按 weight 排序，用于 fallback 和各策略组）
const REGION_ORDER = ["香港", "台湾", "新加坡", "日本", "美国", "欧洲"];

const baseRules = [
    "RULE-SET,banAd_domain,隐私拦截",
    "RULE-SET,wechat_domain,全球直连",
    "RULE-SET,wechat_asn,全球直连,no-resolve",
    "RULE-SET,speedtest_domain,Speedtest",
    "RULE-SET,Cloudflare_domain,节点选择",
    "RULE-SET,Wise_domain,Wise",
    "RULE-SET,paypal_domain,PayPal",
    "RULE-SET,proxy_domain,节点选择",
    "RULE-SET,biliintl_domain,哔哩东南亚",
    "RULE-SET,bilibili_domain,哔哩哔哩",
    "RULE-SET,bilibili_ip,哔哩哔哩,no-resolve",
    "RULE-SET,bahamut_domain,巴哈姆特",
    "RULE-SET,bank_cn_domain,全球直连",
    "RULE-SET,ai_cn_domain,全球直连",
    "RULE-SET,direct_domain,全球直连",
    "RULE-SET,alibaba_domain,全球直连",
    "RULE-SET,115_domain,全球直连",
    "RULE-SET,aliyun_domain,全球直连",
    "RULE-SET,github_domain,GitHub",
    "RULE-SET,gitbook_domain,GitHub",
    "RULE-SET,googlevpn_domain,GoogleVPN",
    "RULE-SET,youtube_domain,YouTube",
    "RULE-SET,fcm_domain,FCM",
    "RULE-SET,google_domain,Google",
    "RULE-SET,google_asn_cn,Google,no-resolve",
    "RULE-SET,google_ip,Google,no-resolve",
    "RULE-SET,onedrive_domain,OneDrive",
    "RULE-SET,microsoft_domain,Microsoft",
    "RULE-SET,ai!cn_domain,AI",
    "RULE-SET,ai_domain,AI",
    "RULE-SET,openai_domain,AI",
    "RULE-SET,telegram_domain,Telegram",
    "RULE-SET,telegram_ip,Telegram,no-resolve",
    "RULE-SET,line_domain,LINE",
    "RULE-SET,talkatone_domain,Talkatone",
    "RULE-SET,talkatone_ip,Talkatone,no-resolve",
    "RULE-SET,discord_domain,Discord",
    "RULE-SET,discord_asn,Discord,no-resolve",
    "RULE-SET,signal_domain,Signal",
    "RULE-SET,tencent!cn_domain,节点选择",
    "RULE-SET,tencent_domain,全球直连",
    "RULE-SET,iptv_domain,全球直连",
    "RULE-SET,private_domain,全球直连",
    "DOMAIN-KEYWORD,hk.tv.global.mi.com,节点选择",
    "RULE-SET,xiaomi_domain,全球直连",
    "RULE-SET,steam_cn_domain,全球直连",
    "RULE-SET,steamcdn_domain,全球直连",
    "RULE-SET,steamcdn_ip,全球直连,no-resolve",
    "RULE-SET,NetEaseMusic_domain,全球直连",
    "RULE-SET,NetEaseMusic_ip,全球直连,no-resolve",
    "RULE-SET,pt_cn_domain,全球直连",
    "RULE-SET,public-tracker_domain,全球直连",
    "RULE-SET,media_cn_domain,国内媒体",
    "RULE-SET,appleTV_domain,AppleTV",
    "RULE-SET,apple_cn_domain,全球直连",
    "RULE-SET,apple_firmware_domain,Apple",
    "RULE-SET,apple_domain,Apple",
    "RULE-SET,tiktok_domain,TikTok",
    "RULE-SET,netflix_domain,NETFLIX",
    "RULE-SET,netflix_ip,NETFLIX,no-resolve",
    "RULE-SET,disney_domain,DisneyPlus",
    "RULE-SET,hbo_domain,HBO",
    "RULE-SET,primevideo_domain,Primevideo",
    "RULE-SET,emby_domain,Emby",
    "RULE-SET,emby_ip,Emby,no-resolve",
    "RULE-SET,spotify_domain,Spotify",
    "RULE-SET,facebook_domain,Meta",
    "RULE-SET,whatsapp_domain,Meta",
    "RULE-SET,instagram_domain,Meta",
    "RULE-SET,threads_domain,Meta",
    "RULE-SET,meta_domain,Meta",
    "RULE-SET,facebook_ip,Meta,no-resolve",
    "DOMAIN-SUFFIX,mytvsuper.com,Global-TV",
    "DOMAIN-SUFFIX,mytv.com.hk,Global-TV",
    "RULE-SET,twitch_domain,Global-TV",
    "RULE-SET,porn_domain,Global-TV",
    "RULE-SET,TVB_domain,Global-TV",
    "RULE-SET,media!cn_domain,Global-Medial",
    "RULE-SET,twitter_ip,节点选择,no-resolve",
    "RULE-SET,steam_domain,STEAM",
    "RULE-SET,Epic_domain,游戏平台",
    "RULE-SET,EA_domain,游戏平台",
    "RULE-SET,Blizzard_domain,游戏平台",
    "RULE-SET,UBI_domain,游戏平台",
    "RULE-SET,Sony_domain,游戏平台",
    "RULE-SET,Nintendo_domain,游戏平台",
    "RULE-SET,ifast_domain,全球直连",
    "RULE-SET,Amazon_domain,国外电商",
    "RULE-SET,Amazon_ip,国外电商,no-resolve",
    "RULE-SET,Shopee_domain,国外电商",
    "RULE-SET,Shopify_domain,国外电商",
    "RULE-SET,ebay_domain,国外电商",
    "RULE-SET,gfw_domain,节点选择",
    "RULE-SET,geolocation-!cn,节点选择",
    "RULE-SET,cn_domain,全球直连",
    "RULE-SET,private_ip,全球直连,no-resolve",
    "RULE-SET,cn_ip,全球直连,no-resolve",
    "DST-PORT,22,SSH(22端口)",
    "MATCH,Final"
  ];

function buildRules(quicEnabled) {
    const list = [...baseRules];
    if (!quicEnabled) {
        list.unshift("AND,((DST-PORT,443),(NETWORK,UDP)),REJECT");
    }
    return list;
}

// 简化的区域匹配模式，用于统计节点数量
const countPatterns = {
    香港: /港|hk|hongkong|hong\s*kong|香港|🇭🇰/i,
    新加坡: /新(?![西])|singapore|sg|🇸🇬/i,
    日本: /日本|jp|japan|🇯🇵/i,
    台湾: /台|taiwan|tw|台湾|🇹🇼/i,
    美国: /美|us|america|united\s*states|los\s*angeles|chicago|ashburn|seattle|kansas|🇺🇸|🇺🇲/i,
    欧洲: /uk|英国|德国|法国|de|fr|gb|germany|france|london|paris|berlin|🇩🇪|🇫🇷|🇬🇧/i,
};

function countNodesByRegion(config) {
    const proxies = config.proxies || [];
    const counts = { 香港: 0, 新加坡: 0, 日本: 0, 台湾: 0, 美国: 0, 欧洲: 0 };
    const excludeRe = /0\.?[0-5]倍|低倍|traffic|plus|wcloud|the_(hk|sg|jp|tw|us)_|新西兰|australia|russia|austria|rus|aus/i;
    for (const p of proxies) {
        const n = p.name || "";
        if (/🟢\s*直连|^直连/i.test(n)) continue;
        for (const [region, re] of Object.entries(countPatterns)) {
            if (re.test(n) && !excludeRe.test(n)) {
                counts[region]++;
                break;
            }
        }
    }
    return counts;
}

function buildProxyGroups(config) {
    const counts = countNodesByRegion(config);
    const regions = REGION_ORDER.filter((r) => (counts[r] || 0) >= countryThreshold);

    // 按 weight 排序（REGION_ORDER 已按 weight 排好）
    const regionNames = regions.map((r) => r + NODE_SUFFIX);

    const baseList = [
        ...regionNames,
        "全部节点",
        "低倍率节点",
        ...(landing ? ["落地节点"] : []),
        "自建/家宽节点",
        "手动选择",
        "全球直连",
    ];
    const proxyFirst = ["节点选择", ...baseList];
    const directFirst = ["全球直连", "节点选择", ...baseList.filter((x) => x !== "全球直连")];
    const includeAll = ["节点选择", ...baseList];

    const groupType = loadBalance ? "load-balance" : "url-test";
    const urlTestBase = {
        "include-all": true,
        tolerance: 20,
        interval: 300,
        "max-failed-times": 1,
        hidden: true,
    };
    const loadBalanceBase = {
        "include-all": true,
        strategy: "consistent-hashing",
        hidden: true,
    };

    const groups = [];

    // 节点选择（与 convert.js 类似：故障转移优先）
    const nodeSelectProxies = [
        "故障转移",
        ...(landing ? ["落地节点"] : []),
        ...regionNames,
        "低倍率节点",
        "全部节点",
        "自建/家宽节点",
        "手动选择",
        "全球直连",
    ];
    groups.push({
        name: "节点选择",
        type: "select",
        proxies: nodeSelectProxies,
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/select.png",
    });

    // 手动选择（与 convert.js 一致）
    groups.push({
        name: "手动选择",
        type: "select",
        "include-all": true,
        icon: "https://gcore.jsdelivr.net/gh/shindgewongxj/WHATSINStash@master/icon/select.png",
    });

    // 前置代理（landing 时：选落地前的代理，避免循环）
    if (landing) {
        const frontProxies = [...regionNames, "低倍率节点", "全部节点", "自建/家宽节点", "手动选择", "全球直连"];
        groups.push({
            name: "前置代理",
            type: "select",
            proxies: frontProxies,
            icon: "https://gcore.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/Area.png",
        });
    }

    // 落地节点（landing 时：家宽/星链/落地）
    if (landing) {
        groups.push({
            name: "落地节点",
            type: "select",
            "include-all": true,
            filter: LANDING_PATTERN,
            icon: "https://gcore.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/Airport.png",
        });
    }

    // 服务策略组（含 Telegram 独立组）
    const svcGroups = [
        { name: "YouTube", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/youtube.png" },
        { name: "FCM", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/fcm.png" },
        { name: "GoogleVPN", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/googlevpn.png" },
        { name: "Google", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/google.png" },
        { name: "Meta", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/meta.png" },
        { name: "AI", proxies: includeAll, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/ai.png", includeAll: true, excludeFilter: DIRECT_EXCLUDE },
        { name: "GitHub", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/github.png" },
        { name: "OneDrive", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/onedrive.png" },
        { name: "Microsoft", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/microsoft.png" },
        { name: "Telegram", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/telegram.png" },
        { name: "Discord", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/discord.png" },
        { name: "Talkatone", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/talkatone.png" },
        { name: "LINE", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/line.png" },
        { name: "Signal", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/signal.png" },
        { name: "TikTok", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/tiktok.png" },
        { name: "NETFLIX", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/netflix.png" },
        { name: "DisneyPlus", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/disney.png" },
        { name: "HBO", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/hbo.png" },
        { name: "Primevideo", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/primevideo.png" },
        { name: "AppleTV", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/appletv.png" },
        { name: "Apple", type: "select", proxies: directFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/apple.png" },
        { name: "Emby", proxies: includeAll, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/emby.png", includeAll: true },
        { name: "哔哩哔哩", proxies: directFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/bilibili.png" },
        { name: "哔哩东南亚", proxies: ["节点选择", "新加坡节点", "全部节点", "自建/家宽节点", "全球直连"], icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/bilibilit.png" },
        { name: "巴哈姆特", proxies: regions.includes("台湾") ? ["台湾节点"] : includeAll, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/bahamut.png" },
        { name: "Spotify", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/spotify.png" },
        { name: "国内媒体", proxies: directFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/Chinese_media.png" },
        { name: "Global-TV", proxies: includeAll, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/global_tv.png", includeAll: true },
        { name: "Global-Medial", proxies: includeAll, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/global_media.png", includeAll: true },
        { name: "游戏平台", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/game.png" },
        { name: "Speedtest", proxies: includeAll, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/speedtest.png", includeAll: true },
        { name: "PayPal", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/paypal.png" },
        { name: "Wise", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/wise.png" },
        { name: "国外电商", proxies: proxyFirst, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/shopping.png" },
        { name: "STEAM", proxies: includeAll, icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/steam.png", includeAll: true },
        { name: "SSH(22端口)", proxies: proxyFirst, icon: "https://gcore.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/Server.png" },
    ];

    for (const g of svcGroups) {
        const o = {
            name: g.name,
            type: g.type || "select",
            proxies: g.proxies,
            icon: g.icon,
        };
        if (g.includeAll) {
            o["include-all"] = true;
            if (g.excludeFilter) o["exclude-filter"] = g.excludeFilter;
        }
        groups.push(o);
    }

    // 全球直连、隐私拦截、Final
    groups.push({
        name: "全球直连",
        type: "select",
        proxies: ["🟢 直连", "🔗 代理", "全部节点"],
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/direct.png",
    });
    groups.push({
        name: "隐私拦截",
        type: "select",
        proxies: ["🚫 拒绝", "⚪ 丢弃", "🟢 直连", "🔗 代理"],
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/block.png",
    });
    groups.push({
        name: "Final",
        type: "select",
        proxies: includeAll,
        "include-all": true,
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/final.png",
    });

    // 自建/家宽节点
    groups.push({
        name: "自建/家宽节点",
        type: "select",
        "include-all": true,
        filter: LANDING_FILTER,
        "exclude-filter": LANDING_EXCLUDE,
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/private_node.png",
    });

    // 区域节点（含 选择 → 自动/均衡），欧洲仅一级分组
    const hasAutoBalance = (r) => r !== "欧洲";
    for (const region of regions) {
        const meta = regionsMeta[region];
        const autoName = region + "自动";
        const balName = region + "均衡";

        if (!hasAutoBalance(region)) {
            groups.push({
                name: region + NODE_SUFFIX,
                type: "select",
                "include-all": true,
                filter: meta.filter,
                icon: meta.icon,
            });
            continue;
        }

        const autoCfg = {
            name: autoName,
            type: groupType,
            "include-all": true,
            filter: meta.filter,
            "exclude-filter": meta["exclude-filter"] || "",
            icon: region === "香港" ? "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/icon/hk_automatic_selection.png"
                : region === "新加坡" ? "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/icon/sg_automatic_selection.png"
                : region === "日本" ? "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/icon/jp_automatic_selection.png"
                : region === "台湾" ? "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/icon/tw_automatic_selection.png"
                : region === "美国" ? "https://raw.githubusercontent.com/Lanlan13-14/Rules/refs/heads/main/icon/usa_automatic_selection.png"
                : meta.icon,
        };
        if (!loadBalance) Object.assign(autoCfg, urlTestBase);
        else Object.assign(autoCfg, loadBalanceBase);
        groups.push(autoCfg);

        if (loadBalance) {
            groups.push({
                name: balName,
                type: "load-balance",
                "include-all": true,
                strategy: "consistent-hashing",
                hidden: true,
                filter: meta.filter,
                "exclude-filter": meta["exclude-filter"] || "",
                icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/load-balance.png",
            });
        }

        groups.push({
            name: region + NODE_SUFFIX,
            type: "select",
            proxies: loadBalance ? [autoName, balName] : [autoName],
            "include-all": true,
            filter: meta.filter,
            "exclude-filter": meta["exclude-filter"] || "",
            icon: meta.icon,
        });
    }

    // 全部节点
    groups.push({
        name: "全部节点",
        type: "select",
        "include-all": true,
        tolerance: 20,
        interval: 300,
        "exclude-filter": DIRECT_EXCLUDE,
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/all.png",
    });

    // 低倍率节点（始终创建，用 filter 动态匹配 0.x 倍 / 低倍率 / 省流 / 大流量 / 实验性）
    groups.push({
        name: "低倍率节点",
        type: "url-test",
        "include-all": true,
        filter: LOW_COST_FILTER,
        url: "https://cp.cloudflare.com/generate_204",
        tolerance: 20,
        interval: 60,
        lazy: false,
        icon: "https://gcore.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/Lab.png",
    });

    // 隐藏功能组
    groups.push({ name: "🔗 代理", type: "select", hidden: true, proxies: ["故障转移"] });
    groups.push({ name: "🚫 拒绝", type: "select", hidden: true, proxies: ["REJECT"] });
    groups.push({ name: "⚪ 丢弃", type: "select", hidden: true, proxies: ["REJECT-DROP"] });

    // 故障转移：地区节点组 fallback（与 convert.js 一致）
    const fallbackProxies = [
        ...(landing ? ["落地节点"] : []),
        ...regionNames,
        "低倍率节点",
        "自建/家宽节点",
        "手动选择",
        "DIRECT",
    ];
    groups.push({
        name: "故障转移",
        type: "fallback",
        proxies: fallbackProxies,
        url: "https://cp.cloudflare.com/generate_204",
        interval: 180,
        tolerance: 20,
        lazy: false,
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/fallback.png",
    });

    // GLOBAL（需在最后，包含所有组）
    const allNames = groups.map((g) => g.name);
    groups.push({
        name: "GLOBAL",
        type: "select",
        "include-all": true,
        proxies: allNames,
        "exclude-filter": DIRECT_EXCLUDE,
        icon: "https://pub-8feead0908f649a8b94397f152fb9cba.r2.dev/global.png",
    });

    return groups;
}

function ensureDirectProxy(config) {
    const has = (config.proxies || []).some((p) => (p.name || "").includes("🟢 直连"));
    if (!has) {
        config.proxies = config.proxies || [];
        config.proxies.unshift({
            name: "🟢 直连",
            type: "direct",
            udp: true,
        });
    }
    return config;
}

function main(config) {
    const result = { ...config };
    result.proxies = result.proxies || [];
    ensureDirectProxy(result);

    result["proxy-groups"] = buildProxyGroups(result);
    result["rule-providers"] = ruleProviders;
    result.rules = buildRules(quicEnabled);

    result.sniffer = {
        enable: true,
        sniff: {
            HTTP: { ports: [80, "8080-8880"], "override-destination": true },
            TLS: { ports: [443, 8443] },
            QUIC: { ports: [443, 8443] },
        },
        "force-domain": ["*.v2ex.com"],
        "skip-domain": [
            "Mijia Cloud",
            "dlg.io.mi.com",
            "*.push.apple.com",
            "*.apple.com",
            "*.wechat.com",
            "*.qpic.cn",
            "*.qq.com",
            "*.wechatapp.com",
            "*.vivox.com",
            "*.oray.com",
            "*.sunlogin.net",
        ],
    };

    result["geodata-mode"] = false;
    result.ipv6 = ipv6Enabled;
    result["geox-url"] = {
        geosite: "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geosite.dat",
        mmdb: "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip-lite.metadb",
        geoip: "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip-lite.dat",
        asn: "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/GeoLite2-ASN.mmdb",
    };

    return result;
}
