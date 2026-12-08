const grades = ['较差', '中等', '良好', '优秀', '极好'];
const typeLabels = { personal:'개인 매물', individualBusiness:'개인 운영', business:'사업자', elite:'추천 상점' };
const badgePatterns = {
  personal: /个人闲置/u, inspection: /支持验货宝|已开通验货宝|验货宝服务/u,
  account: /验号担保/u, shipping: /(?<!不)包邮/u, elite: /超赞鱼小铺/u, selected: /闲鱼严选|严选商品/u, resale: /闲鱼转卖|一键转卖/u,
};
const badgeLabels = { personal:'개인 매물', inspection:'검수 서비스', account:'계정 검증·보증', shipping:'무료 배송', elite:'추천 상점', selected:'엄선 상품', resale:'재판매' };
const reviewCounts = {
  minReviews: ['reviews', '후기 수'], minActive: ['active', '판매 중 상품 수'],
  minProducts: ['total', '전체 상품 수'], minSold: ['sold', '판매 완료 상품 수'],
  minFollowers: ['followers', '팔로워 수'], minRelated: ['related', '관련 매물 수'],
};

function articleSnippets(row) {
  return [row?.description, ...(Array.isArray(row?.extra_snippets) ? row.extra_snippets.slice(0, 5) : [])]
    .map(clean).filter(Boolean);
}

function profileLink(value) {
  const web = goofishURL(value);
  let id;
  if (web?.pathname === '/personal') {
    id = web.searchParams.get('userId') || web.searchParams.get('user_id');
  } else if (typeof value === 'string') {
    const app = value.match(/^fleamarket:\/\/personalPage\/?\?([^#]*)$/iu);
    if (app) {
      const params = new URLSearchParams(app[1]);
      id = params.get('userid') || params.get('userId');
    }
  }
  return /^\d{3,30}$/u.test(id ?? '') ? 'https://www.goofish.com/personal?userId=' + id : null;
}

function sellerDisplayName(value) {
  const name = clean(value)
    .replace(/\s*(?:[-_|｜–—]\s*)?(?:闲鱼|閒魚)$/u, '')
    .replace(/\s*(?:的)?(?:个人主页|個人主頁)$/u, '').trim();
  if (!name || /https?:\/\/|www\.|goofish\.com|taobao\.com|^\/?personal\?/iu.test(name)) return null;
  if (/^(?:闲鱼|閒魚|Goofish|Xianyu|闲鱼.*[!！-]|个人主页|个人中心|用户主页|登录|请登录|信用及评价|卖家主页)$/iu.test(name)) return null;
  return name.slice(0, 150);
}

function profileMetrics(text) {
  const suffix = (label) => numberFrom(text.match(new RegExp('(?:' + label + ')' + '\\s*[:：]?\\s*[(（]?\\s*([\\d,]+)(?![\\d,.万萬千])', 'u'))?.[1]);
  const prefix = (label) => numberFrom(text.match(new RegExp('(?:^|[\\s|])([\\d,]+)\\s*' + label, 'u'))?.[1]);
  const gradeText = text.match(/卖家(?:信用|信誉)(?:等级)?\s*[:：]?\s*(极好|优秀|良好|中等|较差)/u)?.[1];
  return {
    reviews: suffix('信用及评价|(?<![好差中])评价[数數]?') ?? prefix('条评价|条评论'),
    active: suffix('在售'),
    total: suffix('全部|宝贝(?!详情)'),
    sold: suffix('已售出'),
    followers: prefix('粉丝') ?? suffix('粉丝'),
    grade: gradeText ? grades.indexOf(gradeText) + 1 : null,
    gradeText: gradeText ?? null,
    types: Object.entries({ personal:/个人闲置/u, individualBusiness:/个人经营/u, business:/企业经营/u, elite:/超赞鱼小铺/u })
      .filter(([, pattern]) => pattern.test(text)).map(([name]) => name),
    region: regionFrom(text),
  };
}

function numberFrom(value) {
  if (!value) return null;
  const result = Number(value.replaceAll(',', ''));
  return Number.isSafeInteger(result) && result >= 0 ? result : null;
}

function regionFrom(text) {
  return text.match(/(?:发货地|所在地|卖家地区|区域|地区)\s*[:：]?\s*([\p{Script=Han}]{1,10}?(?:省|市|自治区|特别行政区))/u)?.[1]
    ?? text.match(/(?:^|\s)(北京|上海|天津|重庆|河北|山西|辽宁|吉林|黑龙江|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|海南|四川|贵州|云南|陕西|甘肃|青海|内蒙古|广西|西藏|宁夏|新疆|香港|澳门)(省|市|自治区|特别行政区)?(?=$|\s)/u)?.[0].trim() ?? null;
}

const regionAliases = { 베이징:'北京', 상하이:'上海', 광둥:'广东', 선전:'深圳', 저장:'浙江',
  산둥:'山东', 푸젠:'福建', 쓰촨:'四川', 장쑤:'江苏', 홍콩:'香港', 마카오:'澳门' };

function localizedRegion(value) {
  return Object.hasOwn(regionAliases, value) ? regionAliases[value] : value;
}

function regionMatches(region, expected) {
  return region.includes(localizedRegion(expected));
}

function mergeProfile(base, extra) {
  const result = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    if (key === 'types') result[key] = [...new Set([...(base[key] ?? []), ...value])];
    else if (result[key] == null && value != null) result[key] = value;
  }
  return result;
}

function profileFromResult(row) {
  const url = profileLink(row?.url);
  if (!url) return null;
  const text = articleSnippets(row).join(' ').slice(0, 1200);
  const explicitName = text.match(/(?:卖家昵称|卖家暱稱|用户昵称)\s*[:：]\s*([^，。；|]{1,60})(?=[，。；|]|$)/u)?.[1];
  return { url, name: sellerDisplayName(explicitName) ?? sellerDisplayName(row?.title), ...profileMetrics(text) };
}

async function getPublicPage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const response = await fetch(url, { redirect: 'manual', signal: controller.signal });
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html') || !response.body) return '';
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = '';
    let total = 0;
    while (total < 1_500_000) {
      const {value, done} = await reader.read();
      if (done) return html + decoder.decode();
      total += value.byteLength;
      html += decoder.decode(value, {stream:true});
    }
    void reader.cancel().catch(() => {});
  } catch { /* Some public pages do not return usable data outside the site. */ }
  finally { clearTimeout(timer); }
  return '';
}

