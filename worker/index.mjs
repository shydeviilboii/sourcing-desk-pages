const provider = 'https://api.search.brave.com/res/v1/web/search';
const hostnames = new Set(['goofish.com', 'www.goofish.com', 'm.goofish.com', 'h5.m.goofish.com']);
const aliases = [
  [/(?:메종\s*)?마르지엘라|margiela/iu, '马吉拉'], [/퓨처 하이|future high/iu, 'Future 高帮'],
  [/타비|tabi/iu, 'Tabi 分趾'], [/릭\s*오웬스|rick owens/iu, 'Rick Owens 瑞克欧文斯'],
  [/율리우스|줄리어스|julius/iu, 'Julius'], [/블랙|검정색?|\bblack\b/iu, '黑色'],
];

const productTerms = {
  '가죽 재킷':'皮夹克', '가죽 자켓':'皮夹克', 가죽재킷:'皮夹克', 가죽자켓:'皮夹克',
  '가죽 코트':'皮大衣', '라이더 재킷':'机车夹克', '라이더 자켓':'机车夹克', 라이더자켓:'机车夹克',
  '비스듬하게 여미는':'斜襟', '비스듬한 여밈':'斜襟', '여밈이 비스듬한':'斜襟',
  '은색 지퍼':'银色拉链', '짧은 가죽 재킷':'短款皮夹克', 스웨이드:'麂皮', 겉옷:'外套', 작업복:'工装',
  가죽:'皮革', 부츠:'靴子', 워커:'工装靴', 첼시:'切尔西', 롱부츠:'长靴', 숏부츠:'短靴',
  더비:'德比鞋', 로퍼:'乐福鞋', 스니커즈:'运动鞋', 운동화:'运动鞋', 신발:'鞋',
  재킷:'夹克', 자켓:'夹克', 코트:'大衣', 트렌치:'风衣', 패딩:'羽绒服',
  '후드 집업':'连帽拉链卫衣', 후드집업:'连帽拉链卫衣', '집업 후드':'连帽拉链卫衣', 집업후드:'连帽拉链卫衣',
  셔츠:'衬衫', 니트:'针织衫', 후드티:'连帽卫衣', 후드:'连帽', 티셔츠:'T恤', 맨투맨:'卫衣',
  데님:'牛仔', 청바지:'牛仔裤', 바지:'裤子', 팬츠:'裤子', 치마:'裙子', 스커트:'裙子',
  가방:'包', 백팩:'双肩包', 숄더백:'单肩包', 토트백:'托特包', 벨트:'腰带', 지갑:'钱包',
  모자:'帽子', 목걸이:'项链', 반지:'戒指', 팔찌:'手链', 목도리:'围巾',
  남성용:'男款', 남성:'男款', 여성용:'女款', 여성:'女款', 공용:'男女同款',
  중고:'二手', '새 상품':'全新', 새상품:'全新', 미사용:'未使用', 빈티지:'复古',
  검은색:'黑色', 검은:'黑色', 검정색:'黑色', 검정:'黑色', 블랙:'黑色', 흰색:'白色', 흰:'白色', 화이트:'白色',
  갈색:'棕色', 브라운:'棕色', 회색:'灰色', 그레이:'灰色', 버건디:'酒红色', 네이비:'藏蓝色',
  마르지엘라:'马吉拉', 메종마르지엘라:'马吉拉', 발렌시아가:'巴黎世家', 아크테릭스:'始祖鸟',
  프라다:'普拉达', 구찌:'古驰', 디올:'迪奥', 생로랑:'圣罗兰', 나이키:'耐克', 아디다스:'阿迪达斯',
};
const productTermPattern = new RegExp(Object.keys(productTerms).sort((a, b) => b.length - a.length).join('|'), 'gu');

function applyQueryAliases(query) {
  for (const [pattern, replacement] of aliases) query = query.replace(pattern, replacement);
  return query;
}

