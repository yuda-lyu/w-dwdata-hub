import fetchWebByCurl from 'w-fetch-web/src/fetchWebByCurl.mjs'
import get from 'lodash-es/get.js'
import isbol from 'wsemi/src/isbol.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import delay from 'wsemi/src/delay.mjs'
import genClockTZ from 'wsemi/src/genClockTZ.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import strOneline from 'wsemi/src/strOneline.mjs'
import decodeEntities from './decodeEntities.mjs'
import hasElement from './hasElement.mjs'
import yamlEscape from './yamlEscape.mjs'
import htmlToMarkdown from './htmlToMarkdown.mjs'
import extractDivContent from './extractDivContent.mjs'
import extractTitle from './extractTitle.mjs'
import buildTagRe from './buildTagRe.mjs'
import safeFilename from './safeFilename.mjs'
import stripSiteName from './stripSiteName.mjs'
import toOneLine from './toOneLine.mjs'
import assertNotBoth from './assertNotBoth.mjs'


//觀察者網網站根網址
let BASE_URL = 'https://www.guancha.cn'


//觀察者網對User-Agent較敏感, 故固定送出桌面瀏覽器標頭
let USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'


//頁間延遲毫秒
let PAGE_DELAY_MS = 1000


//翻頁安全上限, 站方每頁20筆, 150頁×20筆=3000筆
let MAX_PAGES = 150


//翻頁時連續失敗達此頁數即停止, 避免站方故障時逐頁重試至MAX_PAGES
let MAX_FAILED_IN_ROW = 2


//列表頁之文章清單區塊, 解析得0筆時須區塊仍在且其內無連結才是確實沒有文章
//ul.auther-column-list為作者頁所用(站方之拼法)
let SELECTOR_LIST = 'ul.list-wrap, ul.column-list, ul.auther-column-list'
let SELECTOR_LIST_LINK = 'ul.list-wrap a, ul.column-list a, ul.auther-column-list a'


//預設值
let DEFAULT_MAX_RETRIES = 5


//使用端給定之slug格式(併入網址路徑), 站方之slug可含間隔號·(如'GongYe·KeJi')與字間單一空格(如'Omena K')
let SLUG_RE = /^[A-Za-z0-9_·-]+( [A-Za-z0-9_·-]+)*$/


//slug格式不符之錯誤訊息
let MSG_SLUG = 'invalid opt.slug: must be a string of letters, digits, _, - or ·, words may be separated by one space'


//偵測首頁之門檻, 首頁底部A-Z作者索引實測有約22個<dt>[A-Z]</dt>, 真實list頁為0個
//取門檻5以容忍站方版型微調, 同時遠離0
let HOMEPAGE_DT_THRESHOLD = 5


/**
 * 已知主題對照表
 *
 * 觀察者網無公開主題清單頁, 本表為手工整理(由首頁導覽之欄目與專題標籤), 未涵蓋者請直接傳slug。
 * 每個中文名只有一個slug, 皆可以/<slug>/list_N.shtml翻頁(站方轉往/column/<slug>/N或/special/<slug>/N); slug區分大小寫
 */
let TOPICS = [
    //欄目(首頁上方之導覽)
    { slug: 'GuoJi·ZhanLue', name: '国际' },
    { slug: 'JunShi', name: '军事' },
    { slug: 'CaiJing', name: '财经' },
    { slug: 'ChanJing', name: '产经' },
    { slug: 'GongYe·KeJi', name: '科技' },
    { slug: 'qiche', name: '观出行' },
    { slug: 'GuanJinRong', name: '观金融' },
    { slug: 'GuanJianKang', name: '观健康' },
    { slug: 'ChengShi', name: '城事' },
    { slug: 'ZhengZhi', name: '政治' },
    { slug: 'WenHua', name: '文化' },
    //專題
    { slug: 'GuanChaZheTouTiao', name: '观察者头条' },
    { slug: 'XinZhiGuanChaSuoNews', name: '心智观察所' },
    { slug: 'ZheJiuShiZhongGuo', name: '这就是中国' },
    { slug: 'YiZhouJunShiGuanCha', name: '一周军事观察' },
    { slug: 'GlobalSouthAcademicForum', name: '全球南方之声' },
    { slug: 'WorldScientificForefront', name: '世界科先声' },
    { slug: 'LongXiangZhiJian', name: '龙象之间' },
    { slug: 'shuping', name: '书评' },
    { slug: 'zhongguojingji', name: '中国经济' },
    { slug: 'MeiGuoJingJi', name: '美国经济' },
    { slug: 'GuanWangCaiJingKeChuang', name: '观网财经-科创' },
    { slug: 'CJkechuang', name: '产经 科创' },
    { slug: 'gushi', name: '股市' },
    { slug: 'guanwangwenyu', name: '新潮观鱼' },
    { slug: 'HangKongHangTian', name: '航空航天' },
    { slug: 'RenGongZhiNeng', name: '人工智能' },
    { slug: 'ChaoJiGongCheng', name: '超级工程' },
    { slug: 'NengYuanZhanLue', name: '能源战略' },
    { slug: 'XinShiDai', name: '新时代' },
    { slug: 'ZhongMeiGuanXi', name: '中美关系' },
    { slug: 'TrumpShockWave', name: '应对特朗普冲击波' },
    { slug: 'beimeiguancha', name: '北美观察' },
    { slug: 'OuZhouDongLuan', name: '欧洲乱局' },
    { slug: 'YiLangJuShi', name: '伊朗局势' },
    { slug: 'ELuoSiZhiSheng', name: '俄罗斯之声' },
    { slug: 'FeiZhouZhiChuang', name: '非洲之窗' },
    { slug: 'lianganyuanzhuopai', name: '两岸圆桌派' },
    { slug: 'DaoGuoDianAVI', name: '日本' },
    { slug: 'jingtiriben', name: '冲破战后秩序 日本想干什么' },
]