function profileFromItemHTML(html) {
  const anchors = html.matchAll(/<a\b[^>]*?href\s*=\s*["']([^"']+)["']/giu);
  const urls = new Set();
  for (const match of anchors) {
    try {
      const url = profileLink(new URL(match[1].replaceAll('&amp;', '&'), 'https://www.goofish.com').href);
      if (url) urls.add(url);
    } catch { /* Ignore invalid links. */ }
  }
  return urls.size === 1 ? [...urls][0] : null;
}

function verifiedProfileIdentity(html, profileUrl) {
  function photoURL(value) {
    const candidate = Array.isArray(value) ? value[0] : value;
    const address = typeof candidate === 'string' ? candidate : candidate?.url ?? candidate?.contentUrl;
    try {
      const url = new URL(address);
      if (url.protocol === 'https:' && !url.username && !url.password && !url.port && url.hostname.endsWith('.alicdn.com')) return url.href;
    } catch { /* Ignore non-URL image metadata. */ }
    return null;
  }
  for (const [, content] of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/giu)) {
    let data;
    try { data = JSON.parse(content); } catch { continue; }
    const nodes = Array.isArray(data) ? data : Array.isArray(data?.['@graph']) ? data['@graph'] : [data];
    for (const node of nodes) {
      const profilePage = [node?.['@type']].flat().includes('ProfilePage') && profileLink(node.url) === profileUrl;
      const person = profilePage ? node.mainEntity : node;
      if (![person?.['@type']].flat().includes('Person')) continue;
      if (!profilePage && profileLink(person.url ?? person['@id']) !== profileUrl) continue;
      const avatar = photoURL(person.image);
      const name = sellerDisplayName(person.name ?? person.alternateName);
      if (avatar || name) return { avatar, name };
    }
  }
  return {};
}

function metricsFromPage(html, profileUrl) {
  const title = sellerDisplayName(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/iu)?.[1]);
  const text = clean(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/giu, ' '));
  // Keep profile statistics and stop before listing descriptions.
  const boundary = text.match(/已售出\s*[:：]?\s*[\d,]+/u);
  const header = boundary ? text.slice(0, boundary.index + boundary[0].length) : text.slice(0, 1800);
  const metrics = profileMetrics(header);
  const identified = metrics.reviews !== null || metrics.total !== null || metrics.active !== null;
  const identity = verifiedProfileIdentity(html, profileUrl);
  return { ...metrics, avatar: identity.avatar, name: identity.name ?? (identified ? title : null) };
}