function prepareProductQuery(query) {
  const text = applyQueryAliases(query).replace(productTermPattern, (term) => ' ' + productTerms[term] + ' ').replace(/\s+/gu, ' ').trim();
  if (!/\p{Script=Hangul}/u.test(text)) return { text, status: 'complete' };
  return { text, status: text !== query ? 'partial' : 'unavailable' };
}

async function localizeProductQuery(query, deviceTranslation) {
  const ready = usableProductTranslation(deviceTranslation);
  if (ready) return { text: ready, status: 'complete' };
  const prepared = prepareProductQuery(query);
  if (prepared.status === 'complete') return prepared;
  const translated = await translateProductPhrase(query);
  return translated ? { text: translated, status: 'complete' } : prepared;
}

function productSearchTerms(query, localized) {
  const zipHoodie = localized.replace(/连帽拉链卫衣|拉链连帽卫衣|连帽开衫卫衣/u, (term) =>
    term === '连帽开衫卫衣' ? '连帽拉链卫衣' : '连帽开衫卫衣');
  return [...new Set([localized, zipHoodie !== localized ? zipHoodie : query])];
}

function usableProductTranslation(value) {
  const candidate = clean(value).replace(/\b(?:site|inurl|intitle|filetype):\S+/giu, ' ').trim();
  return /\p{Script=Han}/u.test(candidate) && !/\p{Script=Hangul}/u.test(candidate)
    ? candidate.slice(0, 160) : '';
}

async function requestTranslation(url, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(url.href, { ...init, redirect: 'manual', signal: controller.signal });
    if (response.ok) return await response.json();
  } catch { /* Continue with the next translation source. */ }
  finally { clearTimeout(timer); }
  return null;
}

async function translateProductPhrase(original) {
  const google = new URL('https://translate.googleapis.com/translate_a/single');
  google.search = new URLSearchParams({ client: 'gtx', sl: 'ko', tl: 'zh-CN', dt: 't', q: original });
  const data = await requestTranslation(google);
  const segmented = Array.isArray(data?.[0]) ? data[0].map((segment) => segment?.[0]).filter((part) => typeof part === 'string').join('') : '';
  return usableProductTranslation(segmented) || usableProductTranslation(await translatePhrase(original, 'ko-KR|zh-CN'));
}

function clean(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, ' ').replace(/&(?:amp|quot|nbsp|#39);/g,
    (token) => ({ '&amp;': '&', '&quot;': '"', '&nbsp;': ' ', '&#39;': "'" })[token])
    .replace(/\s+/g, ' ').trim();
}

function goofishURL(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && hostnames.has(url.hostname) && !url.username && !url.password && !url.port) return url;
  } catch { /* Provider descriptions may contain plain text. */ }
  return null;
}