//KNOWN_TOPICS, 匯出者為副本, 使用端改寫不影響本模組之查表
let KNOWN_TOPICS = TOPICS.map((t) => ({ ...t }))


/**
 * 正規化本模組共用設定
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @returns {Object} 回傳已正規化之設定物件，內含baseUrl、showLog與optFetch
 */
function getCfg(opt = {}) {

    //rd, 非一般物件、讀取拋錯、非預期之值皆視為未給而取預設
    let rd = getOptReader('w-dwdata-hub fetchGuancha', opt)

    //baseUrl
    let baseUrl = rd('baseUrl', BASE_URL, isestr, 'a non-empty string', BASE_URL).replace(/\/+$/, '')

    //maxRetries
    let maxRetries = rd.int('maxRetries', DEFAULT_MAX_RETRIES, { use: 'count' }, 'an integer from 0 to 4294967295')

    //timeoutMs, 未給或無效時不傳, 由w-fetch-web取其預設
    let timeoutMs = rd.int('timeout', null, { use: 'timer', min: 1 }, 'an integer from 1 to 2147483647')

    //useShowLog
    let useShowLog = rd('useShowLog', true, isbol, 'a boolean', 'true')

    //optFetch
    let optFetch = { userAgent: USER_AGENT, referer: baseUrl, maxRetries, useShowLog }
    if (timeoutMs !== null) {
        optFetch.timeoutMs = timeoutMs
    }

    //baseDelayMs, maxDelayMs, 重試之線性退避; 未給或無效時不傳, 由w-fetch-web取其預設
    for (let key of ['baseDelayMs', 'maxDelayMs']) {
        let v = rd.int(key, null, { use: 'timer', min: 1 }, 'an integer from 1 to 2147483647')
        if (v !== null) {
            optFetch[key] = v
        }
    }

    //pageDelayMs, 0代表不延遲
    let pageDelayMs = rd.int('pageDelayMs', PAGE_DELAY_MS, { use: 'timer' }, 'an integer from 0 to 2147483647')

    //maxPages, 上限為MAX_PAGES
    let maxPages = Math.min(rd.int('maxPages', MAX_PAGES, { use: 'count', min: 1 }, 'a positive integer'), MAX_PAGES)

    return { baseUrl, useShowLog, pageDelayMs, maxPages, optFetch }
}


/**
 * 建立頁面缺少必要結構之錯誤
 *
 * @param {String} what 輸入缺少之結構名稱字串
 * @returns {Error} 回傳錯誤物件，其reason為'structure-mismatch'
 */
function newStructureError(what) {
    let err = new Error(`頁面缺少${what}，可能網站改版`)
    err.reason = 'structure-mismatch'
    return err
}


/**
 * 抓取網頁原始HTML
 *
 * 委派w-fetch-web之fetchWebByCurl(其本身內建重試與線性退避), 失敗時拋出帶reason與httpCode之錯誤
 *
 * @param {String} url 輸入待抓取網址字串
 * @param {Object} cfg 輸入已正規化之設定物件
 * @returns {Promise} 回傳Promise，resolve回傳原始HTML字串
 */
async function fetchHtml(url, cfg) {

    let r = await fetchWebByCurl(url, cfg.optFetch)
    if (r.status !== 'success') {
        let err = new Error(r.message || 'fetch failed')
        err.reason = r.reason
        err.url = url
        err.httpCode = r.httpCode
        throw err
    }

    //注意：觀察者網對「不存在的slug／已下架文章」會302跳首頁(curl -L跟隨後httpCode仍為200)
    //list頁與首頁之<title>同為「观察者网」故title無法區分, 以結構特徵偵測(見isHomepageHtml), 由各caller視情境處理
    return r.html
}


/**
 * 偵測HTML是否為觀察者網首頁
 *
 * 判準為首頁底部含A-Z作者索引之<dt>[A-Z]</dt>標記(真正的作者欄頁、欄目頁與主題集頁皆無此區塊),
 * 用以識別「請求被302導向首頁」之情形
 *
 * @param {String} html 輸入HTML字串
 * @returns {Boolean} 回傳是否為首頁之布林值
 */
function isHomepageHtml(html) {
    let m = html.match(buildTagRe('dt', '\\s*[A-Z]\\s*', 'g'))
    return !!m && m.length >= HOMEPAGE_DT_THRESHOLD
}