function sellerMatches(profile, filters) {
  if (filters.exclude.some((word) => profile.name?.toLowerCase().includes(word))) return null;
  const missing = [];
  for (const [field, [metric, label]] of Object.entries(reviewCounts)) {
    if (!filters[field]) continue;
    if (profile[metric] === null || profile[metric] === undefined) missing.push(label);
    else if (profile[metric] < filters[field]) return null;
  }
  if (filters.grade) {
    if (!profile.grade) missing.push('신용 등급');
    else if (profile.grade !== filters.grade) return null;
  }
  if (filters.sellerType && !profile.types?.includes(filters.sellerType)) {
    if (['individualBusiness','business'].includes(filters.sellerType)
      && profile.types?.some((type) => ['individualBusiness','business'].includes(type))) return null;
    missing.push('셀러 유형');
  }
  if (filters.sellerRegion) {
    if (!profile.region) missing.push('지역');
    else if (!regionMatches(profile.region, filters.sellerRegion)) return null;
  }
  return !filters.includeSellerUnknown && missing.length ? null : { ...profile, missing };
}

function sortKnown(a, b, key, direction = -1) {
  const left = a[key] ?? null;
  const right = b[key] ?? null;
  if (left === right) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return direction * (left - right);
}

const listingCategories = [
  ['신발', /鞋|靴|sneakers?|boots?|loafers?|스니커즈|부츠|신발/iu],
  ['가방', /背包|挎包|手提包|双肩包|单肩包|托特包|bag|백팩|가방/iu],
  ['아우터', /外套|夹克|大衣|羽绒|风衣|皮衣|jacket|coat|재킷|코트/iu],
  ['상의', /上衣|衬衫|卫衣|毛衣|针织|T恤|shirt|hoodie|니트|셔츠|후드/iu],
  ['하의', /裤|裙|trousers|pants|jeans|skirt|팬츠|스커트/iu],
  ['액세서리', /腰带|围巾|项链|戒指|手链|帽子|belt|scarf|necklace|벨트|목걸이/iu],
];

function summarizeListings(items) {
  const prices = items.map((item) => item.price).filter((price) => Number.isFinite(price)).sort((a, b) => a - b);
  const counts = new Map();
  for (const { title } of items) {
    const category = listingCategories.find(([, pattern]) => pattern.test(title))?.[0];
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const middle = Math.floor(prices.length / 2);
  const priced = prices.length;
  return {
    count: items.length,
    priced,
    low: prices[0] ?? null,
    high: prices.at(-1) ?? null,
    median: priced ? (prices[middle] + prices[Math.floor((priced - 1) / 2)]) / 2 : null,
    categories: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3),
  };
}

async function enrichSellers(rawRows, listings, filters, sellerMode) {
  const profiles = new Map();
  for (const row of rawRows) {
    const profile = profileFromResult(row);
    if (profile) profiles.set(profile.url, mergeProfile(profiles.get(profile.url) ?? {}, profile));
  }
  if (sellerMode || filters.productSort === 'credit') {
    const withoutSeller = listings.filter((item) => !item.seller).slice(0, 10);
    await Promise.all(withoutSeller.map(async (item) => {
      item.seller = profileFromItemHTML(await getPublicPage(item.url));
    }));
  }
  for (const listing of listings) {
    if (!listing.seller) continue;
    const profile = profiles.get(listing.seller) ?? { url:listing.seller, types:[] };
    profile.listings ??= [];
    profile.listings.push(listing);
    for (const type of ['personal','elite']) {
      if (listing.badges.includes(type) && !profile.types.includes(type)) profile.types.push(type);
    }
    profiles.set(listing.seller, profile);
  }
  if (sellerMode || filters.productSort === 'credit') {
    const targets = [...profiles.values()].sort((a,b) => (b.listings?.length ?? 0) - (a.listings?.length ?? 0)).slice(0, 12);
    await Promise.all(targets.map(async (profile) => {
      const html = await getPublicPage(profile.url);
      if (html) profiles.set(profile.url, mergeProfile(metricsFromPage(html, profile.url), profile));
    }));
  }
  for (const listing of listings) listing.grade = profiles.get(listing.seller)?.grade ?? null;
  return [...profiles.values()].map((profile) => {
    const items = profile.listings ?? [];
    return sellerMatches({ ...profile, grade: profile.grade ?? null,
      listings: items.slice(0, 2), analysis: summarizeListings(items),
      related: filters.hasQuery ? items.length : null }, filters);
  }).filter(Boolean).sort((a,b) => sortKnown(a,b,filters.sellerSort) || b.related - a.related);
}