function indexedPrice(parts) {
  const amount = String.raw`(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\d.,万萬千])`;
  const explicit = new RegExp(String.raw`(?:售价|现价|标价|出价|(?:^|[\s，。|])价格)\s*[:：]?\s*(?:¥|CNY|RMB)?\s*` + amount, 'iu');
  const prefixed = new RegExp(String.raw`(?:¥|\bCNY\s*|\bRMB\s*)\s*` + amount, 'iu');
  const leading = new RegExp('^' + amount + String.raw`\s*元(?=$|[\s，。|、])`, 'u');
  for (const raw of parts) {
    const text = raw.normalize('NFKC').replace(/&(?:yen|#165|#x0*a5);/giu, '¥');
    const price = text.match(explicit) ?? text.match(leading) ?? text.match(prefixed);
    if (price) {
      const value = Number(price[1].replaceAll(',', '') + (price[2] ? '.' + price[2] : ''));
      if (Number.isFinite(value) && value <= 1_000_000) return value;
    }
  }
  return null;
}

function resultFromArticle(row) {
  const url = goofishURL(row?.url);
  const id = url?.searchParams.get('id');
  const title = clean(row?.title).replace(/[_\- ]*闲鱼$/u, '');
  if (url?.pathname !== '/item' || !/^\d{5,20}$/u.test(id ?? '') || !title
    || /^(?:闲鱼(?:\s*[-–—].*)?|閒魚|Goofish|Xianyu|商品详情|https?:\/\/.*)$/iu.test(title)) return null;
  const snippets = articleSnippets(row);
  const text = [title, ...snippets].join(' ');
  const priceValue = indexedPrice([title, ...snippets]);
  const size = text.match(/(?:尺[码碼]|选码|size)\s*[:：]?\s*((?:(?:EU|US|UK)\s*)?\d{1,3}(?:\.\d{1,2})?|[2-9]XL|[XSML]{1,5}|均[码碼])(?=$|[^a-z0-9.])/iu);
  const condition = text.match(/成\s*色\s*[:：]?\s*(全新未使用|全新未拆|未拆封|全新|未使用|几乎全新|轻微使用|明显使用|二手|[789]成新|95新)/u)?.[1]
    ?? text.match(/(?:^|[\s，。])((?:全新未使用|全新未拆|未拆封|二手))(?=$|[\s，。])/u)?.[1] ?? null;
  const profiles = [...new Set(snippets.flatMap((snippet) => [...snippet.matchAll(/(?:https:\/\/[a-z.]+\/personal|fleamarket:\/\/personalPage\/?)\?[^\s<>"，。；]+/giu)]
    .map((match) => profileLink(match[0])).filter(Boolean)))];
  const seller = profiles.length === 1 ? profiles[0] : null;
  const badges = Object.entries(badgePatterns).filter(([, pattern]) => pattern.test(text)).map(([key]) => key);
  const age = text.match(/(\d{1,2})\s*(小时|天)内发布/u);
  const date = text.match(/(?:发布时间\s*[:：]?|发布于)\s*(20\d{2}[./-]\d{1,2}[./-]\d{1,2})/u);
  const postedAt = date ? Date.parse(date[1].replace(/[./]/g, '-')) : null;
  const days = age ? Number(age[1]) / (age[2] === '小时' ? 24 : 1)
    : Number.isFinite(postedAt) ? Math.max(0, (Date.now() - postedAt) / 86400000) : null;
  return { id, title: title.slice(0, 220), url: 'https://www.goofish.com/item?id=' + id,
    description: snippets[0]?.slice(0, 240) ?? '', price: priceValue, size: size?.[1] ?? null,
    condition, seller, days, badges, region: regionFrom(text) };
}

function normalizeSize(size) {
  const text = size.normalize('NFKC').toLowerCase().replace(/\s/gu, '');
  const match = text.match(/^(eu|us|uk)?(\d{1,3}(?:\.\d{1,2})?)(?:码|碼)?$/u);
  return match ? { scheme: match[1], value: String(Number(match[2])) } : { value: text };
}

function matchFilters(row, filters) {
  const searchable = (row.title + ' ' + row.description).toLowerCase();
  if (filters.exclude.some((term) => searchable.includes(term))) return null;
  if (/已(?:售出|卖出)(?!\s*[\d零一二三四五六七八九十多])|已下架/u.test(row.title + ' ' + row.description)) return null;
  const missing = [];
  if (filters.maxPrice !== null || filters.minPrice !== null) {
    if (row.price === null) missing.push('가격');
    else if (row.price > (filters.maxPrice ?? Infinity) || row.price < (filters.minPrice ?? 0)) return null;
  }
  if (filters.days) {
    if (row.days === null) missing.push('등록 기간');
    else if (row.days > filters.days) return null;
  }
  if (filters.productRegion) {
    if (!row.region) missing.push('지역');
    else if (!regionMatches(row.region, filters.productRegion)) return null;
  }
  for (const badge of filters.badges) {
    if (!row.badges.includes(badge)) missing.push(badgeLabels[badge]);
  }
  if (filters.size) {
    const requested = normalizeSize(filters.size);
    const offered = row.size ? normalizeSize(row.size) : null;
    if (!offered || (requested.scheme && !offered.scheme)) missing.push('사이즈');
    if (offered && ((requested.scheme && offered.scheme && requested.scheme !== offered.scheme)
      || requested.value !== offered.value)) return null;
  }
  if (filters.condition) {
    if (!row.condition) missing.push('상태');
    else {
      const exact = { '几乎全新':'almost', '95新':'almost', '轻微使用':'light', '明显使用':'visible' }[row.condition];
      const isNew = /^(全新|未使用|未拆封)/u.test(row.condition);
      if (filters.condition === 'new' ? !isNew : filters.condition === 'used' ? isNew : exact !== filters.condition) return null;
    }
  }
  if (missing.length && !filters.includeUnknown) return null;
  return { ...row, missing };
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

async function searchBrave(query, apiKey, count = 20) {
  const url = new URL(provider);
  url.search = new URLSearchParams({ q: query, count: String(count), text_decorations: 'false',
    safesearch: 'moderate', result_filter: 'web', country: 'ALL', spellcheck: 'false' });
  if (/\p{Script=Han}/u.test(query)) url.searchParams.set('search_lang', 'zh-hans');
  if (count > 1) url.searchParams.set('extra_snippets', 'true');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url.href, { headers: { accept: 'application/json', 'x-subscription-token': apiKey },
      redirect: 'manual', signal: controller.signal });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const error = new Error('Brave Search HTTP error');
      error.status = response.status;
      error.tokenRejected = body?.error?.code === 'SUBSCRIPTION_TOKEN_INVALID';
      throw error;
    }
    const data = await response.json();
    return Array.isArray(data?.web?.results) ? data.web.results : [];
  } finally {
    clearTimeout(timer);
  }
}

function braveFailure(errors) {
  const statuses = errors.map((error) => error.status ?? 0);
  const reasons = errors.map((error) => {
    if (error.status) return 'http';
    if (error.name === 'AbortError') return 'timeout';
    if (error.name === 'SyntaxError') return 'invalid_response';
    if (error.name === 'TypeError') return 'fetch_type_error';
    return 'request_error';
  });
  console.warn('Brave Search request failed', { statuses, reasons });
  if (errors.some((error) => error.tokenRejected || error.status === 401 || error.status === 403)) {
    return json({ error: 'Brave에서 API 키 또는 Web Search 권한을 거부했어요. Search 플랜에 연결된 키를 확인해 주세요.', code: 'key_rejected' }, 403);
  }
  if (statuses.includes(402)) {
    return json({ error: 'Brave Search 요청에 사용할 크레딧과 결제 상태를 확인해 주세요.', code: 'credits_required' }, 402);
  }
  if (statuses.includes(429)) {
    return json({ error: 'Brave Search의 요청 한도에 도달했어요. 잠시 후 다시 시도하거나 플랜의 사용량 한도를 확인해 주세요.', code: 'rate_limited' }, 429);
  }
  if (statuses.includes(400) || statuses.includes(422)) {
    return json({ error: 'Brave에서 검색 요청을 처리하지 못했어요. 연결 확인이 성공하면 짧은 검색어로 다시 시도해 주세요.', code: 'invalid_search' }, 422);
  }
  if (reasons.every((reason) => reason === 'timeout')) {
    return json({ error: 'Brave 검색 응답이 10초 안에 도착하지 않았어요. 잠시 후 다시 시도해 주세요.', code: 'provider_timeout' }, 504);
  }
  return json({ error: '검색 서버가 Brave 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.', code: 'provider_unavailable' }, 502);
}

async function getResults(request, env, pathname) {
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 3000) return json({ error: '검색 조건이 너무 길어요.' }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: '검색 조건을 읽지 못했어요.' }, 400);
  }
  const sellerMode = body?.mode === 'sellers' && pathname === '/api/search';
  const verifyConnection = pathname === '/api/connection';
  const query = clean(body?.query).replace(/\b(?:site|inurl|intitle|filetype):\S+/giu, ' ').trim();
  const apiKey = env.PAGES_ORIGIN
    ? env.BRAVE_SEARCH_API_KEY
    : (typeof body?.apiKey === 'string' ? body.apiKey.trim() : '') || env.BRAVE_SEARCH_API_KEY;
  if (!verifyConnection && ((!query && !sellerMode) || query.length > 120)) return json({ error: '검색어를 1~120자로 입력해 주세요.' }, 400);
  if (typeof apiKey !== 'string' || !/^[\w.-]{8,160}$/u.test(apiKey)) {
    return json({ error: '자동 검색에 필요한 API 키가 없어요. 검색 연결을 설정하거나 공개 웹 검색을 이용할 수 있어요.', code: 'key_required' }, 428);
  }
  if (pathname === '/api/product-query') return json(prepareProductQuery(query));
  if (verifyConnection) {
    try {
      await searchBrave('Goofish', apiKey, 1);
      return json({ connected: true });
    } catch (error) {
      return braveFailure([error]);
    }
  }
  const price = (name) => sellerMode || body[name] === '' || body[name] == null ? null : Number(body[name]);
  const maxPrice = price('maxPrice');
  const minPrice = price('minPrice');
  if ([maxPrice,minPrice].some((value) => value !== null && (!Number.isFinite(value) || value < 0 || value > 1000000))
    || (maxPrice !== null && minPrice !== null && minPrice > maxPrice)) {
    return json({ error: '최저 가격과 최대 가격을 확인해 주세요.' }, 400);
  }
  const excludes = clean(body.exclude).slice(0, 120).toLowerCase().split(/[,，]/u).map((term) => term.trim()).filter(Boolean);
  const filterChoice = (value, choices, fallback = '') => choices.includes(value) ? value : fallback;
  const boundedInt = (value, cap) => {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 && number <= cap ? number : 0;
  };
  const filters = {
    hasQuery: Boolean(query), maxPrice, minPrice, size: sellerMode ? '' : clean(body.size).slice(0, 40), exclude: excludes,
    condition: sellerMode ? '' : filterChoice(body.condition, ['new','used','almost','light','visible']),
    days: sellerMode ? 0 : filterChoice(Number(body.days), [1,3,7,14], 0),
    productSort: sellerMode ? '' : filterChoice(body.productSort, ['newest','priceAsc','priceDesc','credit']),
    productRegion: sellerMode ? '' : clean(body.productRegion).slice(0,32),
    badges: !sellerMode && Array.isArray(body.badges) ? [...new Set(body.badges.filter((key) => Object.hasOwn(badgeLabels,key)))] : [],
    includeUnknown: sellerMode || body.includeUnknown === true,
    includeSellerUnknown: body.includeSellerUnknown === true,
    sellerSort: filterChoice(body.sellerSort, [ ...(query ? ['related'] : []), 'reviews','active','total','sold','followers','grade'], query ? 'related' : 'reviews'),
    sellerType: filterChoice(body.sellerType, Object.keys(typeLabels)),
    grade: boundedInt(body.grade, 5),
    sellerRegion: clean(body.sellerRegion).slice(0,32),
    ...Object.fromEntries(Object.keys(reviewCounts).map((key) => [key, key === 'minRelated' && !query ? 0 : boundedInt(body[key],10_000_000)])),
  };
  let localized = applyQueryAliases(query);
  let translation;
  if (!sellerMode && /\p{Script=Hangul}/u.test(query)) {
    translation = await localizeProductQuery(query, body.deviceTranslation);
    localized = translation.text;
  }
  const queries = sellerMode ? [...new Set([query, localized])] : productSearchTerms(query, localized);
  const scopedQueries = query ? queries.map((term) => term + ' site:goofish.com') : [];
  if (sellerMode) {
    const terms = query ? [...new Set([localized, query])] : [localizedRegion(filters.sellerRegion)];
    for (const term of terms) scopedQueries.push([term, '信用及评价 site:goofish.com'].filter(Boolean).join(' '));
  }
  const tasks = await Promise.allSettled(scopedQueries.map((term) => searchBrave(term, apiKey)));
  const succeeded = tasks.filter((task) => task.status === 'fulfilled');
  if (!succeeded.length) return braveFailure(tasks.map((task) => task.reason));
  const unique = new Map();
  const rawRows = succeeded.flatMap((task) => task.value);
  for (const row of rawRows) {
    const candidate = resultFromArticle(row);
    if (!candidate) continue;
    const previous = unique.get(candidate.id);
    unique.set(candidate.id, previous ? {
      ...previous, price: previous.price ?? candidate.price, size: previous.size ?? candidate.size,
      condition: previous.condition ?? candidate.condition, seller: previous.seller ?? candidate.seller,
      days: previous.days ?? candidate.days, region: previous.region ?? candidate.region,
      badges: [...new Set([...previous.badges, ...candidate.badges])],
    } : candidate);
  }
  const products = [...unique.values()].map((row) => matchFilters(row, filters)).filter(Boolean);
  const sellers = await enrichSellers(rawRows, products, filters, sellerMode);
  const sorting = { newest:['days',1], priceAsc:['price',1], priceDesc:['price',-1], credit:['grade',-1] }[filters.productSort];
  products.sort((a,b) => (sorting ? sortKnown(a,b,...sorting) : 0) || a.missing.length - b.missing.length);
  const priceFiltered = minPrice !== null || maxPrice !== null;
  const priceStats = priceFiltered ? [...unique.values()].reduce((stats, item) => {
    if (item.price === null) stats.unknown += 1;
    else if (item.price < (minPrice ?? 0) || item.price > (maxPrice ?? Infinity)) stats.outside += 1;
    return stats;
  }, { unknown:0, outside:0 }) : null;
  return json({ products, sellers, indexed: unique.size, providerResults: rawRows.length, partial: succeeded.length !== tasks.length,
    ...(!sellerMode ? { searchTerms: queries, priceStats } : {}),
    ...(!sellerMode && localized !== query ? { localizedQuery: localized } : {}),
    ...(translation ? { queryTranslation: translation.status } : {}) });
}