/**
 * 由正文第一段抽出作者署名
 *
 * 觀察者網正文首段常見【文/观察者网 XXX】或【文/观察者网专栏作者 XXX，翻译/ XXX】
 *
 * @param {String} contentHtml 輸入正文區塊HTML字串
 * @returns {String|null} 回傳作者署名字串，無署名時回傳null
 */
function extractAuthorFromContent(contentHtml) {
    let m = contentHtml.match(/【([^】]{4,120})】/)
    if (!m) {
        return null
    }
    return toOneLine(decodeEntities(m[1].replace(/<[^>]+>/g, '')))
}


/**
 * 由HTML抽出發布時間
 *
 * @param {String} html 輸入HTML字串
 * @returns {String|null} 回傳發布時間字串，格式為'YYYY-MM-DD HH:mm:ss'，無發布時間時回傳null
 */
function extractPubTime(html) {
    let m = html.match(/<span[^>]*>(20\d{2}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})<\/span>/)
    //日期與時間之間固定一個空白(原始碼內可為折行)
    return m ? strOneline(m[1]) : null
}


/**
 * 由頁面連結之路徑片段取slug, 已編碼者(%XX)先解碼, 無法解碼者原樣回傳
 *
 * @param {String} s 輸入路徑片段字串
 * @returns {String} 回傳slug字串
 */
function readSlug(s) {
    let r = decodeEntities(s).trim()
    try {
        return decodeURIComponent(r)
    }
    catch (err) {
        return r
    }
}


/**
 * 由首頁底部A-Z索引解析作者對照
 *
 * @param {String} html 輸入首頁HTML字串
 * @returns {Array} 回傳作者物件陣列，各物件為{slug,name,letter}
 */
function parseAuthorIndex(html) {

    let items = []
    let seen = new Set()

    let reDt = buildTagRe('dt', '\\s*([A-Z])\\s*').source
    let dlBlocks = [...html.matchAll(new RegExp(`${reDt}\\s*<dd[^>]*>([\\s\\S]*?)<\\/dd>`, 'g'))]
    for (let [, letter, body] of dlBlocks) {
        let linkRe = /<a[^>]+href="\/author\/([^"/?#]+)\/?"[^>]*>([^<]+)<\/a>/g
        let m
        while ((m = linkRe.exec(body)) !== null) {
            let slug = readSlug(m[1])
            let name = toOneLine(decodeEntities(m[2]))
            if (!name || seen.has(slug)) {
                continue
            }
            seen.add(slug)
            items.push({ slug, name, letter })
        }
    }

    return items
}


/**
 * 解析列表頁之文章清單
 *
 * 列表頁slug與文章URL slug通常不同(作者頁同slug, 主題集頁用各自作者slug, 欄目頁用大頻道slug),
 * 故本函數不限定文章URL之slug, 抽出所有符合/<slug>/<YYYY_MM_DD>_<id>.shtml模式之連結
 *
 * @param {String} html 輸入列表頁HTML字串
 * @param {String} baseUrl 輸入網站根網址字串
 * @returns {Array} 回傳文章物件陣列，各物件為{url,title,slug}
 */
function parseListPage(html, baseUrl) {

    let items = []
    let seen = new Set()

    let linkRe = /<a[^>]+href="\/([^"/?#]+)\/(\d{4}_\d{2}_\d{2}_\d+)\.shtml"(?:[^>]*title="([^"]+)")?[^>]*>([^<]*)<\/a>/g
    let m
    while ((m = linkRe.exec(html)) !== null) {
        let articleSlug = readSlug(m[1])
        let dateId = m[2]
        let titleAttr = m[3] && toOneLine(decodeEntities(m[3]))
        let inner = m[4] && toOneLine(decodeEntities(m[4]))
        let title = titleAttr || inner || ''
        let key = `${articleSlug}/${dateId}`
        if (seen.has(key) || !title) {
            continue
        }
        seen.add(key)
        items.push({ url: `${baseUrl}/${encodeURIComponent(articleSlug)}/${dateId}.shtml`, title, slug: articleSlug })
    }

    return items
}


/**
 * 列表頁之路徑, 作者頁為/author/<slug>/N, 欄目與專題為/<slug>/list_N.shtml(由站方轉往/column/<slug>/N或/special/<slug>/N)
 *
 * @param {String} kind 輸入種類字串，'author'或'topic'
 * @param {String} slug 輸入欄目或作者之slug字串
 * @param {Integer} page 輸入頁碼整數
 * @returns {String} 回傳路徑字串，以'/'開頭
 */
function getListPath(kind, slug, page) {
    let s = encodeURIComponent(slug)
    return kind === 'author' ? `/author/${s}/${page}` : `/${s}/list_${page}.shtml`
}


/**
 * 抓取單一列表頁
 *
 * @param {String} kind 輸入種類字串，'author'或'topic'
 * @param {String} slug 輸入欄目或作者之slug字串
 * @param {Integer} page 輸入頁碼整數
 * @param {Object} cfg 輸入已正規化之設定物件
 * @returns {Promise} 回傳Promise，resolve回傳文章物件陣列，被導向首頁者回傳null；抓取失敗或0筆且缺少清單區塊時reject回傳錯誤物件
 */
async function fetchListPage(kind, slug, page, cfg) {

    let html = await fetchHtml(`${cfg.baseUrl}${getListPath(kind, slug, page)}`, cfg)

    //偵測「不存在的slug或超過末頁被302跳首頁」
    if (isHomepageHtml(html)) {
        return null
    }

    let items = parseListPage(html, cfg.baseUrl)
    if (items.length === 0 && (!hasElement(html, SELECTOR_LIST) || hasElement(html, SELECTOR_LIST_LINK))) {
        throw newStructureError('可解析之文章清單')
    }

    return items
}


/**
 * 自動翻頁抓取全部列表頁
 *
 * 逐頁抓取(路徑見getListPath), 適用於作者頁、欄目頁與專題頁;
 * 第1頁失敗或被302導向首頁(代表slug不存在)時拋錯; 後續頁為404、被導向首頁或無新項目者視為到底,
 * 其他失敗記入failed_pages並續抓下一頁, 連續MAX_FAILED_IN_ROW頁失敗即停止翻頁
 *
 * @param {String} kind 輸入種類字串，'author'或'topic'
 * @param {String} slug 輸入欄目或作者之slug字串
 * @param {Object} cfg 輸入已正規化之設定物件
 * @returns {Promise} 回傳Promise，resolve回傳{items,pages_fetched,failed_pages}
 */
async function fetchAllListPages(kind, slug, cfg) {

    let all = []
    let seen = new Set()
    let pagesFetched = 0
    let failedPages = []
    let failedInRow = 0

    for (let page = 1; page <= cfg.maxPages; page++) {

        if (page > 1) {
            await delay(cfg.pageDelayMs)
        }

        if (cfg.useShowLog) {
            process.stderr.write(`[info] fetching list page ${page} ...\n`)
        }

        let items = null
        try {
            items = await fetchListPage(kind, slug, page, cfg)
        }
        catch (err) {
            if (page === 1) {
                throw err
            }
            if (err.httpCode === 404) {
                if (cfg.useShowLog) {
                    process.stderr.write(`[info] page ${page} 不存在，視為到底，停止翻頁\n`)
                }
                break
            }
            failedPages.push(page)
            failedInRow++
            if (cfg.useShowLog) {
                process.stderr.write(`[info] page ${page} 抓取失敗（${err.reason}），記為缺頁\n`)
            }
            if (failedInRow >= MAX_FAILED_IN_ROW) {
                break
            }
            continue
        }
        failedInRow = 0

        if (items === null) {
            if (page === 1) {
                let err = new Error('slug 不存在：請求 list 頁被觀察者網 302 導向首頁。')
                err.reason = 'redirected-to-homepage'
                throw err
            }
            if (cfg.useShowLog) {
                process.stderr.write(`[info] page ${page} 被導向首頁，視為到底，停止翻頁\n`)
            }
            break
        }

        pagesFetched++

        let fresh = items.filter((it) => !seen.has(it.url))
        if (fresh.length === 0) {
            if (cfg.useShowLog) {
                process.stderr.write(`[info] page ${page} 無新項目，停止翻頁\n`)
            }
            break
        }

        for (let it of fresh) {
            seen.add(it.url)
            all.push(it)
        }

    }

    return { items: all, pages_fetched: pagesFetched, failed_pages: failedPages }
}


/**
 * 抓取並解析作者索引, 失敗或解析得0位時拋錯
 *
 * @param {Object} cfg 輸入已正規化之設定物件
 * @returns {Promise} 回傳Promise，resolve回傳作者物件陣列，各物件為{slug,name,letter}
 */
async function loadAuthors(cfg) {
    let authors = parseAuthorIndex(await fetchHtml(`${cfg.baseUrl}/`, cfg))
    if (authors.length === 0) {
        throw newStructureError('作者索引')
    }
    return authors
}