const sellerNameTerms = {
  复古:'빈티지', 復古:'빈티지', 古着:'빈티지 의류', 古著:'빈티지 의류',
  二手:'중고', 闲置:'중고', 閒置:'중고', 皮衣:'가죽옷', 皮具:'가죽 제품',
  男装:'남성복', 男裝:'남성복', 女装:'여성복', 女裝:'여성복', 服饰:'패션', 服飾:'패션',
  店铺:'가게', 店鋪:'가게', 小铺:'가게', 小鋪:'가게', 小店:'가게', 商店:'가게',
  工作室:'스튜디오', 手作:'핸드메이드', 好物:'좋은 물건', 精选:'셀렉트', 精選:'셀렉트',
  球鞋:'스니커즈', 皮鞋:'가죽 구두', 靴子:'부츠', 包包:'가방', 饰品:'액세서리', 飾品:'액세서리',
};
const sellerNameSegments = new RegExp(Object.keys(sellerNameTerms).join('|') + '|.', 'gu');

function translateKnownSellerTerms(name) {
  const parts = name.match(sellerNameSegments);
  if (!parts?.some((part) => Object.hasOwn(sellerNameTerms, part))) return null;
  if (parts.some((part) => /\p{Script=Han}/u.test(part) && !Object.hasOwn(sellerNameTerms, part))) return null;
  return parts.map((part) => Object.hasOwn(sellerNameTerms, part) ? ' ' + sellerNameTerms[part] + ' ' : part).join('')
    .replace(/\s+/gu, ' ').trim();
}