/**
 * 抓取觀察者網作者索引
 *
 * 由首頁底部A-Z索引解析作者中文名與slug對照, 注意首頁索引僅含部分作者
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.baseUrl='https://www.guancha.cn'] 輸入網站根網址字串，供測試或改指向鏡像時覆寫
 * @param {Integer} [opt.maxRetries=5] 輸入最大重試次數整數，預設5
 * @param {Integer} [opt.pageDelayMs=1000] 輸入翻頁之頁間延遲毫秒整數，須為0至2147483647(0代表不延遲)，預設1000
 * @param {Integer} [opt.maxPages=150] 輸入翻頁上限正整數，上限為150，預設150，站方每頁20筆
 * @param {Boolean} [opt.useShowLog=true] 輸入是否顯示過程訊息布林值，預設true
 * @returns {Promise} 回傳Promise，resolve回傳作者物件陣列，各物件為{slug,name,letter}；抓取失敗或首頁解析不出任何作者時resolve回傳{status:'error',site,mode,fetched_at,reason,error}
 * @example
 *
 * import { fetchAuthorsList } from './src/fetchGuancha.mjs'
 *
 * let test = async () => {
 *
 *     let rs = await fetchAuthorsList()
 *     console.log(rs.length, rs[0])
 *     // => 636 { slug: 'AnSheng', name: '安生', letter: 'A' }
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchAuthorsList(opt = {}) {

    let cfg = getCfg(opt)

    try {
        return await loadAuthors(cfg)
    }
    catch (err) {
        return {
            status: 'error',
            site: 'guancha',
            mode: 'authors',
            fetched_at: new Date().toISOString(),
            reason: err.reason,
            error: err.message,
        }
    }
}


/**
 * 由作者清單查找指定中文名之作者
 *
 * 本函數不轉繁簡, 呼叫端須自行使用站方登錄字形(簡體)
 *
 * @param {Array} authors 輸入作者物件陣列
 * @param {String} name 輸入作者中文名字串
 * @returns {Object|null} 回傳作者物件，查無時回傳null
 * @example
 *
 * import { lookupAuthor } from './src/fetchGuancha.mjs'
 *
 * console.log(lookupAuthor([{ slug: 'AnSheng', name: '安生' }], '安生'))
 * // => { slug: 'AnSheng', name: '安生' }
 *
 */
function lookupAuthor(authors, name) {

    if (!Array.isArray(authors) || !name) {
        return null
    }

    return authors.find((a) => a.name === name) || null
}


/**
 * 由已知主題對照表查找指定名稱之主題
 *
 * 名稱須與對照表所列者完全相同(站方之簡體寫法), 對照表見KNOWN_TOPICS
 *
 * @param {String} name 輸入主題名稱字串
 * @returns {Object|null} 回傳主題物件，查無時回傳null
 * @example
 *
 * import { lookupTopic } from './src/fetchGuancha.mjs'
 *
 * console.log(lookupTopic('财经'))
 * // => { slug: 'CaiJing', name: '财经' }
 *
 */
function lookupTopic(name) {

    if (!name) {
        return null
    }

    //回傳副本, 呼叫端改寫不影響對照表
    let topic = TOPICS.find((t) => t.name === name)
    return topic ? { ...topic } : null
}