async function translatePhrase(phrase, direction) {
  const url = new URL('https://api.mymemory.translated.net/get');
  url.search = new URLSearchParams({ q: phrase, langpair: direction });
  const data = await requestTranslation(url);
  return Number(data?.responseStatus) === 200 ? clean(data.responseData?.translatedText) : '';
}

async function translateSellerName(request) {
  let name;
  try {
    const raw = await request.text();
    if (raw.length > 1000) return json({ error: '요청이 너무 길어요.' }, 413);
    name = clean(JSON.parse(raw)?.name);
  } catch {
    return json({ error: '이름을 읽지 못했어요.' }, 400);
  }
  if (!name || name.length > 150 || !/\p{Script=Han}/u.test(name)) {
    return json({ error: '번역할 이름을 확인해 주세요.' }, 400);
  }
  const translation = await translatePhrase(name, 'zh-CN|ko-KR');
  if (/\p{Script=Hangul}/u.test(translation) && translation !== name) {
    return json({ name: translation.slice(0, 200), kind: 'translation' });
  }
  const translatedTerms = translateKnownSellerTerms(name);
  if (translatedTerms) return json({ name: translatedTerms, kind: 'translation' });
  const reading = name.replace(/\p{Script=Han}/gu, (char) => hanjaReadings[char] ?? char);
  return json({ name: reading, kind: reading === name ? 'original' : 'reading' });
}

const accessCodePattern = /^[A-Za-z0-9_-]{24,128}$/;
const encoder = new TextEncoder();

async function authorized(request, secret) {
  const code = request.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!accessCodePattern.test(code ?? '')) return false;
  const [actual, expected] = await Promise.all([code, secret].map(async (value) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))));
  let difference = 0;
  for (let index = 0; index < expected.length; index++) difference |= actual[index] ^ expected[index];
  return difference === 0;
}

export default {
  async fetch(request, env = {}) {
    const { pathname, origin } = new URL(request.url);
    if (pathname === '/api/search' || pathname === '/api/connection' || pathname === '/api/product-query' || pathname === '/api/seller-name') {
      const caller = request.headers.get('origin');
      const crossOrigin = caller !== origin;
      if (!caller || (crossOrigin && caller !== env.PAGES_ORIGIN)) {
        return json({ error: '이 페이지에서 다시 검색해 주세요.' }, 403);
      }
      const cors = {
        'Access-Control-Allow-Origin': caller, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Vary': 'Origin',
      };
      if (request.method === 'OPTIONS' && crossOrigin) return new Response(null, { status: 204, headers: cors });
      if (request.method !== 'POST') return json({ error: 'POST만 지원해요.' }, 405);
      let result;
      if (env.PAGES_ORIGIN && (!accessCodePattern.test(env.DESK_ACCESS_CODE ?? '') || !env.BRAVE_SEARCH_API_KEY)) {
        result = json({ error: '검색 서버에 비밀 설정이 아직 등록되지 않았어요.', code: 'setup_required' }, 503);
      } else if (env.PAGES_ORIGIN && !await authorized(request, env.DESK_ACCESS_CODE)) {
        result = json({ error: '개인 접속 코드를 확인해 주세요.', code: 'access_required' }, 401);
      } else {
        result = pathname === '/api/seller-name'
          ? await translateSellerName(request)
          : await getResults(request, env, pathname);
      }
      if (!crossOrigin) return result;
      const headers = new Headers(result.headers);
      for (const [name, value] of Object.entries(cors)) headers.set(name, value);
      return new Response(result.body, { status: result.status, headers });
    }
    if (pathname === '/health' && request.method === 'GET') return json({ service: 'sourcing-desk' });
    const asset = Object.hasOwn(assets, pathname) ? assets[pathname] : null;
    if (!asset || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 });
    return new Response(request.method === 'HEAD' ? null : asset.body, { headers: {
      'content-type': asset.mime + '; charset=utf-8',
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': pathname === '/product-translation-worker.js'
        ? "default-src 'none'; script-src 'self' https://cdn.jsdelivr.net blob: 'wasm-unsafe-eval'; connect-src https://cdn.jsdelivr.net https://huggingface.co https://*.huggingface.co https://*.hf.co; worker-src 'self'"
        : "default-src 'self'; img-src 'self' https://*.alicdn.com; base-uri 'none'; form-action 'self'; object-src 'none'",
    } });
  },
};