/**
 * 抓取觀察者網指定作者之文章清單
 *
 * 給name時先抓首頁A-Z索引解析出slug再翻頁全抓(兩跳), 給slug則直接翻頁全抓;
 * 查無此作者時仍回status為'success'且count為0; 作者索引抓取失敗、slug不存在(被302導向首頁)時回status為'error'
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.name] 輸入作者中文名字串，與slug擇一必填，兩者同時給者reject
 * @param {String} [opt.slug] 輸入作者slug字串，與name擇一必填，兩者同時給者reject，即作者頁網址/author/<slug>內之未編碼寫法(如'AnSheng'、'AiDeHua·LuSi'、'Omena K')，須為英數字、_、-或·組成且字間可有單一空格，不符者reject
 * @param {String} [opt.baseUrl='https://www.guancha.cn'] 輸入網站根網址字串，供測試或改指向鏡像時覆寫
 * @param {Integer} [opt.maxRetries=5] 輸入最大重試次數整數，預設5
 * @param {Integer} [opt.pageDelayMs=1000] 輸入翻頁之頁間延遲毫秒整數，須為0至2147483647(0代表不延遲)，預設1000
 * @param {Integer} [opt.maxPages=150] 輸入翻頁上限正整數，上限為150，預設150，站方每頁20筆
 * @param {Boolean} [opt.useShowLog=true] 輸入是否顯示過程訊息布林值，預設true
 * @returns {Promise} 回傳Promise，resolve回傳結果物件{status,site,mode,query,resolved,fetched_at,count,items}，第2頁以後有抓取失敗之頁時另帶failedPages(頁碼陣列)，抓取或解析失敗時resolve回傳{status:'error',site,mode,query,fetched_at,reason,error}，name與slug皆未給或同時給時reject回傳錯誤物件
 * @example
 *
 * import { fetchAuthorArticles } from './src/fetchGuancha.mjs'
 *
 * let test = async () => {
 *
 *     let r = await fetchAuthorArticles({ name: '安生' })
 *     console.log(r.status, r.count, r.resolved.slug)
 *     // => 'success' 120 'AnSheng'
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchAuthorArticles(opt = {}) {

    let cfg = getCfg(opt)

    //「有提供才檢」, 傳了但非有效字串視為未提供, 讓下方「至少一個」檢查接手
    let name = get(opt, 'name')
    if (!isestr(name)) {
        name = ''
    }
    let slug = get(opt, 'slug')
    if (!isestr(slug)) {
        slug = ''
    }
    assertNotBoth('name', name, 'slug', slug)
    //slug併入網址路徑, 給了而格式不符即拋錯, 須於任何請求之前
    if (slug && !SLUG_RE.test(slug)) {
        throw new Error(MSG_SLUG)
    }
    if (!name && !slug) {
        throw new Error('invalid opt.name: must be a non-empty string when opt.slug is not given')
    }

    let resolvedSlug = slug
    let resolvedName = name

    if (!resolvedSlug) {

        if (cfg.useShowLog) {
            process.stderr.write('[info] fetching authors index from / ...\n')
        }
        let authors = null
        try {
            authors = await loadAuthors(cfg)
        }
        catch (err) {
            return {
                status: 'error',
                site: 'guancha',
                mode: 'author',
                query: name,
                fetched_at: new Date().toISOString(),
                reason: err.reason,
                error: err.message,
            }
        }
        let author = lookupAuthor(authors, name)
        if (!author) {
            //「真的沒這位作者」屬成功查詢、結果0筆
            return {
                status: 'success',
                site: 'guancha',
                mode: 'author',
                query: name,
                fetched_at: new Date().toISOString(),
                authors_count: authors.length,
                count: 0,
                items: [],
                message:
                    '此名稱不在觀察者網作者索引中，尚無此作者文章。' +
                    '提醒：本函數不轉繁簡，呼叫端負責用站方登錄字形（簡體）。',
            }
        }

        resolvedSlug = author.slug
        resolvedName = author.name
    }

    let url = `${cfg.baseUrl}/author/${encodeURIComponent(resolvedSlug)}`

    let listResult = null
    try {
        listResult = await fetchAllListPages('author', resolvedSlug, cfg)
    }
    catch (err) {
        return {
            status: 'error',
            site: 'guancha',
            mode: 'author',
            query: resolvedName || resolvedSlug,
            resolved: { slug: resolvedSlug, url, name: resolvedName },
            fetched_at: new Date().toISOString(),
            reason: err.reason,
            error: err.message,
        }
    }

    return {
        status: 'success',
        site: 'guancha',
        mode: 'author',
        query: resolvedName || resolvedSlug,
        resolved: { slug: resolvedSlug, url, name: resolvedName, pages_fetched: listResult.pages_fetched },
        fetched_at: new Date().toISOString(),
        count: listResult.items.length,
        items: listResult.items,
        //有缺頁時才帶failedPages, 令呼叫端分得出清單不完整
        ...(listResult.failed_pages.length > 0 && { failedPages: listResult.failed_pages }),
    }
}


/**
 * 抓取觀察者網指定關鍵字之文章清單
 *
 * 站方搜尋API(s.guancha.cn/main/search-v2)由sojson.v4混淆並走MD5簽名, 純curl路徑無法支援,
 * 故本函數一律回status為'error'且error為'unsupported-by-curl', 並於message建議改用作者或主題slug
 *
 * @param {String} keyword 輸入關鍵字字串
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @returns {Promise} 回傳Promise，resolve回傳結果物件{status,site,mode,query,fetched_at,error,message}，keyword非有效字串時reject回傳錯誤物件
 * @example
 *
 * import { fetchKeywordArticles } from './src/fetchGuancha.mjs'
 *
 * let test = async () => {
 *
 *     let r = await fetchKeywordArticles('人工智能')
 *     console.log(r.status, r.error)
 *     // => 'error' 'unsupported-by-curl'
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchKeywordArticles(keyword, opt = {}) {

    //check
    if (!isestr(keyword)) {
        throw new Error('invalid keyword: must be a non-empty string')
    }

    return {
        status: 'error',
        site: 'guancha',
        mode: 'keyword',
        query: keyword,
        fetched_at: new Date().toISOString(),
        error: 'unsupported-by-curl',
        message:
            `觀察者網搜尋 API（s.guancha.cn/main/search-v2）由 sojson.v4 混淆並走 MD5 簽名，` +
            `本函數（純 curl 路徑）無法支援。` +
            `如已知作者拼音 slug，請改用 fetchAuthorArticles({ slug })；如已知主題 slug，請改用 fetchTopicArticles({ slug })。`,
    }
}


/**
 * 抓取觀察者網指定標題關鍵字之文章清單
 *
 * 站方無分「標題」與「全文」搜尋(兩者同源), 與fetchKeywordArticles同因簽名混淆而不可用,
 * 故本函數一律回status為'error'且error為'unsupported-by-curl'
 *
 * @param {String} keyword 輸入標題關鍵字字串
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @returns {Promise} 回傳Promise，resolve回傳結果物件{status,site,mode,query,fetched_at,error,message}，keyword非有效字串時reject回傳錯誤物件
 * @example
 *
 * import { fetchTitleArticles } from './src/fetchGuancha.mjs'
 *
 * let test = async () => {
 *
 *     let r = await fetchTitleArticles('人工智能')
 *     console.log(r.status, r.error)
 *     // => 'error' 'unsupported-by-curl'
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchTitleArticles(keyword, opt = {}) {

    //check
    if (!isestr(keyword)) {
        throw new Error('invalid keyword: must be a non-empty string')
    }

    return {
        status: 'error',
        site: 'guancha',
        mode: 'title',
        query: keyword,
        fetched_at: new Date().toISOString(),
        error: 'unsupported-by-curl',
        message:
            `觀察者網無分「標題」與「全文」搜尋（兩者同源），` +
            `搜尋 API 由 sojson.v4 混淆並走 MD5 簽名，本函數（純 curl 路徑）無法支援。` +
            `如已知作者拼音 slug，請改用 fetchAuthorArticles({ slug })。`,
    }
}


/**
 * 抓取觀察者網指定主題之文章清單
 *
 * 給name時先查KNOWN_TOPICS對照表解析出slug再翻頁全抓, 給slug則直接翻頁全抓;
 * 主題不在對照表時fail-fast回status為'error'且error為'topic-not-in-table'
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.name] 輸入主題中文名字串，與slug擇一必填，兩者同時給者reject
 * @param {String} [opt.slug] 輸入主題slug字串，與name擇一必填，兩者同時給者reject，須為未編碼之寫法(如'CaiJing'、'GongYe·KeJi')，由英數字、_、-或·組成且字間可有單一空格，不符者reject
 * @param {String} [opt.baseUrl='https://www.guancha.cn'] 輸入網站根網址字串，供測試或改指向鏡像時覆寫
 * @param {Integer} [opt.maxRetries=5] 輸入最大重試次數整數，預設5
 * @param {Integer} [opt.pageDelayMs=1000] 輸入翻頁之頁間延遲毫秒整數，須為0至2147483647(0代表不延遲)，預設1000
 * @param {Integer} [opt.maxPages=150] 輸入翻頁上限正整數，上限為150，預設150，站方每頁20筆
 * @param {Boolean} [opt.useShowLog=true] 輸入是否顯示過程訊息布林值，預設true
 * @returns {Promise} 回傳Promise，resolve回傳結果物件{status,site,mode,query,resolved,fetched_at,count,items}，第2頁以後有抓取失敗之頁時另帶failedPages(頁碼陣列)，抓取或解析失敗時resolve回傳{status:'error',site,mode,query,fetched_at,reason,error}，name與slug皆未給或同時給時reject回傳錯誤物件
 * @example
 *
 * import { fetchTopicArticles } from './src/fetchGuancha.mjs'
 *
 * let test = async () => {
 *
 *     let r = await fetchTopicArticles({ name: '财经' })
 *     console.log(r.status, r.resolved.slug, r.count)
 *     // => 'success' 'CaiJing' 300
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchTopicArticles(opt = {}) {

    let cfg = getCfg(opt)

    //「有提供才檢」, 傳了但非有效字串視為未提供, 讓下方「至少一個」檢查接手
    let name = get(opt, 'name')
    if (!isestr(name)) {
        name = ''
    }
    let slug = get(opt, 'slug')
    if (!isestr(slug)) {
        slug = ''
    }
    assertNotBoth('name', name, 'slug', slug)
    //slug併入網址路徑, 給了而格式不符即拋錯, 須於任何請求之前
    if (slug && !SLUG_RE.test(slug)) {
        throw new Error(MSG_SLUG)
    }
    if (!name && !slug) {
        throw new Error('invalid opt.name: must be a non-empty string when opt.slug is not given')
    }

    let resolvedSlug = slug
    let resolvedName = name

    if (!resolvedSlug) {
        let topic = lookupTopic(name)
        if (!topic) {
            //不命中對照表則fail-fast
            return {
                status: 'error',
                site: 'guancha',
                mode: 'topic',
                query: name,
                fetched_at: new Date().toISOString(),
                topics_count: TOPICS.length,
                error: 'topic-not-in-table',
                message:
                    '此主題不在已知主題對照表中。' +
                    '觀察者網無公開主題清單頁，本函數採手工對照。建議直接傳 slug（拼音 slug）。' +
                    '本函數不自動轉向，請呼叫端決定是否重試。',
            }
        }
        resolvedSlug = topic.slug
        resolvedName = topic.name
    }

    let url = `${cfg.baseUrl}/${encodeURIComponent(resolvedSlug)}`

    let listResult = null
    try {
        listResult = await fetchAllListPages('topic', resolvedSlug, cfg)
    }
    catch (err) {
        return {
            status: 'error',
            site: 'guancha',
            mode: 'topic',
            query: resolvedName || resolvedSlug,
            resolved: { slug: resolvedSlug, url, name: resolvedName },
            fetched_at: new Date().toISOString(),
            reason: err.reason,
            error: err.message,
        }
    }

    return {
        status: 'success',
        site: 'guancha',
        mode: 'topic',
        query: resolvedName || resolvedSlug,
        resolved: { slug: resolvedSlug, url, name: resolvedName, pages_fetched: listResult.pages_fetched },
        fetched_at: new Date().toISOString(),
        count: listResult.items.length,
        items: listResult.items,
        //有缺頁時才帶failedPages, 令呼叫端分得出清單不完整
        ...(listResult.failed_pages.length > 0 && { failedPages: listResult.failed_pages }),
    }
}


/**
 * 抓取觀察者網單篇文章並轉為Markdown
 *
 * 由content all-txt區塊切出正文轉Markdown(保留圖片), 並產生含title、source、author、published與created(抓取當下之台北日期'YYYY-MM-DD')之YAML frontmatter;
 * 文章已下架時站方會302跳首頁, 本函數偵測此模式並回status為'error'且error為'article-not-found'; 有正文而找不到標題時error為'title-not-found'
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} opt.url 輸入文章網址字串
 * @param {String} [opt.baseUrl='https://www.guancha.cn'] 輸入網站根網址字串，供測試或改指向鏡像時覆寫
 * @param {Integer} [opt.maxRetries=5] 輸入最大重試次數整數，預設5
 * @param {Integer} [opt.pageDelayMs=1000] 輸入翻頁之頁間延遲毫秒整數，須為0至2147483647(0代表不延遲)，預設1000
 * @param {Integer} [opt.maxPages=150] 輸入翻頁上限正整數，上限為150，預設150，站方每頁20筆
 * @param {Boolean} [opt.useShowLog=true] 輸入是否顯示過程訊息布林值，預設true
 * @returns {Promise} 回傳Promise，resolve回傳結果物件{status,site,mode,url,title,author,published,chars,markdown}，抓取或解析失敗時resolve回傳{status:'error',site,mode,url,fetched_at,error}，url非有效字串時reject回傳錯誤物件
 * @example
 *
 * import { fetchArticle } from './src/fetchGuancha.mjs'
 *
 * let test = async () => {
 *
 *     let r = await fetchArticle({ url: 'https://www.guancha.cn/internation/2026_04_29_815417.shtml' })
 *     console.log(r.status, r.title, r.chars)
 *     // => 'success' 'OPEC+宣布增產' 2345
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchArticle(opt = {}) {

    let cfg = getCfg(opt)

    //check
    let url = get(opt, 'url')
    if (!isestr(url)) {
        throw new Error('invalid opt.url: must be a non-empty string')
    }

    let html = null
    try {
        html = await fetchHtml(url, cfg)
    }
    catch (err) {
        return {
            status: 'error',
            site: 'guancha',
            mode: 'fetch',
            url,
            fetched_at: new Date().toISOString(),
            error: err.message || 'fetch failed',
        }
    }

    //偵測「文章下架被302跳首頁」, 即title為單純「观察者网」且找不到content all-txt區塊
    let titleRaw = extractTitle(html) || ''
    let contentBlock = extractDivContent(html, 'content all-txt')
    if (titleRaw === '观察者网' || titleRaw === '觀察者網' || !contentBlock) {
        return {
            status: 'error',
            site: 'guancha',
            mode: 'fetch',
            url,
            fetched_at: new Date().toISOString(),
            error: 'article-not-found',
            message: '無此文章（可能已下架或 URL 不正確）。',
        }
    }

    //有正文而取不到標題者為頁面結構改變, 不以空標題視為成功
    if (!titleRaw) {
        return {
            status: 'error',
            site: 'guancha',
            mode: 'fetch',
            url,
            fetched_at: new Date().toISOString(),
            error: 'title-not-found',
            message: '頁面有正文但找不到標題（可能為網站改版）。',
        }
    }

    let title = stripSiteName(titleRaw, ['观察者网', '觀察者網'])
    let author = extractAuthorFromContent(contentBlock) || ''
    let pubTime = extractPubTime(html) || ''
    //created, frontmatter之created為台北日期, 不依執行環境時區
    let created = genClockTZ('Asia/Taipei').date8()
    let body = htmlToMarkdown(contentBlock, { image: true })

    //YAML frontmatter, 雙引號字串值一律轉義
    let markdown =
`---
title: "${yamlEscape(title)}"
source: "${yamlEscape(url)}"
author: "${yamlEscape(author)}"
published: "${yamlEscape(pubTime)}"
created: ${created}
description:
---
${body}
`

    return {
        status: 'success',
        site: 'guancha',
        mode: 'fetch',
        url,
        title,
        author,
        published: pubTime,
        chars: body.length,
        markdown,
    }
}


/**
 * 抓取觀察者網(guancha.cn)
 *
 * @returns {Object} 回傳物件，其內可呼叫fetchAuthorsList、lookupAuthor、lookupTopic、fetchAuthorArticles、fetchKeywordArticles、fetchTitleArticles、fetchTopicArticles、fetchArticle
 * @example
 *
 * 詳見fetchAuthorArticles、fetchTopicArticles、fetchArticle範例
 *
 */
let fetchGuancha = {
    BASE_URL,
    USER_AGENT,
    MAX_PAGES,
    KNOWN_TOPICS,
    safeFilename,
    fetchAuthorsList,
    lookupAuthor,
    lookupTopic,
    fetchAuthorArticles,
    fetchKeywordArticles,
    fetchTitleArticles,
    fetchTopicArticles,
    fetchArticle,
}


export {
    BASE_URL,
    USER_AGENT,
    PAGE_DELAY_MS,
    MAX_PAGES,
    KNOWN_TOPICS,
    safeFilename,
    isHomepageHtml,
    parseAuthorIndex,
    parseListPage,
    fetchAuthorsList,
    lookupAuthor,
    lookupTopic,
    fetchAuthorArticles,
    fetchKeywordArticles,
    fetchTitleArticles,
    fetchTopicArticles,
    fetchArticle
}
export default fetchGuancha
